import { DatabaseSchemaInfo, state } from '@/state/state';
import { ColumnFilter, ColumnSort } from '@tanstack/react-table';

export type StorageKind = 'Local storage' | 'Session storage';
export type ConnectionMode = 'webview' | 'extension' | 'cdp';

export interface CdpTargetInfo {
	id: string;
	title: string;
	url: string;
	webSocketDebuggerUrl: string;
}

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

export interface DesktopApi {
	isDesktop: boolean;
	guestPreloadUrl: string;
	companionPath: string;
	setTheme?: (theme: 'dark' | 'light') => void;
	copyText: (text: string) => Promise<void>;
	openCompanionFolder: () => Promise<void>;
	saveJsonFile: (
		defaultName: string,
		content: string
	) => Promise<{ canceled: boolean; filePath?: string }>;
	openExternal: (url: string) => Promise<void>;
	cdpListTargets: (port: number) => Promise<CdpTargetInfo[]>;
	cdpInvoke: (wsUrl: string, action: string, payload?: Record<string, any>) => Promise<any>;
	extGetStatus: () => Promise<ExtensionBridgeStatus>;
	extRefreshTabs: () => Promise<ExtensionBridgeStatus>;
	extInvokeTab: (tabId: number, action: string, payload?: Record<string, any>) => Promise<any>;
	onExtStatusChange: (cb: (status: ExtensionBridgeStatus) => void) => () => void;
}

export interface WebviewElement extends HTMLElement {
	src: string;
	preload: string;
	partition: string;
	send: (channel: string, ...args: any[]) => void;
	reload: () => void;
	goBack: () => void;
	goForward: () => void;
	canGoBack: () => boolean;
	canGoForward: () => boolean;
	openDevTools: () => void;
	getURL: () => string;
}

declare global {
	interface Window {
		desktopApi?: DesktopApi;
	}
}

type PendingRequest = {
	resolve: (data: any) => void;
	reject: (err: Error) => void;
	timer: ReturnType<typeof setTimeout>;
};

let activeWebview: WebviewElement | null = null;
let ipcListenerAttached: ((event: Event) => void) | null = null;
const pendingRequests = new Map<string, PendingRequest>();
let reqCounter = 0;

let connectionMode: ConnectionMode = 'webview';
let activeCdpWsUrl: string | null = null;
let activeExtTabId: number | null = null;

function rejectAllPending(reason: string) {
	for (const [id, req] of pendingRequests.entries()) {
		clearTimeout(req.timer);
		req.reject(new Error(reason));
		pendingRequests.delete(id);
	}
}

export function setBridgeTarget(target: {
	mode: ConnectionMode;
	cdpWsUrl?: string | null;
	extTabId?: number | null;
}) {
	connectionMode = target.mode;
	if (target.cdpWsUrl !== undefined) activeCdpWsUrl = target.cdpWsUrl;
	if (target.extTabId !== undefined) activeExtTabId = target.extTabId;
}

export function setActiveWebview(webview: WebviewElement | null) {
	if (activeWebview && ipcListenerAttached) {
		activeWebview.removeEventListener('ipc-message', ipcListenerAttached);
		ipcListenerAttached = null;
	}
	rejectAllPending('Webview detached');
	activeWebview = webview;

	if (!webview) {
		if (connectionMode === 'webview') {
			state.desktop.isWebviewReady.value = false;
		}
		return;
	}

	const onIpcMessage = (event: Event) => {
		const ipcEvent = event as CustomEvent & { channel?: string; args?: any[] };
		if (ipcEvent.channel !== 'idb-bridge:response') return;
		const payload = ipcEvent.args?.[0] as
			{ requestId: string; ok: boolean; data?: any; error?: string } | undefined;
		if (!payload?.requestId) return;

		const pending = pendingRequests.get(payload.requestId);
		if (!pending) return;

		clearTimeout(pending.timer);
		pendingRequests.delete(payload.requestId);
		if (payload.ok) {
			pending.resolve(payload.data);
		} else {
			pending.reject(new Error(payload.error || 'Unknown guest bridge error'));
		}
	};

	webview.addEventListener('ipc-message', onIpcMessage);
	ipcListenerAttached = onIpcMessage;
}

function invokeWebview<T = any>(action: string, payload?: Record<string, any>): Promise<T> {
	if (!activeWebview) {
		return Promise.reject(new Error('No active webview attached'));
	}

	const requestId = `req_${++reqCounter}_${Date.now()}`;
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => {
			pendingRequests.delete(requestId);
			reject(new Error(`Timed out waiting for webview action: ${action}`));
		}, 15_000);

		pendingRequests.set(requestId, { resolve, reject, timer });
		try {
			activeWebview!.send('idb-bridge:request', { requestId, action, payload });
		} catch (err) {
			clearTimeout(timer);
			pendingRequests.delete(requestId);
			reject(err instanceof Error ? err : new Error(String(err)));
		}
	});
}

function invokeGuest<T = any>(action: string, payload?: Record<string, any>): Promise<T> {
	if (connectionMode === 'cdp') {
		if (!window.desktopApi?.cdpInvoke || !activeCdpWsUrl) {
			return Promise.reject(new Error('No Chrome CDP tab selected'));
		}
		return window.desktopApi.cdpInvoke(activeCdpWsUrl, action, payload) as Promise<T>;
	}

	if (connectionMode === 'extension') {
		if (!window.desktopApi?.extInvokeTab || activeExtTabId === null) {
			return Promise.reject(new Error('No Chrome Extension tab selected'));
		}
		return window.desktopApi.extInvokeTab(activeExtTabId, action, payload) as Promise<T>;
	}

	return invokeWebview<T>(action, payload);
}

export const storageBridge = {
	isDesktopMode: () => Boolean(typeof window !== 'undefined' && window.desktopApi?.isDesktop),
	isActive: () => {
		if (typeof window === 'undefined' || !window.desktopApi?.isDesktop) return false;
		if (connectionMode === 'cdp') return Boolean(activeCdpWsUrl);
		if (connectionMode === 'extension') return activeExtTabId !== null;
		return Boolean(activeWebview);
	},
	getOrigin: () => invokeGuest<string>('getOrigin'),
	listDatabases: () =>
		invokeGuest<{ origin: string; databases: DatabaseSchemaInfo[] }>('idb:listDatabases'),
	loadIdbRecords: (params: {
		dbName: string;
		tableName: string;
		sort?: ColumnSort | undefined;
		filter?: ColumnFilter | undefined;
		pageIndex: number;
		pageSize: number;
		loadCounts: boolean;
	}) =>
		invokeGuest<{ rows: object[]; totalCount: number | null; columns: string[] }>(
			'idb:loadRecords',
			params
		),
	createIdbRecord: (params: { dbName: string; tableName: string; newRow: object }) =>
		invokeGuest<void>('idb:createRecord', params),
	updateIdbRecord: (params: {
		dbName: string;
		tableName: string;
		existingRow: object;
		updatedRow: object;
	}) => invokeGuest<void>('idb:updateRecord', params),
	duplicateIdbRows: (params: { dbName: string; tableName: string; rows: object[] }) =>
		invokeGuest<void>('idb:duplicateRows', params),
	deleteIdbRecords: (params: { dbName: string; tableName: string; selectedRows: object[] }) =>
		invokeGuest<void>('idb:deleteRecords', params),
	exportIdbRecords: (params: { dbName: string; tableName: string }) =>
		invokeGuest<string>('idb:exportRecords', params),
	importIdbRecords: (params: { dbName: string; tableName: string; jsonData: any[] }) =>
		invokeGuest<void>('idb:importRecords', params),

	loadStorageRecords: (params: {
		storageType: StorageKind;
		sort?: ColumnSort | undefined;
		filter?: ColumnFilter | undefined;
		pageIndex: number;
		pageSize: number;
		loadCounts: boolean;
	}) =>
		invokeGuest<{
			rows: object[];
			totalCount: number | null;
			columns: string[];
			origin: string;
		}>('storage:loadRecords', params),
	createStorageRecord: (params: { storageType: StorageKind; newRow: object }) =>
		invokeGuest<void>('storage:createRecord', params),
	updateStorageRecord: (params: {
		storageType: StorageKind;
		existingRow: object;
		updatedRow: object;
	}) => invokeGuest<void>('storage:updateRecord', params),
	duplicateStorageRows: (params: { storageType: StorageKind; rows: object[] }) =>
		invokeGuest<void>('storage:duplicateRows', params),
	deleteStorageRecords: (params: { storageType: StorageKind; selectedRows: object[] }) =>
		invokeGuest<void>('storage:deleteRecords', params),
	exportStorageRecords: (params: { storageType: StorageKind }) =>
		invokeGuest<string>('storage:exportRecords', params),
	importStorageRecords: (params: { storageType: StorageKind; jsonData: any[] }) =>
		invokeGuest<void>('storage:importRecords', params),
};

export async function saveExportJson(defaultName: string, content: string): Promise<void> {
	if (window.desktopApi?.saveJsonFile) {
		await window.desktopApi.saveJsonFile(defaultName, content);
		return;
	}
	const blob = new Blob([content], { type: 'application/json' });
	const url = URL.createObjectURL(blob);
	const a = document.createElement('a');
	a.href = url;
	a.download = defaultName;
	a.click();
	URL.revokeObjectURL(url);
}
