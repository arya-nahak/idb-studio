import { handleBridgeAction } from '@/databases/guestRuntime';

declare global {
	interface GlobalThis {
		__idbDesktopBridgeInvoke?: (action: string, payload?: Record<string, any>) => Promise<any>;
	}
}

(globalThis as any).__idbDesktopBridgeInvoke = async (
	action: string,
	payload: Record<string, any> = {}
) => {
	return handleBridgeAction(action, payload, { jsonSafe: true });
};
