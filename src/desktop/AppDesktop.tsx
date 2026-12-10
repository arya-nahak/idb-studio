import { Panels } from '@/components/panels/Panels';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/Dialog';
import { Tooltip } from '@/components/ui/Tooltip';
import {
	CdpTargetInfo,
	ChromeTabInfo,
	ConnectionMode,
	setActiveWebview,
	setBridgeTarget,
	storageBridge,
	WebviewElement,
} from '@/databases/bridge';
import { state } from '@/state/state';
import { batch } from '@preact/signals';
import {
	ArrowLeft,
	ArrowRight,
	Bug,
	Check,
	Chrome,
	Columns2,
	Copy,
	Database,
	FolderOpen,
	Globe,
	HelpCircle,
	Home,
	PanelLeft,
	PanelRight,
	Plug,
	RefreshCw,
	RotateCw,
	Terminal,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'preact/hooks';

type ViewMode = 'split' | 'browser' | 'inspector';

const DEMO_URL = 'idb-demo://playground/';

function normalizeUrl(raw: string): string {
	const trimmed = raw.trim();
	if (!trimmed) return DEMO_URL;
	if (/^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed)) return trimmed;
	if (trimmed.startsWith('localhost') || /^127\.0\.0\.1|^0\.0\.0\.0|:\d+/.test(trimmed)) {
		return `http://${trimmed}`;
	}
	return `https://${trimmed}`;
}

export function AppDesktop() {
	const webviewRef = useRef<WebviewElement | null>(null);
	const containerRef = useRef<HTMLDivElement | null>(null);

	const [connectionMode, setConnectionMode] = useState<ConnectionMode>('webview');
	const connectionModeRef = useRef<ConnectionMode>('webview');
	connectionModeRef.current = connectionMode;

	// Webview state
	const [urlInput, setUrlInput] = useState(DEMO_URL);
	const [activeUrl, setActiveUrl] = useState(DEMO_URL);
	const [isLoadingPage, setIsLoadingPage] = useState(false);
	const [loadError, setLoadError] = useState<string | null>(null);
	const [canGoBack, setCanGoBack] = useState(false);
	const [canGoForward, setCanGoForward] = useState(false);
	const [viewMode, setViewMode] = useState<ViewMode>('split');
	const [browserWidthPct, setBrowserWidthPct] = useState(38);
	const [isDraggingSplit, setIsDraggingSplit] = useState(false);

	// Chrome Companion Extension state
	const [extConnected, setExtConnected] = useState(false);
	const [extTabs, setExtTabs] = useState<ChromeTabInfo[]>([]);
	const [selectedExtTabId, setSelectedExtTabId] = useState<number | null>(null);
	const [extHelpOpen, setExtHelpOpen] = useState(false);
	const [copiedText, setCopiedText] = useState<string | null>(null);

	// Chrome CDP state
	const [cdpPort, setCdpPort] = useState('9222');
	const [cdpTargets, setCdpTargets] = useState<CdpTargetInfo[]>([]);
	const [selectedCdpWsUrl, setSelectedCdpWsUrl] = useState('');
	const [cdpError, setCdpError] = useState<string | null>(null);
	const [cdpLoading, setCdpLoading] = useState(false);
	const [cdpHelpOpen, setCdpHelpOpen] = useState(false);

	const origin = state.desktop.origin.value;
	const guestPreloadUrl = window.desktopApi?.guestPreloadUrl ?? '';
	const companionPath = window.desktopApi?.companionPath ?? '';

	const resetInspectorTables = useCallback(() => {
		batch(() => {
			state.database.selected.value = '';
			state.database.table.value = '';
			state.dataTable.rows.value = [];
			state.dataTable.columns.value = [];
			state.dataTable.totalRows.value = 0;
			state.desktop.schemas.value = [];
		});
	}, []);

	const syncOriginAndRefresh = useCallback(async (retryIfEmpty = false) => {
		if (!storageBridge.isActive()) {
			batch(() => {
				state.desktop.origin.value = '';
				state.desktop.isWebviewReady.value = false;
				state.desktop.refreshTick.value += 1;
			});
			return;
		}

		try {
			const nextOrigin = await storageBridge.getOrigin();
			const prevOrigin = state.desktop.origin.peek();
			batch(() => {
				if (prevOrigin && prevOrigin !== nextOrigin) {
					state.database.selected.value = '';
					state.database.table.value = '';
					state.dataTable.rows.value = [];
					state.dataTable.columns.value = [];
					state.dataTable.totalRows.value = 0;
				}
				state.desktop.origin.value = nextOrigin;
				state.desktop.isWebviewReady.value = true;
				state.desktop.refreshTick.value += 1;
			});
			if (retryIfEmpty) {
				setTimeout(() => {
					if (state.desktop.schemas.peek().length === 0 && storageBridge.isActive()) {
						state.desktop.refreshTick.value += 1;
					}
				}, 600);
			}
		} catch (err) {
			console.warn('Could not sync target origin:', err);
		}
	}, []);

	// Attach webview listeners once
	useEffect(() => {
		const webview = webviewRef.current;
		if (!webview) return;

		setActiveWebview(webview);

		const updateNavButtons = () => {
			try {
				setCanGoBack(webview.canGoBack());
				setCanGoForward(webview.canGoForward());
				const current = webview.getURL();
				if (current) setUrlInput(current);
			} catch {
				// Webview not ready yet
			}
		};

		const onStartLoading = () => {
			setIsLoadingPage(true);
			setLoadError(null);
		};
		const onStopLoading = () => {
			setIsLoadingPage(false);
			updateNavButtons();
		};
		const onFinishLoad = () => {
			setIsLoadingPage(false);
			setLoadError(null);
			updateNavButtons();
			if (connectionModeRef.current === 'webview') {
				void syncOriginAndRefresh(true);
			}
		};
		const onNavigate = (e: Event) => {
			const navEvent = e as Event & { url?: string };
			if (navEvent.url) setUrlInput(navEvent.url);
			updateNavButtons();
		};
		const onNavigateInPage = (e: Event) => {
			const navEvent = e as Event & { url?: string };
			if (navEvent.url) setUrlInput(navEvent.url);
			updateNavButtons();
			if (connectionModeRef.current === 'webview') {
				void syncOriginAndRefresh();
			}
		};
		const onFailLoad = (e: Event) => {
			const failEvent = e as Event & {
				errorCode?: number;
				errorDescription?: string;
				isMainFrame?: boolean;
			};
			if (failEvent.isMainFrame && failEvent.errorCode !== -3) {
				setIsLoadingPage(false);
				setLoadError(failEvent.errorDescription || 'Failed to load URL');
			}
		};

		webview.addEventListener('did-start-loading', onStartLoading);
		webview.addEventListener('did-stop-loading', onStopLoading);
		webview.addEventListener('did-finish-load', onFinishLoad);
		webview.addEventListener('did-navigate', onNavigate);
		webview.addEventListener('did-navigate-in-page', onNavigateInPage);
		webview.addEventListener('did-fail-load', onFailLoad);

		return () => {
			webview.removeEventListener('did-start-loading', onStartLoading);
			webview.removeEventListener('did-stop-loading', onStopLoading);
			webview.removeEventListener('did-finish-load', onFinishLoad);
			webview.removeEventListener('did-navigate', onNavigate);
			webview.removeEventListener('did-navigate-in-page', onNavigateInPage);
			webview.removeEventListener('did-fail-load', onFailLoad);
			setActiveWebview(null);
		};
	}, []); // eslint-disable-line react-hooks/exhaustive-deps

	// Subscribe to Chrome Extension Bridge status
	useEffect(() => {
		const api = window.desktopApi;
		if (!api) return;

		const applyStatus = (status: { connected: boolean; tabs: ChromeTabInfo[] }) => {
			setExtConnected(status.connected);
			setExtTabs(status.tabs);
			setSelectedExtTabId((prev) => {
				if (prev !== null && status.tabs.some((t) => t.tabId === prev)) {
					return prev;
				}
				const preferred =
					status.tabs.find((t) => t.url.includes('localhost')) ||
					status.tabs.find((t) => t.active) ||
					status.tabs[0];
				return preferred ? preferred.tabId : null;
			});
		};

		void api.extGetStatus().then(applyStatus);
		const unsubscribe = api.onExtStatusChange(applyStatus);
		return unsubscribe;
	}, []);

	// Keep bridge target synced when mode or selected tab changes
	useEffect(() => {
		setBridgeTarget({
			mode: connectionMode,
			cdpWsUrl: selectedCdpWsUrl || null,
			extTabId: selectedExtTabId,
		});
		if (connectionMode === 'webview') {
			void syncOriginAndRefresh();
		} else if (connectionMode === 'extension' && selectedExtTabId !== null) {
			void syncOriginAndRefresh();
		} else if (connectionMode === 'cdp' && selectedCdpWsUrl) {
			void syncOriginAndRefresh();
		} else {
			resetInspectorTables();
			state.desktop.origin.value = '';
			state.desktop.isWebviewReady.value = false;
			state.desktop.refreshTick.value += 1;
		}
	}, [connectionMode, selectedExtTabId, selectedCdpWsUrl, syncOriginAndRefresh, resetInspectorTables]);

	// Split resizer drag handlers
	useEffect(() => {
		if (!isDraggingSplit) return;

		const handlePointerMove = (e: MouseEvent) => {
			const container = containerRef.current;
			if (!container) return;
			const rect = container.getBoundingClientRect();
			const pct = ((e.clientX - rect.left) / rect.width) * 100;
			setBrowserWidthPct(Math.min(72, Math.max(20, pct)));
		};

		const handlePointerUp = () => setIsDraggingSplit(false);

		window.addEventListener('mousemove', handlePointerMove);
		window.addEventListener('mouseup', handlePointerUp);
		return () => {
			window.removeEventListener('mousemove', handlePointerMove);
			window.removeEventListener('mouseup', handlePointerUp);
		};
	}, [isDraggingSplit]);

	const handleConnectCdp = async () => {
		const api = window.desktopApi;
		if (!api) return;
		const parsedPort = Number.parseInt(cdpPort, 10) || 9222;
		setCdpLoading(true);
		setCdpError(null);
		try {
			const targets = await api.cdpListTargets(parsedPort);
			setCdpTargets(targets);
			if (targets.length === 0) {
				setSelectedCdpWsUrl('');
				setCdpError('Connected to CDP, but no inspectable Chrome tabs were found.');
			} else {
				const existing = targets.find((t) => t.webSocketDebuggerUrl === selectedCdpWsUrl);
				const preferred =
					existing ||
					targets.find((t) => t.url.includes('localhost')) ||
					targets[0]!;
				setSelectedCdpWsUrl(preferred.webSocketDebuggerUrl);
			}
		} catch (err) {
			setCdpTargets([]);
			setSelectedCdpWsUrl('');
			setCdpError(err instanceof Error ? err.message : String(err));
		} finally {
			setCdpLoading(false);
		}
	};

	const switchMode = (next: ConnectionMode) => {
		resetInspectorTables();
		setConnectionMode(next);
		if (next === 'cdp' && cdpTargets.length === 0) {
			void handleConnectCdp();
		}
		if (next === 'extension') {
			void window.desktopApi?.extRefreshTabs();
		}
	};

	const handleCopy = async (label: string, text: string) => {
		await window.desktopApi?.copyText(text);
		setCopiedText(label);
		setTimeout(() => setCopiedText(null), 1800);
	};

	const navigateTo = (target: string) => {
		const normalized = normalizeUrl(target);
		setUrlInput(normalized);
		setActiveUrl(normalized);
		setLoadError(null);
		if (webviewRef.current) {
			webviewRef.current.src = normalized;
		}
	};

	const handleSubmitUrl = (e: Event) => {
		e.preventDefault();
		navigateTo(urlInput);
	};

	const WebviewTag = 'webview' as any;
	const showWebviewPane = connectionMode === 'webview' && viewMode !== 'inspector';
	const showInspectorPane = connectionMode !== 'webview' || viewMode !== 'browser';

	return (
		<div
			id="idb-crud-app"
			className="flex h-screen w-screen flex-col overflow-hidden bg-white text-gray-900"
		>
			{/* Top Desktop Browser & Connection Bar */}
			<header className="flex h-12 shrink-0 items-center justify-between gap-2.5 border-b border-gray-200 bg-gray-50/80 px-3 select-none">
				{/* Brand + Connection Mode Switcher */}
				<div className="flex shrink-0 items-center gap-2">
					<div className="flex items-center gap-1.5 rounded-md bg-blue-600 px-2 py-1 text-xs font-semibold text-white shadow-2xs">
						<Database className="size-3.5" />
						<span>IDB Desktop</span>
					</div>

					<div className="flex items-center rounded-lg border border-gray-200 bg-white p-0.5 text-xs">
						<Tooltip content="Built-in Browser Webview">
							<button
								type="button"
								onClick={() => switchMode('webview')}
								className={`flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 transition-colors ${
									connectionMode === 'webview'
										? 'bg-blue-50 font-medium text-blue-600'
										: 'text-gray-600 hover:bg-gray-100'
								}`}
							>
								<Globe className="size-3.5" />
								<span>Webview</span>
							</button>
						</Tooltip>
						<Tooltip content="Use existing logged-in Chrome via Companion Extension (No 2nd login)">
							<button
								type="button"
								onClick={() => switchMode('extension')}
								className={`flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 transition-colors ${
									connectionMode === 'extension'
										? 'bg-blue-50 font-medium text-blue-600'
										: 'text-gray-600 hover:bg-gray-100'
								}`}
							>
								<Plug className="size-3.5" />
								<span>Chrome Ext</span>
								<span
									className={`ml-0.5 size-1.5 rounded-full ${
										extConnected ? 'bg-emerald-500' : 'bg-gray-300'
									}`}
								/>
							</button>
						</Tooltip>
						<Tooltip content="Connect to Chrome/Edge Remote Debugging (CDP port)">
							<button
								type="button"
								onClick={() => switchMode('cdp')}
								className={`flex h-6 cursor-pointer items-center gap-1 rounded-md px-2 transition-colors ${
									connectionMode === 'cdp'
										? 'bg-blue-50 font-medium text-blue-600'
										: 'text-gray-600 hover:bg-gray-100'
								}`}
							>
								<Chrome className="size-3.5" />
								<span>Chrome CDP</span>
							</button>
						</Tooltip>
					</div>
				</div>

				{/* Mode-specific middle controls */}
				{connectionMode === 'webview' && (
					<div className="flex min-w-0 flex-1 items-center gap-1.5">
						<Tooltip content="Back">
							<button
								type="button"
								disabled={!canGoBack}
								onClick={() => webviewRef.current?.goBack()}
								className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
							>
								<ArrowLeft className="size-3.5" />
							</button>
						</Tooltip>
						<Tooltip content="Forward">
							<button
								type="button"
								disabled={!canGoForward}
								onClick={() => webviewRef.current?.goForward()}
								className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40"
							>
								<ArrowRight className="size-3.5" />
							</button>
						</Tooltip>
						<Tooltip content="Reload page">
							<button
								type="button"
								onClick={() => webviewRef.current?.reload()}
								className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100"
							>
								<RotateCw
									className={`size-3.5 ${isLoadingPage ? 'animate-spin text-blue-600' : ''}`}
								/>
							</button>
						</Tooltip>
						<Tooltip content="Open Demo Playground">
							<button
								type="button"
								onClick={() => navigateTo(DEMO_URL)}
								className="flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100"
							>
								<Home className="size-3.5" />
							</button>
						</Tooltip>
						<form onSubmit={handleSubmitUrl} className="flex min-w-0 flex-1 items-center gap-1.5">
							<div className="relative flex min-w-0 flex-1 items-center">
								<Globe className="absolute left-2.5 size-3.5 text-gray-400" />
								<input
									type="text"
									value={urlInput}
									onInput={(e) => setUrlInput((e.target as HTMLInputElement).value)}
									placeholder="Enter URL (e.g. localhost:3000, idb-demo://playground)"
									className="h-8 w-full rounded-lg border border-gray-200 bg-white pr-3 pl-8 font-mono text-xs text-gray-800 outline-none transition-colors focus:border-blue-500 focus:ring-1 focus:ring-blue-500/20"
								/>
							</div>
							<button
								type="submit"
								className="h-8 shrink-0 cursor-pointer rounded-lg bg-gray-900 px-3 text-xs font-medium text-white transition-colors hover:bg-gray-800"
							>
								Go
							</button>
						</form>
					</div>
				)}

				{connectionMode === 'extension' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<span
							className={`inline-flex shrink-0 items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium ${
								extConnected
									? 'border-emerald-200 bg-emerald-50 text-emerald-700'
									: 'border-amber-200 bg-amber-50 text-amber-700'
							}`}
						>
							<span
								className={`size-1.5 rounded-full ${
									extConnected ? 'bg-emerald-500' : 'bg-amber-500'
								}`}
							/>
							{extConnected ? `Connected (${extTabs.length} tabs)` : 'Extension not connected'}
						</span>

						<select
							value={selectedExtTabId ?? ''}
							onChange={(e) => {
								const val = (e.target as HTMLSelectElement).value;
								setSelectedExtTabId(val ? Number(val) : null);
							}}
							disabled={extTabs.length === 0}
							className="h-8 min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 outline-none focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-400"
						>
							{extTabs.length === 0 ? (
								<option value="">No Chrome tabs available — install Companion Extension</option>
							) : (
								extTabs.map((t) => (
									<option key={t.tabId} value={t.tabId}>
										{t.title} — {t.url}
									</option>
								))
							)}
						</select>

						<button
							type="button"
							onClick={() => setExtHelpOpen(true)}
							className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-2.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100"
						>
							<HelpCircle className="size-3.5" />
							<span>Setup</span>
						</button>
					</div>
				)}

				{connectionMode === 'cdp' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<div className="flex shrink-0 items-center gap-1">
							<span className="text-xs text-gray-500">Port:</span>
							<input
								type="text"
								value={cdpPort}
								onInput={(e) => setCdpPort((e.target as HTMLInputElement).value)}
								className="h-8 w-16 rounded-lg border border-gray-200 bg-white px-2 font-mono text-xs text-gray-800 outline-none focus:border-blue-500"
							/>
							<button
								type="button"
								disabled={cdpLoading}
								onClick={() => void handleConnectCdp()}
								className="h-8 cursor-pointer rounded-lg bg-gray-900 px-2.5 text-xs font-medium text-white transition-colors hover:bg-gray-800 disabled:opacity-50"
							>
								{cdpLoading ? 'Scanning...' : 'Connect'}
							</button>
						</div>

						<select
							value={selectedCdpWsUrl}
							onChange={(e) => setSelectedCdpWsUrl((e.target as HTMLSelectElement).value)}
							disabled={cdpTargets.length === 0}
							className="h-8 min-w-0 flex-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs text-gray-800 outline-none focus:border-blue-500 disabled:bg-gray-100 disabled:text-gray-400"
						>
							{cdpTargets.length === 0 ? (
								<option value="">No CDP tabs connected</option>
							) : (
								cdpTargets.map((t) => (
									<option key={t.id} value={t.webSocketDebuggerUrl}>
										{t.title} — {t.url}
									</option>
								))
							)}
						</select>

						<button
							type="button"
							onClick={() => setCdpHelpOpen(true)}
							className="flex h-8 shrink-0 cursor-pointer items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
						>
							<HelpCircle className="size-3.5" />
							<span>How to</span>
						</button>
					</div>
				)}

				{/* Right: Origin Badge + Layout Switcher + Sync */}
				<div className="flex shrink-0 items-center gap-1.5">
					{origin && (
						<span
							title={`Inspecting origin: ${origin}`}
							className="hidden max-w-44 truncate rounded-md border border-emerald-200 bg-emerald-50 px-2 py-1 font-mono text-[11px] font-medium text-emerald-700 xl:inline-block"
						>
							{origin}
						</span>
					)}

					{connectionMode === 'webview' && (
						<div className="flex items-center rounded-lg border border-gray-200 bg-white p-0.5">
							<Tooltip content="Browser only">
								<button
									type="button"
									onClick={() => setViewMode('browser')}
									className={`flex h-6 cursor-pointer items-center rounded-md px-2 text-xs transition-colors ${
										viewMode === 'browser'
											? 'bg-blue-50 font-medium text-blue-600'
											: 'text-gray-600 hover:bg-gray-100'
									}`}
								>
									<PanelLeft className="size-3.5" />
								</button>
							</Tooltip>
							<Tooltip content="Split view (Browser + Inspector)">
								<button
									type="button"
									onClick={() => setViewMode('split')}
									className={`flex h-6 cursor-pointer items-center rounded-md px-2 text-xs transition-colors ${
										viewMode === 'split'
											? 'bg-blue-50 font-medium text-blue-600'
											: 'text-gray-600 hover:bg-gray-100'
									}`}
								>
									<Columns2 className="size-3.5" />
								</button>
							</Tooltip>
							<Tooltip content="Inspector only">
								<button
									type="button"
									onClick={() => setViewMode('inspector')}
									className={`flex h-6 cursor-pointer items-center rounded-md px-2 text-xs transition-colors ${
										viewMode === 'inspector'
											? 'bg-blue-50 font-medium text-blue-600'
											: 'text-gray-600 hover:bg-gray-100'
									}`}
								>
									<PanelRight className="size-3.5" />
								</button>
							</Tooltip>
						</div>
					)}

					<Tooltip content="Sync storage from target">
						<button
							type="button"
							onClick={() => {
								if (connectionMode === 'extension') {
									void window.desktopApi?.extRefreshTabs();
								}
								void syncOriginAndRefresh();
							}}
							className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-medium text-gray-700 transition-colors hover:bg-gray-100"
						>
							<RefreshCw className="size-3.5" />
							<span className="hidden md:inline">Sync</span>
						</button>
					</Tooltip>

					{connectionMode === 'webview' && (
						<Tooltip content="Open Webview DevTools">
							<button
								type="button"
								onClick={() => webviewRef.current?.openDevTools()}
								className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-600 transition-colors hover:bg-gray-100"
							>
								<Bug className="size-3.5" />
							</button>
						</Tooltip>
					)}
				</div>
			</header>

			{/* Optional CDP / Extension inline banner */}
			{connectionMode === 'cdp' && cdpError && (
				<div className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-4 py-2 text-xs text-amber-800">
					<span>{cdpError}</span>
					<div className="flex shrink-0 gap-2">
						<button
							type="button"
							onClick={() => setCdpHelpOpen(true)}
							className="cursor-pointer rounded border border-amber-300 bg-white px-2 py-0.5 font-medium hover:bg-amber-100"
						>
							Show Launch Command
						</button>
						<button
							type="button"
							onClick={() => switchMode('extension')}
							className="cursor-pointer rounded bg-blue-600 px-2 py-0.5 font-medium text-white hover:bg-blue-700"
						>
							Use Chrome Extension Instead
						</button>
					</div>
				</div>
			)}

			{connectionMode === 'extension' && !extConnected && (
				<div className="flex items-center justify-between gap-3 border-b border-blue-200 bg-blue-50/80 px-4 py-2 text-xs text-blue-800">
					<span>
						Existing logged-in Chrome tabs (like <strong>localhost:3000</strong>) inspect karne ke liye{' '}
						<strong>chrome-companion</strong> extension ko ek baar Chrome mein Load Unpacked karein — bina dobara login ya Chrome restart ke.
					</span>
					<button
						type="button"
						onClick={() => setExtHelpOpen(true)}
						className="shrink-0 cursor-pointer rounded bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700"
					>
						Setup Steps
					</button>
				</div>
			)}

			{/* Main Split Workspace */}
			<div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
				{/* Left: Embedded Target Webview (always mounted so bridge stays alive) */}
				<div
					className="relative flex h-full shrink-0 flex-col overflow-hidden bg-slate-50"
					style={{
						width: !showWebviewPane
							? '0px'
							: viewMode === 'browser'
								? '100%'
								: `${browserWidthPct}%`,
						display: showWebviewPane ? 'flex' : 'none',
					}}
				>
					{loadError && (
						<div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
							<span className="truncate">
								Failed to load <strong>{activeUrl}</strong>: {loadError}
							</span>
							<div className="flex shrink-0 gap-1.5">
								<button
									type="button"
									onClick={() => webviewRef.current?.reload()}
									className="cursor-pointer rounded border border-red-300 bg-white px-2 py-0.5 text-xs hover:bg-red-100"
								>
									Retry
								</button>
								<button
									type="button"
									onClick={() => navigateTo(DEMO_URL)}
									className="cursor-pointer rounded bg-blue-600 px-2 py-0.5 text-xs text-white hover:bg-blue-700"
								>
									Demo Playground
								</button>
							</div>
						</div>
					)}

					<WebviewTag
						ref={webviewRef}
						src={DEMO_URL}
						preload={guestPreloadUrl}
						partition="persist:idb-desktop-view"
						className="h-full w-full flex-1 bg-white"
					/>

					{isDraggingSplit && <div className="absolute inset-0 z-20 cursor-col-resize" />}
				</div>

				{/* Resizable Divider */}
				{showWebviewPane && showInspectorPane && (
					<div
						role="separator"
						aria-orientation="vertical"
						onMouseDown={() => setIsDraggingSplit(true)}
						className="relative z-10 w-1 shrink-0 cursor-col-resize bg-gray-200 transition-colors hover:bg-blue-500"
					/>
				)}

				{/* Right: IDB CRUD Inspector */}
				<div
					className="relative min-w-0 flex-1 overflow-hidden bg-white"
					style={{
						display: showInspectorPane ? 'block' : 'none',
					}}
				>
					{isDraggingSplit && <div className="absolute inset-0 z-20 cursor-col-resize" />}
					<Panels />
				</div>
			</div>

			{/* Chrome Companion Extension Setup Dialog */}
			<Dialog open={extHelpOpen} onOpenChange={setExtHelpOpen}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>Connect Your Logged-in Chrome (Zero Re-login)</DialogTitle>
						<DialogDescription>
							Load the companion extension once in your existing Chrome browser. It bridges your logged-in tabs (like localhost:3000) to IDB Desktop View.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2 text-xs text-gray-700">
						<ol className="list-decimal space-y-2 pl-4">
							<li>
								Open <code className="rounded bg-gray-100 px-1.5 py-0.5 font-mono">chrome://extensions</code> in your Chrome browser and enable <strong>Developer mode</strong> (top right).
							</li>
							<li>
								Click <strong>Load unpacked</strong> and select this folder:
								<div className="mt-1.5 flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 p-2 font-mono text-[11px] text-gray-800">
									<span className="min-w-0 flex-1 truncate">{companionPath}</span>
									<button
										type="button"
										onClick={() => void handleCopy('extPath', companionPath)}
										className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs font-sans hover:bg-gray-100"
									>
										{copiedText === 'extPath' ? (
											<Check className="size-3 text-emerald-600" />
										) : (
											<Copy className="size-3" />
										)}
										<span>{copiedText === 'extPath' ? 'Copied' : 'Copy'}</span>
									</button>
									<button
										type="button"
										onClick={() => void window.desktopApi?.openCompanionFolder()}
										className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 py-1 text-xs font-sans font-medium text-blue-700 hover:bg-blue-100"
									>
										<FolderOpen className="size-3" />
										<span>Open Folder</span>
									</button>
								</div>
							</li>
							<li>
								Your open Chrome tabs (including <strong>localhost:3000</strong>) will appear automatically in the <strong>Chrome Ext</strong> tab selector above.
							</li>
						</ol>
					</div>
				</DialogContent>
			</Dialog>

			{/* Chrome CDP Setup Dialog */}
			<Dialog open={cdpHelpOpen} onOpenChange={setCdpHelpOpen}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>Connect via Chrome DevTools Protocol (CDP)</DialogTitle>
						<DialogDescription>
							CDP lets IDB Desktop View inspect any Chrome/Edge tab started with remote debugging enabled.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2 text-xs text-gray-700">
						<p>
							Launch Chrome with remote debugging on port <strong>{cdpPort || '9222'}</strong> (note: recent Chrome requires a separate <code>--user-data-dir</code> if another Chrome window is already open):
						</p>
						<div className="flex items-center gap-2 rounded-md border border-gray-200 bg-gray-50 p-2 font-mono text-[11px] text-gray-800">
							<Terminal className="size-3.5 shrink-0 text-gray-500" />
							<span className="min-w-0 flex-1 break-all">
								chrome.exe --remote-debugging-port={cdpPort || '9222'} --user-data-dir="%TEMP%\chrome-debug"
							</span>
							<button
								type="button"
								onClick={() =>
									void handleCopy(
										'cdpCmd',
										`chrome.exe --remote-debugging-port=${cdpPort || '9222'} --user-data-dir="%TEMP%\\chrome-debug"`
									)
								}
								className="flex shrink-0 cursor-pointer items-center gap-1 rounded border border-gray-300 bg-white px-2 py-1 text-xs font-sans hover:bg-gray-100"
							>
								{copiedText === 'cdpCmd' ? (
									<Check className="size-3 text-emerald-600" />
								) : (
									<Copy className="size-3" />
								)}
								<span>{copiedText === 'cdpCmd' ? 'Copied' : 'Copy'}</span>
							</button>
						</div>
						<p className="text-gray-500">
							Tip: If you don&apos;t want to restart Chrome or use flags, switch to <strong>Chrome Ext</strong> mode instead.
						</p>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
