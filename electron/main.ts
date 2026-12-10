import { app, BrowserWindow, clipboard, dialog, ipcMain, protocol, session, shell } from 'electron';
import fs from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { closeAllCdpSockets, invokeCdpTarget, listCdpTargets } from './cdpManager';
import {
	getExtensionStatus,
	invokeExtensionTab,
	refreshExtensionTabs,
	setExtensionStatusListener,
	startExtensionBridgeServer,
	stopExtensionBridgeServer,
} from './extensionBridge';

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
	app.quit();
} else {
	app.on('second-instance', () => {
		if (mainWindow) {
			if (mainWindow.isMinimized()) mainWindow.restore();
			mainWindow.focus();
		}
	});
}

protocol.registerSchemesAsPrivileged([
	{
		scheme: 'idb-demo',
		privileges: {
			standard: true,
			secure: true,
			supportFetchAPI: true,
			corsEnabled: true,
			allowServiceWorkers: true,
		},
	},
]);

const DEMO_HTML = `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>IDB Desktop View — Demo Playground</title>
  <style>
    :root { color-scheme: light; font-family: system-ui, -apple-system, sans-serif; }
    body { margin: 0; padding: 24px; background: #f8fafc; color: #0f172a; }
    .card { max-width: 720px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 20px 24px; box-shadow: 0 1px 3px rgba(0,0,0,.05); }
    h1 { margin: 0 0 6px; font-size: 20px; }
    p { margin: 0 0 16px; color: #475569; font-size: 14px; line-height: 1.5; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 16px; }
    button { cursor: pointer; border: 1px solid #cbd5e1; background: #fff; color: #0f172a; border-radius: 8px; padding: 8px 14px; font-size: 13px; font-weight: 500; }
    button.primary { background: #2563eb; border-color: #2563eb; color: #fff; }
    button:hover { opacity: 0.92; }
    .status { font-family: ui-monospace, monospace; font-size: 12px; background: #f1f5f9; border-radius: 8px; padding: 12px; white-space: pre-wrap; color: #334155; }
  </style>
</head>
<body>
  <div class="card">
    <h1>IDB Desktop View — Demo Playground</h1>
    <p>This built-in page runs on <code>idb-demo://playground</code> with real IndexedDB, LocalStorage, and SessionStorage. Click <strong>Seed Sample Data</strong> (or it auto-seeds on first load) and inspect/edit records in the right panel.</p>
    <div class="actions">
      <button class="primary" id="btn-seed">Seed Sample Data</button>
      <button id="btn-add-user">Add Random User</button>
      <button id="btn-clear">Clear All Storage</button>
      <button id="btn-status">Refresh Counts</button>
    </div>
    <div class="status" id="status">Initializing...</div>
  </div>
  <script>
    const DB_NAME = 'AppCacheDB';
    const DB_VERSION = 1;

    function openDemoDb() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains('users')) {
            const users = db.createObjectStore('users', { keyPath: 'id', autoIncrement: true });
            users.createIndex('email', 'email', { unique: false });
            users.createIndex('role', 'role', { unique: false });
          }
          if (!db.objectStoreNames.contains('orders')) {
            const orders = db.createObjectStore('orders', { keyPath: 'orderId' });
            orders.createIndex('status', 'status', { unique: false });
          }
          if (!db.objectStoreNames.contains('audit_logs')) {
            db.createObjectStore('audit_logs'); // out-of-line keys
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }

    async function seedData(force = false) {
      const db = await openDemoDb();
      const tx = db.transaction(['users', 'orders', 'audit_logs'], 'readwrite');
      const usersStore = tx.objectStore('users');
      const countReq = usersStore.count();
      const existingCount = await new Promise((r) => { countReq.onsuccess = () => r(countReq.result); });

      if (force || existingCount === 0) {
        if (force) {
          usersStore.clear();
          tx.objectStore('orders').clear();
          tx.objectStore('audit_logs').clear();
        }
        [
          { name: 'Aarav Sharma', email: 'aarav@example.com', role: 'admin', active: true, profile: { city: 'Mumbai', plan: 'pro' }, createdAt: new Date().toISOString() },
          { name: 'Priya Nair', email: 'priya@example.com', role: 'editor', active: true, profile: { city: 'Bengaluru', plan: 'team' }, createdAt: new Date().toISOString() },
          { name: 'Rohan Verma', email: 'rohan@example.com', role: 'viewer', active: false, profile: { city: 'Delhi', plan: 'free' }, createdAt: new Date().toISOString() },
        ].forEach((u) => usersStore.add(u));

        const ordersStore = tx.objectStore('orders');
        [
          { orderId: 'ORD-1001', customer: 'Aarav Sharma', total: 2499, status: 'paid', items: ['Keyboard', 'USB-C Hub'] },
          { orderId: 'ORD-1002', customer: 'Priya Nair', total: 899, status: 'pending', items: ['Mouse Pad'] },
          { orderId: 'ORD-1003', customer: 'Rohan Verma', total: 4999, status: 'shipped', items: ['Monitor Stand'] },
        ].forEach((o) => ordersStore.put(o));

        const logsStore = tx.objectStore('audit_logs');
        logsStore.put({ event: 'APP_BOOT', level: 'info', meta: { version: '1.0.0' } }, 'log-001');
        logsStore.put({ event: 'SYNC_OK', level: 'info', meta: { synced: 3 } }, 'log-002');
      }

      await new Promise((res, rej) => { tx.oncomplete = res; tx.onerror = () => rej(tx.error); });
      db.close();

      if (force || localStorage.length === 0) {
        localStorage.setItem('theme', 'light');
        localStorage.setItem('user_preferences', JSON.stringify({ compactTable: false, pageSize: 15, notifications: true }));
        localStorage.setItem('feature_flags', JSON.stringify(['inline-json', 'bulk-export']));
      }
      if (force || sessionStorage.length === 0) {
        sessionStorage.setItem('session_id', 'sess_' + Math.random().toString(36).slice(2, 10));
        sessionStorage.setItem('active_tab', 'playground');
      }
      await refreshStatus();
    }

    async function refreshStatus() {
      const db = await openDemoDb();
      const tx = db.transaction(['users', 'orders', 'audit_logs'], 'readonly');
      const count = (store) => new Promise((r) => { const req = tx.objectStore(store).count(); req.onsuccess = () => r(req.result); });
      const [users, orders, logs] = await Promise.all([count('users'), count('orders'), count('audit_logs')]);
      db.close();
      document.getElementById('status').textContent = JSON.stringify({
        origin: window.location.origin,
        indexedDB: { AppCacheDB: { users, orders, audit_logs: logs } },
        localStorageKeys: localStorage.length,
        sessionStorageKeys: sessionStorage.length,
      }, null, 2);
    }

    document.getElementById('btn-seed').onclick = () => seedData(true);
    document.getElementById('btn-add-user').onclick = async () => {
      const db = await openDemoDb();
      const tx = db.transaction('users', 'readwrite');
      const id = Math.floor(Math.random() * 9000) + 1000;
      tx.objectStore('users').add({
        name: 'User ' + id,
        email: 'user' + id + '@example.com',
        role: ['admin', 'editor', 'viewer'][id % 3],
        active: id % 2 === 0,
        profile: { city: 'Pune', plan: 'starter' },
        createdAt: new Date().toISOString(),
      });
      await new Promise((r) => { tx.oncomplete = r; });
      db.close();
      await refreshStatus();
    };
    document.getElementById('btn-clear').onclick = async () => {
      const db = await openDemoDb();
      const tx = db.transaction(['users', 'orders', 'audit_logs'], 'readwrite');
      tx.objectStore('users').clear();
      tx.objectStore('orders').clear();
      tx.objectStore('audit_logs').clear();
      await new Promise((r) => { tx.oncomplete = r; });
      db.close();
      localStorage.clear();
      sessionStorage.clear();
      await refreshStatus();
    };
    document.getElementById('btn-status').onclick = refreshStatus;

    seedData(false).catch((err) => {
      document.getElementById('status').textContent = 'Error: ' + err.message;
    });
  </script>
</body>
</html>`;

let mainWindow: BrowserWindow | null = null;
const guestPreloadPath = path.join(__dirname, 'guest-preload.cjs');
const companionExtensionPath = app.isPackaged
	? path.join(process.resourcesPath, 'chrome-companion')
	: path.resolve(__dirname, '../chrome-companion');
const appIconPath = path.resolve(__dirname, '../build/icon.png');

function createWindow() {
	mainWindow = new BrowserWindow({
		width: 1440,
		height: 900,
		minWidth: 960,
		minHeight: 620,
		title: 'IDB Desktop View',
		icon: appIconPath,
		webPreferences: {
			preload: path.join(__dirname, 'main-preload.cjs'),
			contextIsolation: true,
			nodeIntegration: false,
			webviewTag: true,
		},
	});

	mainWindow.webContents.on('will-attach-webview', (_event, webPreferences) => {
		webPreferences.preload = guestPreloadPath;
		webPreferences.nodeIntegration = false;
		webPreferences.contextIsolation = true;
	});

	const devServerUrl = process.env.VITE_DEV_SERVER_URL;
	if (devServerUrl) {
		void mainWindow.loadURL(devServerUrl);
	} else {
		void mainWindow.loadFile(path.join(__dirname, '../dist-desktop/index.html'));
	}

	mainWindow.on('closed', () => {
		mainWindow = null;
	});
}

app.on('web-contents-created', (_event, contents) => {
	if (contents.getType() === 'webview') {
		contents.setWindowOpenHandler(({ url }) => {
			if (url.startsWith('http://') || url.startsWith('https://')) {
				void contents.loadURL(url);
			}
			return { action: 'deny' };
		});
	}
});

app.whenReady().then(async () => {
	const handleDemoProtocol = () =>
		new Response(DEMO_HTML, {
			headers: { 'content-type': 'text/html; charset=utf-8' },
		});

	protocol.handle('idb-demo', handleDemoProtocol);
	session.fromPartition('persist:idb-desktop-view').protocol.handle('idb-demo', handleDemoProtocol);

	ipcMain.on('desktop:get-guest-preload-url', (event) => {
		event.returnValue = pathToFileURL(guestPreloadPath).href;
	});

	ipcMain.on('desktop:get-companion-path', (event) => {
		event.returnValue = companionExtensionPath;
	});

	ipcMain.handle('desktop:copy-text', (_event, text: string) => {
		clipboard.writeText(text);
	});

	ipcMain.handle('desktop:open-companion-folder', async () => {
		const errMsg = await shell.openPath(companionExtensionPath);
		if (errMsg) {
			throw new Error(errMsg);
		}
	});

	ipcMain.handle('cdp:list-targets', async (_event, port: number) => {
		return listCdpTargets(port);
	});

	ipcMain.handle(
		'cdp:invoke',
		async (
			_event,
			{ wsUrl, action, payload }: { wsUrl: string; action: string; payload?: Record<string, any> }
		) => {
			return invokeCdpTarget(wsUrl, action, payload ?? {});
		}
	);

	ipcMain.handle('ext:get-status', () => {
		return getExtensionStatus();
	});

	ipcMain.handle('ext:refresh-tabs', () => {
		refreshExtensionTabs();
		return getExtensionStatus();
	});

	ipcMain.handle(
		'ext:invoke-tab',
		async (
			_event,
			{ tabId, action, payload }: { tabId: number; action: string; payload?: Record<string, any> }
		) => {
			return invokeExtensionTab(tabId, action, payload ?? {});
		}
	);

	setExtensionStatusListener((status) => {
		mainWindow?.webContents.send('ext:status-changed', status);
	});

	await startExtensionBridgeServer();

	ipcMain.handle(
		'desktop:save-json-file',
		async (_event, { defaultName, content }: { defaultName: string; content: string }) => {
			const result = await dialog.showSaveDialog({
				defaultPath: defaultName,
				filters: [{ name: 'JSON Files', extensions: ['json'] }],
			});
			if (result.canceled || !result.filePath) {
				return { canceled: true };
			}
			await fs.writeFile(result.filePath, content, 'utf-8');
			return { canceled: false, filePath: result.filePath };
		}
	);

	ipcMain.handle('desktop:open-external', async (_event, url: string) => {
		if (url.startsWith('https://') || url.startsWith('http://')) {
			await shell.openExternal(url);
		}
	});

	createWindow();

	app.on('activate', () => {
		if (BrowserWindow.getAllWindows().length === 0) {
			createWindow();
		}
	});
});

app.on('before-quit', () => {
	setExtensionStatusListener(null);
	stopExtensionBridgeServer();
	closeAllCdpSockets();
});

app.on('window-all-closed', () => {
	if (process.platform !== 'darwin') {
		app.quit();
	}
});
