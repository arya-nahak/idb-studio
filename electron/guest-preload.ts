import { ipcRenderer } from 'electron';
import { handleBridgeAction } from '@/databases/guestRuntime';

type BridgeRequest = {
	requestId: string;
	action: string;
	payload?: Record<string, any>;
};

ipcRenderer.on('idb-bridge:request', async (_event, req: BridgeRequest) => {
	try {
		const data = await handleBridgeAction(req.action, req.payload, { jsonSafe: false });
		ipcRenderer.sendToHost('idb-bridge:response', {
			requestId: req.requestId,
			ok: true,
			data,
		});
	} catch (error) {
		ipcRenderer.sendToHost('idb-bridge:response', {
			requestId: req.requestId,
			ok: false,
			error: error instanceof Error ? error.message : String(error),
		});
	}
});
