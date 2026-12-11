import {
	app,
	BrowserWindow,
	clipboard,
	dialog,
	ipcMain,
	nativeTheme,
	protocol,
	session,
	shell,
} from 'electron';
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
    :root {
      color-scheme: light dark;
      --bg: oklch(1 0 0); --fg: oklch(0.22 0.004 260); --muted: oklch(0.5 0.006 260);
      --border: oklch(0.86 0.003 260); --subtle: oklch(0.96 0.001 260); --hover: oklch(0.935 0.002 260);
      --primary: oklch(0.52 0.1 182); --on-primary: oklch(0.99 0 0);
      font: 13px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif;
    }
    @media (prefers-color-scheme: dark) {
      :root {
        --bg: oklch(0.205 0.002 260); --fg: oklch(0.93 0.002 260); --muted: oklch(0.69 0.004 260);
        --border: oklch(0.34 0.004 260); --subtle: oklch(0.225 0.002 260); --hover: oklch(0.27 0.003 260);
        --primary: oklch(0.75 0.12 178); --on-primary: oklch(0.19 0.03 180);
      }
    }
    body { margin: 0; padding: 28px 32px; background: var(--bg); color: var(--fg); }
    .card { max-width: 640px; }
    h1 { margin: 0 0 4px; font-size: 15px; font-weight: 600; }
    p { margin: 0 0 18px; color: var(--muted); max-width: 60ch; }
    code { font-family: 'JetBrains Mono', 'Cascadia Mono', Consolas, ui-monospace, monospace; font-size: 12px; color: var(--fg); }
    .actions { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 18px; }
    button { cursor: pointer; font: inherit; font-size: 12px; font-weight: 500; height: 28px; padding: 0 10px; border-radius: 4px; border: 1px solid var(--border); background: var(--bg); color: var(--fg); }
    button:hover { background: var(--hover); }
    button.primary { background: var(--primary); border-color: var(--primary); color: var(--on-primary); }
    button.primary:hover { filter: brightness(0.95); }
    .status { font-family: 'JetBrains Mono', 'Cascadia Mono', Consolas, ui-monospace, monospace; font-size: 12px; line-height: 1.6; background: var(--subtle); border: 1px solid var(--border); border-radius: 4px; padding: 10px 12px; white-space: pre-wrap; }
  </style>
</head>
<body>
  <div class="card">
    <h1>Demo playground</h1>
    <p>A local page at <code>idb-demo://playground</code> with real IndexedDB, LocalStorage and SessionStorage data. It seeds itself on first load. Open <code>AppCacheDB</code> in the inspector to browse it, or type any URL above.</p>
    <div class="actions">
      <button class="primary" id="btn-seed">Reset sample data</button>
      <button id="btn-add-user">Add a user</button>
      <button id="btn-clear">Clear everything</button>
      <button id="btn-status">Recount</button>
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

	// Keep native UI (title bar, form controls) and the guest page's prefers-color-scheme in step with the app theme
	ipcMain.on('desktop:set-theme', (_event, theme: unknown) => {
		nativeTheme.themeSource = theme === 'light' ? 'light' : 'dark';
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
