import { contextBridge, ipcRenderer } from 'electron';

const guestPreloadUrl = ipcRenderer.sendSync('desktop:get-guest-preload-url') as string;
const companionPath = ipcRenderer.sendSync('desktop:get-companion-path') as string;

contextBridge.exposeInMainWorld('desktopApi', {
	isDesktop: true,
	guestPreloadUrl,
	companionPath,
	setTheme: (theme: 'dark' | 'light') => ipcRenderer.send('desktop:set-theme', theme),
	copyText: (text: string) => ipcRenderer.invoke('desktop:copy-text', text) as Promise<void>,
	openCompanionFolder: () => ipcRenderer.invoke('desktop:open-companion-folder') as Promise<void>,
	saveJsonFile: (defaultName: string, content: string) =>
		ipcRenderer.invoke('desktop:save-json-file', { defaultName, content }) as Promise<{
			canceled: boolean;
			filePath?: string;
		}>,
	openExternal: (url: string) => ipcRenderer.invoke('desktop:open-external', url) as Promise<void>,

	// Chrome DevTools Protocol (CDP)
	cdpListTargets: (port: number) =>
		ipcRenderer.invoke('cdp:list-targets', port) as Promise<
			Array<{ id: string; title: string; url: string; webSocketDebuggerUrl: string }>
		>,
	cdpInvoke: (wsUrl: string, action: string, payload?: Record<string, any>) =>
		ipcRenderer.invoke('cdp:invoke', { wsUrl, action, payload }),

	// Chrome Companion Extension Bridge
	extGetStatus: () =>
		ipcRenderer.invoke('ext:get-status') as Promise<{
			connected: boolean;
			port: number;
			tabs: Array<{ tabId: number; title: string; url: string; active: boolean; windowId: number }>;
		}>,
	extRefreshTabs: () => ipcRenderer.invoke('ext:refresh-tabs'),
	extInvokeTab: (tabId: number, action: string, payload?: Record<string, any>) =>
		ipcRenderer.invoke('ext:invoke-tab', { tabId, action, payload }),
	onExtStatusChange: (cb: (status: any) => void) => {
		const handler = (_event: unknown, status: any) => cb(status);
		ipcRenderer.on('ext:status-changed', handler);
		return () => ipcRenderer.removeListener('ext:status-changed', handler);
	},
});
