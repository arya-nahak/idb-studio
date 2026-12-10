const WS_URL = 'ws://127.0.0.1:45790';

let socket = null;
let reconnectTimer = null;

function isInspectableUrl(url) {
	return typeof url === 'string' && (url.startsWith('http://') || url.startsWith('https://'));
}

async function collectTabs() {
	const tabs = await chrome.tabs.query({});
	return tabs
		.filter((t) => typeof t.id === 'number' && isInspectableUrl(t.url))
		.map((t) => ({
			tabId: t.id,
			title: t.title || t.url || 'Untitled Tab',
			url: t.url,
			active: Boolean(t.active),
			windowId: t.windowId,
		}));
}

async function sendTabsUpdate() {
	if (!socket || socket.readyState !== WebSocket.OPEN) return;
	try {
		const tabs = await collectTabs();
		socket.send(JSON.stringify({ type: 'tabs:update', tabs }));
	} catch (err) {
		console.warn('[IDB Bridge] Failed to collect tabs:', err);
	}
}

async function sendMessageWithAutoInject(tabId, action, payload) {
	try {
		return await chrome.tabs.sendMessage(tabId, {
			type: 'idb-bridge:request',
			action,
			payload,
		});
	} catch (err) {
		const msg = err && err.message ? err.message : String(err);
		if (msg.includes('Receiving end does not exist') || msg.includes('Could not establish connection')) {
			await chrome.scripting.executeScript({
				target: { tabId },
				files: ['content-bridge.js'],
			});
			return await chrome.tabs.sendMessage(tabId, {
				type: 'idb-bridge:request',
				action,
				payload,
			});
		}
		throw err;
	}
}

function scheduleReconnect() {
	if (reconnectTimer) return;
	reconnectTimer = setTimeout(() => {
		reconnectTimer = null;
		connectSocket();
	}, 3000);
}

function connectSocket() {
	if (socket && (socket.readyState === WebSocket.OPEN || socket.readyState === WebSocket.CONNECTING)) {
		return;
	}

	try {
		socket = new WebSocket(WS_URL);
	} catch {
		scheduleReconnect();
		return;
	}

	socket.addEventListener('open', () => {
		void sendTabsUpdate();
	});

	socket.addEventListener('message', async (event) => {
		let msg;
		try {
			msg = JSON.parse(String(event.data));
		} catch {
			return;
		}

		if (msg.type === 'tabs:request') {
			void sendTabsUpdate();
			return;
		}

		if (msg.type === 'rpc:request') {
			const { requestId, tabId, action, payload } = msg;
			try {
				const res = await sendMessageWithAutoInject(tabId, action, payload);
				socket?.send(
					JSON.stringify({
						type: 'rpc:response',
						requestId,
						ok: Boolean(res?.ok),
						data: res?.data,
						error: res?.error,
					})
				);
			} catch (err) {
				socket?.send(
					JSON.stringify({
						type: 'rpc:response',
						requestId,
						ok: false,
						error: err && err.message ? err.message : String(err),
					})
				);
			}
		}
	});

	socket.addEventListener('close', () => {
		socket = null;
		scheduleReconnect();
	});

	socket.addEventListener('error', () => {
		try {
			socket?.close();
		} catch {
			// ignore
		}
	});
}

chrome.tabs.onUpdated.addListener((_tabId, changeInfo) => {
	if (changeInfo.status === 'complete' || changeInfo.url || changeInfo.title) {
		void sendTabsUpdate();
	}
});
chrome.tabs.onRemoved.addListener(() => void sendTabsUpdate());
chrome.tabs.onActivated.addListener(() => void sendTabsUpdate());
chrome.tabs.onCreated.addListener(() => void sendTabsUpdate());

chrome.alarms.create('idb-bridge-keepalive', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener(() => {
	connectSocket();
	void sendTabsUpdate();
});

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
	if (msg?.type === 'popup:get-status') {
		void collectTabs().then((tabs) => {
			sendResponse({
				connected: Boolean(socket && socket.readyState === WebSocket.OPEN),
				tabs,
			});
		});
		return true;
	}
	if (msg?.type === 'popup:reconnect') {
		connectSocket();
		void sendTabsUpdate();
		sendResponse({ ok: true });
		return false;
	}
	return false;
});

connectSocket();
