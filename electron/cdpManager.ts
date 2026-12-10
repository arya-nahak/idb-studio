import fs from 'node:fs/promises';
import path from 'node:path';

export interface CdpTargetInfo {
	id: string;
	title: string;
	url: string;
	webSocketDebuggerUrl: string;
}

type CdpSocketEntry = {
	ws: WebSocket;
	nextId: number;
	pending: Map<number, { resolve: (v: any) => void; reject: (e: Error) => void }>;
};

const socketCache = new Map<string, CdpSocketEntry>();
let cachedRuntimeSource: string | null = null;

async function getCdpRuntimeSource(): Promise<string> {
	if (cachedRuntimeSource) return cachedRuntimeSource;
	const runtimePath = path.join(__dirname, 'cdp-runtime.iife.js');
	cachedRuntimeSource = await fs.readFile(runtimePath, 'utf-8');
	return cachedRuntimeSource;
}

export async function listCdpTargets(port: number = 9222): Promise<CdpTargetInfo[]> {
	const controller = new AbortController();
	const timer = setTimeout(() => controller.abort(), 3500);
	try {
		const res = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: controller.signal });
		if (!res.ok) {
			throw new Error(`CDP HTTP ${res.status}`);
		}
		const targets = (await res.json()) as Array<Record<string, any>>;
		return targets
			.filter(
				(t) =>
					t.type === 'page' &&
					typeof t.webSocketDebuggerUrl === 'string' &&
					typeof t.url === 'string' &&
					!t.url.startsWith('devtools://')
			)
			.map((t) => ({
				id: String(t.id ?? t.webSocketDebuggerUrl),
				title: String(t.title || t.url || 'Untitled Tab'),
				url: String(t.url),
				webSocketDebuggerUrl: String(t.webSocketDebuggerUrl),
			}));
	} catch (error) {
		const msg = error instanceof Error ? error.message : String(error);
		throw new Error(
			`Could not connect to Chrome/Edge CDP on port ${port} (${msg}). Launch Chrome with --remote-debugging-port=${port} or use the Chrome Extension Bridge.`
		);
	} finally {
		clearTimeout(timer);
	}
}

async function getOrOpenCdpSocket(wsUrl: string): Promise<CdpSocketEntry> {
	const existing = socketCache.get(wsUrl);
	if (existing && existing.ws.readyState === WebSocket.OPEN) {
		return existing;
	}
	if (existing) {
		socketCache.delete(wsUrl);
	}

	const ws = new WebSocket(wsUrl);
	const entry: CdpSocketEntry = { ws, nextId: 1, pending: new Map() };

	await new Promise<void>((resolve, reject) => {
		const onOpen = () => {
			ws.removeEventListener('error', onError);
			resolve();
		};
		const onError = () => {
			ws.removeEventListener('open', onOpen);
			reject(new Error(`Failed to open CDP WebSocket: ${wsUrl}`));
		};
		ws.addEventListener('open', onOpen, { once: true });
		ws.addEventListener('error', onError, { once: true });
	});

	ws.addEventListener('message', (event) => {
		try {
			const msg = JSON.parse(String(event.data)) as Record<string, any>;
			if (typeof msg.id === 'number') {
				const pending = entry.pending.get(msg.id);
				if (!pending) return;
				entry.pending.delete(msg.id);
				if (msg.error) {
					pending.reject(new Error(msg.error.message || 'CDP command failed'));
				} else {
					pending.resolve(msg.result);
				}
			}
		} catch {
			// ignore malformed frames
		}
	});

	ws.addEventListener('close', () => {
		for (const [, p] of entry.pending.entries()) {
			p.reject(new Error('CDP target disconnected'));
		}
		entry.pending.clear();
		if (socketCache.get(wsUrl) === entry) {
			socketCache.delete(wsUrl);
		}
	});

	socketCache.set(wsUrl, entry);
	return entry;
}

function sendCdpCommand(
	entry: CdpSocketEntry,
	method: string,
	params: Record<string, any>
): Promise<any> {
	const id = entry.nextId++;
	return new Promise((resolve, reject) => {
		const timer = setTimeout(() => {
			entry.pending.delete(id);
			reject(new Error(`CDP timeout on ${method}`));
		}, 15_000);

		entry.pending.set(id, {
			resolve: (v) => {
				clearTimeout(timer);
				resolve(v);
			},
			reject: (e) => {
				clearTimeout(timer);
				reject(e);
			},
		});

		entry.ws.send(JSON.stringify({ id, method, params }));
	});
}

async function evaluateInTab(entry: CdpSocketEntry, expression: string) {
	const res = await sendCdpCommand(entry, 'Runtime.evaluate', {
		expression,
		awaitPromise: true,
		returnByValue: true,
	});
	if (res?.exceptionDetails) {
		const desc =
			res.exceptionDetails.exception?.description ||
			res.exceptionDetails.text ||
			'CDP evaluation error';
		throw new Error(desc);
	}
	return res?.result?.value;
}

export async function invokeCdpTarget<T = any>(
	wsUrl: string,
	action: string,
	payload: Record<string, any> = {}
): Promise<T> {
	const entry = await getOrOpenCdpSocket(wsUrl);

	const hasRuntime = await evaluateInTab(
		entry,
		"typeof globalThis.__idbDesktopBridgeInvoke === 'function'"
	);

	if (!hasRuntime) {
		const src = await getCdpRuntimeSource();
		await evaluateInTab(entry, src);
	}

	const callExpr = `globalThis.__idbDesktopBridgeInvoke(${JSON.stringify(action)}, ${JSON.stringify(payload)})`;
	return (await evaluateInTab(entry, callExpr)) as T;
}

export function closeAllCdpSockets() {
	for (const entry of socketCache.values()) {
		try {
			entry.ws.close();
		} catch {
			// ignore
		}
	}
	socketCache.clear();
}
