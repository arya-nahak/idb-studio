import { handleBridgeAction } from '@/databases/guestRuntime';

const FLAG = '__idbCompanionBridgeLoaded';

if (!(globalThis as any)[FLAG]) {
	(globalThis as any)[FLAG] = true;

	chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
		if (!msg || msg.type !== 'idb-bridge:request') return false;

		void handleBridgeAction(msg.action, msg.payload ?? {}, { jsonSafe: true })
			.then((data) => sendResponse({ ok: true, data }))
			.catch((err) =>
				sendResponse({
					ok: false,
					error: err instanceof Error ? err.message : String(err),
				})
			);

		return true;
	});
}
