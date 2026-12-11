# IDB Studio — IDB Desktop View

A desktop app (Windows, macOS, Linux) for inspecting and editing the **IndexedDB**,
**LocalStorage** and **SessionStorage** of any website, in a table UI with sorting, filtering,
inline JSON editing, import and export.

The same UI also ships as a standalone browser extension (drawer inside the page).

# Features

- Create, read, update, delete and duplicate records
- Server-side style pagination, sorting and filtering (indexed fields use IndexedDB indexes)
- Column visibility, JSON inspector, JSON import / export
- Dark and light themes; all colors live in [src/styles/theme.css](src/styles/theme.css)
- Three ways to connect to a site (see below)

# Connection modes

| Mode | What it inspects | Setup |
| --- | --- | --- |
| **Built-in** | Pages opened in the app's own browser pane | None. Starts on a demo playground (`idb-demo://playground`) with sample data |
| **Extension** | Your real, already logged-in Chrome tabs | Load the companion extension once (below) |
| **CDP** | Tabs of a Chrome or Edge started with remote debugging | Launch Chrome with `--remote-debugging-port=9222` |

All three modes run the same runtime ([src/databases/guestRuntime.ts](src/databases/guestRuntime.ts))
inside the target page. Only the transport differs:

- **Built-in:** `<webview>` + preload script, over Electron IPC
- **Extension:** companion extension ⇄ local WebSocket on `127.0.0.1:45790`
- **CDP:** `Runtime.evaluate` over the DevTools Protocol

## Installing the Chrome companion extension

1. In the app, switch to **Extension** mode, click **Setup**, then **Open folder** (or use the
   `chrome-companion` folder of this repo after running `npm run desktop:build`).
2. Open `chrome://extensions`, enable **Developer mode**, click **Load unpacked** and pick that
   folder.
3. The extension connects to the running app automatically; your open tabs appear in the tab picker.

# Development

Requires Node.js 24.

```bash
npm install
npm run desktop:dev        # Vite dev server + Electron with live rebuild
```

| Script | Purpose |
| --- | --- |
| `npm run desktop:build` | Build renderer (`dist-desktop`), Electron bundles (`dist-electron`) and `chrome-companion/content-bridge.js` |
| `npm run desktop:start` | Build, then run Electron |
| `npm run desktop:typecheck` | Typecheck desktop code |
| `npm run package:win` / `package:mac` / `package:linux` | Build installers into `release/` |
| `npm run dev` / `npm run build` / `npm run zip` | Standalone browser extension (WXT), output in `dist/` |

`chrome-companion/content-bridge.js` is generated from `content-bridge.ts` and is not committed.

## Project layout

```
electron/           Main process, preloads, CDP client, extension WebSocket bridge, build scripts
chrome-companion/   MV3 companion extension (bridges Chrome tabs to the desktop app)
src/desktop/        Desktop renderer entry and shell (browser pane, mode switcher)
src/components/     Shared table / panel UI
src/databases/      Bridge client, guest runtime, local IndexedDB and storage ops
src/state/          Preact signals state and subscribers
src/entrypoints/    Standalone browser extension (WXT)
```

## CI

[.github/workflows/build-desktop.yml](.github/workflows/build-desktop.yml) builds installers on
Windows, macOS and Linux, plus the companion and standalone extension ZIPs, and uploads them as
workflow artifacts. Nothing is published automatically.

# Built with

[Electron](https://www.electronjs.org/), [Preact](https://preactjs.com/) +
[@preact/signals](https://preactjs.com/guide/v10/signals/), [WXT](https://wxt.dev/),
[Dexie](https://dexie.org/), [TanStack Table](https://tanstack.com/table/),
[Tailwind CSS](https://tailwindcss.com/), [shadcn/ui](https://ui.shadcn.com/),
[react-json-view](https://github.com/mac-s-g/react-json-view)

# Contributing

Branch from `main` using `feature/*` or `fix/*`, then open a pull request against `main`.

Commits must follow `<gitmoji> type: subject` (enforced by commitlint):

```
✨ feat: add cookie storage support
🐛 fix: resolve table sorting issue
📝 docs: update installation guide
```

# License

GNU General Public License v3.0. See [LICENSE](LICENSE).

Portions of the storage and table code are derived from
[idb-crud](https://github.com/haroonwaves/idb-crud) (GPL-3.0) by Usman Haroon.
