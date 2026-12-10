import http from 'node:http';
import { createLocalWsServer, WsConnection } from './wsServer';

export const EXTENSION_BRIDGE_PORT = 45790;

export interface ChromeTabInfo {
	tabId: number;
	title: string;
	url: string;
	active: boolean;
	windowId: number;
}

export interface ExtensionBridgeStatus {
	connected: boolean;
	port: number;
	tabs: ChromeTabInfo[];
}

type PendingRpc = {
	resolve: (data: any) => void;
	reject: (err: Error) => void;
	timer: ReturnType<typeof setTimeout>;
};

let server: http.Server | null = null;
let activeConn: WsConnection | null = null;
let currentTabs: ChromeTabInfo[] = [];
let statusListener: ((status: ExtensionBridgeStatus) => void) | null = null;
const pendingRpcs = new Map<string, PendingRpc>();
let reqCounter = 0;

function emitStatus() {
	statusListener?.(getExtensionStatus());
}

function rejectPending(reason: string) {
	for (const [id, pending] of pendingRpcs.entries()) {
		clearTimeout(pending.timer);
		pending.reject(new Error(reason));
		pendingRpcs.delete(id);
	}
}

export function setExtensionStatusListener(cb: ((status: ExtensionBridgeStatus) => void) | null) {
	statusListener = cb;
}

export function getExtensionStatus(): ExtensionBridgeStatus {
	return {
		connected: activeConn !== null,
		port: EXTENSION_BRIDGE_PORT,
		tabs: currentTabs,
	};
}

export async function startExtensionBridgeServer(): Promise<void> {
	if (server) return;
	try {
		server = await createLocalWsServer(EXTENSION_BRIDGE_PORT, (conn) => {
			if (activeConn) {
				activeConn.close();
			}
			activeConn = conn;
			currentTabs = [];

			(conn as any)._setHandlers(
				(raw: string) => {
					try {
						const msg = JSON.parse(raw) as Record<string, any>;
						if (msg.type === 'tabs:update' && Array.isArray(msg.tabs)) {
							currentTabs = msg.tabs as ChromeTabInfo[];
							emitStatus();
							return;
						}
						if (msg.type === 'rpc:response' && typeof msg.requestId === 'string') {
							const pending = pendingRpcs.get(msg.requestId);
							if (!pending) return;
							clearTimeout(pending.timer);
							pendingRpcs.delete(msg.requestId);
							if (msg.ok) {
								pending.resolve(msg.data);
							} else {
								pending.reject(new Error(msg.error || 'Extension bridge error'));
							}
						}
					} catch (err) {
						console.warn('[extensionBridge] Bad message:', err);
					}
				},
				() => {
					if (activeConn === conn) {
						activeConn = null;
						currentTabs = [];
						rejectPending('Chrome extension disconnected');
						emitStatus();
					}
				}
			);

			emitStatus();
		});
	} catch (err) {
		console.warn('[extensionBridge] Could not bind port', EXTENSION_BRIDGE_PORT, err);
	}
}

export function stopExtensionBridgeServer() {
	rejectPending('Bridge shutting down');
	activeConn?.close();
	activeConn = null;
	server?.close();
	server = null;
}

export function refreshExtensionTabs() {
	activeConn?.send(JSON.stringify({ type: 'tabs:request' }));
}

export function invokeExtensionTab<T = any>(
	tabId: number,
	action: string,
	payload?: Record<string, any>
): Promise<T> {
	if (!activeConn) {
		return Promise.reject(
			new Error('Chrome Companion Extension is not connected. Load chrome-companion in Chrome.')
		);
	}

	const requestId = `ext_${++reqCounter}_${Date.now()}`;
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => {
			pendingRpcs.delete(requestId);
			reject(new Error(`Timed out waiting for Chrome tab ${tabId}: ${action}`));
		}, 15_000);

		pendingRpcs.set(requestId, { resolve, reject, timer });
		activeConn!.send(
			JSON.stringify({
				type: 'rpc:request',
				requestId,
				tabId,
				action,
				payload: payload ?? {},
			})
		);
	});
}
