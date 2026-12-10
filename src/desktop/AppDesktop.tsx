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
import { state, toggleDesktopTheme } from '@/state/state';
import { batch } from '@preact/signals';
import {
	ArrowLeft,
	ArrowRight,
	Bug,
	Check,
	Chrome,
	Columns2,
	Copy,
	FolderOpen,
	Globe,
	HelpCircle,
	Home,
	Moon,
	PanelLeft,
	PanelRight,
	Plug,
	RefreshCw,
	RotateCw,
	Sun,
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
	const theme = state.desktop.theme.value;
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
			className="flex h-screen w-screen flex-col overflow-hidden bg-slate-50 text-slate-900 dark:bg-[#090d16] dark:text-slate-100"
		>
			{/* Top Desktop Studio Bar */}
			<header className="flex h-13 shrink-0 items-center justify-between gap-2.5 border-b border-slate-200/80 bg-white/90 px-3.5 backdrop-blur-md select-none dark:border-slate-800/90 dark:bg-[#0d1320]/95">
				{/* Brand + Connection Mode Switcher */}
				<div className="flex shrink-0 items-center gap-2.5">
					<div className="flex items-center gap-2 pr-1">
						<svg
							width="24"
							height="24"
							viewBox="0 0 512 512"
							fill="none"
							className="shrink-0 rounded-md shadow-sm"
							aria-hidden="true"
						>
							<defs>
								<linearGradient id="hdrBg" x1="40" y1="30" x2="472" y2="482" gradientUnits="userSpaceOnUse">
									<stop offset="0%" stopColor="#0B1120" />
									<stop offset="52%" stopColor="#1E1B4B" />
									<stop offset="100%" stopColor="#1D4ED8" />
								</linearGradient>
								<linearGradient id="hdrTop" x1="156" y1="120" x2="356" y2="210" gradientUnits="userSpaceOnUse">
									<stop offset="0%" stopColor="#67E8F9" />
									<stop offset="100%" stopColor="#818CF8" />
								</linearGradient>
							</defs>
							<rect x="16" y="16" width="480" height="480" rx="116" fill="url(#hdrBg)" />
							<path
								d="M144 260V326C144 352.5 194.1 374 256 374C317.9 374 368 352.5 368 326V260C368 286.5 317.9 308 256 308C194.1 308 144 286.5 144 260Z"
								fill="#38BDF8"
								fillOpacity="0.85"
							/>
							<path
								d="M144 182V240C144 266.5 194.1 288 256 288C317.9 288 368 266.5 368 240V182C368 208.5 317.9 230 256 230C194.1 230 144 208.5 144 182Z"
								fill="#6366F1"
							/>
							<ellipse cx="256" cy="182" rx="112" ry="48" fill="url(#hdrTop)" />
						</svg>
						<span className="text-xs font-semibold tracking-tight text-slate-900 dark:text-slate-100">
							IDB Studio
						</span>
					</div>

					<div className="flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5 text-xs dark:border-slate-800 dark:bg-[#090d16]">
						<Tooltip content="Built-in Browser Webview">
							<button
								type="button"
								onClick={() => switchMode('webview')}
								className={`flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 transition-all ${
									connectionMode === 'webview'
										? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
										: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
								className={`flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 transition-all ${
									connectionMode === 'extension'
										? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
										: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
								}`}
							>
								<Plug className="size-3.5" />
								<span>Chrome Ext</span>
								<span
									className={`ml-0.5 size-1.5 rounded-full ${
										extConnected
											? 'bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.8)]'
											: 'bg-slate-400 dark:bg-slate-600'
									}`}
								/>
							</button>
						</Tooltip>
						<Tooltip content="Connect to Chrome/Edge Remote Debugging (CDP port)">
							<button
								type="button"
								onClick={() => switchMode('cdp')}
								className={`flex h-7 cursor-pointer items-center gap-1.5 rounded-lg px-2.5 transition-all ${
									connectionMode === 'cdp'
										? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
										: 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
								className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							>
								<ArrowLeft className="size-3.5" />
							</button>
						</Tooltip>
						<Tooltip content="Forward">
							<button
								type="button"
								disabled={!canGoForward}
								onClick={() => webviewRef.current?.goForward()}
								className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							>
								<ArrowRight className="size-3.5" />
							</button>
						</Tooltip>
						<Tooltip content="Reload page">
							<button
								type="button"
								onClick={() => webviewRef.current?.reload()}
								className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							>
								<RotateCw
									className={`size-3.5 ${
										isLoadingPage ? 'animate-spin text-blue-600 dark:text-sky-400' : ''
									}`}
								/>
							</button>
						</Tooltip>
						<Tooltip content="Open Demo Playground">
							<button
								type="button"
								onClick={() => navigateTo(DEMO_URL)}
								className="flex size-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							>
								<Home className="size-3.5" />
							</button>
						</Tooltip>
						<form onSubmit={handleSubmitUrl} className="flex min-w-0 flex-1 items-center gap-1.5">
							<div className="relative flex min-w-0 flex-1 items-center">
								<Globe className="absolute left-3 size-3.5 text-slate-400 dark:text-slate-500" />
								<input
									type="text"
									value={urlInput}
									onInput={(e) => setUrlInput((e.target as HTMLInputElement).value)}
									placeholder="Enter URL (e.g. localhost:3000, idb-demo://playground)"
									className="h-8 w-full rounded-lg border border-slate-200 bg-slate-50/70 pr-3 pl-8.5 font-mono text-xs text-slate-800 outline-none transition-all focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-500/20 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200 dark:placeholder:text-slate-500 dark:focus:border-sky-500 dark:focus:bg-[#090d16] dark:focus:ring-sky-500/20"
								/>
							</div>
							<button
								type="submit"
								className="h-8 shrink-0 cursor-pointer rounded-lg bg-blue-600 px-3.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
							>
								Go
							</button>
						</form>
					</div>
				)}

				{connectionMode === 'extension' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<span
							className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
								extConnected
									? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
									: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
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
							className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200 dark:disabled:bg-slate-900 dark:disabled:text-slate-500"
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
							className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-500/20 dark:border-sky-500/30 dark:bg-sky-500/10 dark:text-sky-300 dark:hover:bg-sky-500/20"
						>
							<HelpCircle className="size-3.5" />
							<span>Setup</span>
						</button>
					</div>
				)}

				{connectionMode === 'cdp' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<div className="flex shrink-0 items-center gap-1.5">
							<span className="text-xs text-slate-500 dark:text-slate-400">Port:</span>
							<input
								type="text"
								value={cdpPort}
								onInput={(e) => setCdpPort((e.target as HTMLInputElement).value)}
								className="h-8 w-16 rounded-lg border border-slate-200 bg-white px-2 font-mono text-xs text-slate-800 outline-none focus:border-blue-500 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200"
							/>
							<button
								type="button"
								disabled={cdpLoading}
								onClick={() => void handleConnectCdp()}
								className="h-8 cursor-pointer rounded-lg bg-blue-600 px-3 text-xs font-medium text-white transition-colors hover:bg-blue-700 disabled:opacity-50 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
							>
								{cdpLoading ? 'Scanning...' : 'Connect'}
							</button>
						</div>

						<select
							value={selectedCdpWsUrl}
							onChange={(e) => setSelectedCdpWsUrl((e.target as HTMLSelectElement).value)}
							disabled={cdpTargets.length === 0}
							className="h-8 min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs text-slate-800 outline-none focus:border-blue-500 disabled:bg-slate-100 disabled:text-slate-400 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200 dark:disabled:bg-slate-900 dark:disabled:text-slate-500"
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
							className="flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
						>
							<HelpCircle className="size-3.5" />
							<span>How to</span>
						</button>
					</div>
				)}

				{/* Right: Origin Badge + Layout Switcher + Sync + Theme */}
				<div className="flex shrink-0 items-center gap-1.5">
					{origin && (
						<span
							title={`Inspecting origin: ${origin}`}
							className="hidden max-w-44 truncate rounded-lg border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-1 font-mono text-[11px] font-medium text-emerald-700 xl:inline-flex xl:items-center xl:gap-1.5 dark:text-emerald-300"
						>
							<span className="size-1.5 shrink-0 rounded-full bg-emerald-500" />
							<span className="truncate">{origin}</span>
						</span>
					)}

					{connectionMode === 'webview' && (
						<div className="flex items-center rounded-xl border border-slate-200/90 bg-slate-100/80 p-0.5 dark:border-slate-800 dark:bg-[#090d16]">
							<Tooltip content="Browser only">
								<button
									type="button"
									onClick={() => setViewMode('browser')}
									className={`flex h-7 cursor-pointer items-center rounded-lg px-2 text-xs transition-all ${
										viewMode === 'browser'
											? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
											: 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
									}`}
								>
									<PanelLeft className="size-3.5" />
								</button>
							</Tooltip>
							<Tooltip content="Split view (Browser + Inspector)">
								<button
									type="button"
									onClick={() => setViewMode('split')}
									className={`flex h-7 cursor-pointer items-center rounded-lg px-2 text-xs transition-all ${
										viewMode === 'split'
											? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
											: 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
									}`}
								>
									<Columns2 className="size-3.5" />
								</button>
							</Tooltip>
							<Tooltip content="Inspector only">
								<button
									type="button"
									onClick={() => setViewMode('inspector')}
									className={`flex h-7 cursor-pointer items-center rounded-lg px-2 text-xs transition-all ${
										viewMode === 'inspector'
											? 'bg-white font-medium text-blue-600 shadow-xs dark:bg-slate-800 dark:text-sky-400'
											: 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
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
							className="flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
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
								className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							>
								<Bug className="size-3.5" />
							</button>
						</Tooltip>
					)}

					<Tooltip content={theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}>
						<button
							type="button"
							onClick={toggleDesktopTheme}
							className="flex size-8 cursor-pointer items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-amber-300 dark:hover:bg-slate-800"
							aria-label="Toggle theme"
						>
							{theme === 'dark' ? <Sun className="size-3.5" /> : <Moon className="size-3.5" />}
						</button>
					</Tooltip>
				</div>
			</header>

			{/* Optional CDP / Extension inline banner */}
			{connectionMode === 'cdp' && cdpError && (
				<div className="flex items-center justify-between gap-3 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-200">
					<span>{cdpError}</span>
					<div className="flex shrink-0 gap-2">
						<button
							type="button"
							onClick={() => setCdpHelpOpen(true)}
							className="cursor-pointer rounded-md border border-amber-500/40 bg-white/80 px-2.5 py-1 font-medium text-amber-900 hover:bg-white dark:bg-slate-900 dark:text-amber-200 dark:hover:bg-slate-800"
						>
							Show Launch Command
						</button>
						<button
							type="button"
							onClick={() => switchMode('extension')}
							className="cursor-pointer rounded-md bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
						>
							Use Chrome Extension Instead
						</button>
					</div>
				</div>
			)}

			{connectionMode === 'extension' && !extConnected && (
				<div className="flex items-center justify-between gap-3 border-b border-blue-500/25 bg-blue-500/10 px-4 py-2 text-xs text-blue-800 dark:text-sky-200">
					<span>
						Existing logged-in Chrome tabs (like <strong>localhost:3000</strong>) inspect karne ke liye{' '}
						<strong>chrome-companion</strong> extension ko ek baar Chrome mein Load Unpacked karein — bina dobara login ya Chrome restart ke.
					</span>
					<button
						type="button"
						onClick={() => setExtHelpOpen(true)}
						className="shrink-0 cursor-pointer rounded-md bg-blue-600 px-2.5 py-1 font-medium text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400"
					>
						Setup Steps
					</button>
				</div>
			)}

			{/* Main Split Workspace */}
			<div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
				{/* Left: Embedded Target Webview (always mounted so bridge stays alive) */}
				<div
					className="relative flex h-full shrink-0 flex-col overflow-hidden bg-slate-100 dark:bg-[#090d16]"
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
						<div className="flex items-center justify-between gap-2 border-b border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-700 dark:text-red-300">
							<span className="truncate">
								Failed to load <strong>{activeUrl}</strong>: {loadError}
							</span>
							<div className="flex shrink-0 gap-1.5">
								<button
									type="button"
									onClick={() => webviewRef.current?.reload()}
									className="cursor-pointer rounded-md border border-red-500/30 bg-white px-2 py-0.5 text-xs hover:bg-red-50 dark:bg-slate-900 dark:hover:bg-slate-800"
								>
									Retry
								</button>
								<button
									type="button"
									onClick={() => navigateTo(DEMO_URL)}
									className="cursor-pointer rounded-md bg-blue-600 px-2 py-0.5 text-xs text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950"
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
						className="relative z-10 w-1 shrink-0 cursor-col-resize bg-slate-200 transition-colors hover:bg-blue-500 dark:bg-slate-800 dark:hover:bg-sky-400"
					/>
				)}

				{/* Right: IDB Studio Inspector */}
				<div
					className="relative min-w-0 flex-1 overflow-hidden bg-slate-50 dark:bg-[#090d16]"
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
							Load the companion extension once in your existing Chrome browser. It bridges your logged-in tabs (like localhost:3000) to IDB Studio.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2 text-xs text-slate-600 dark:text-slate-300">
						<ol className="list-decimal space-y-2.5 pl-4">
							<li>
								Open <code className="rounded bg-slate-100 px-1.5 py-0.5 font-mono dark:bg-slate-800 dark:text-sky-300">chrome://extensions</code> in your Chrome browser and enable <strong>Developer mode</strong> (top right).
							</li>
							<li>
								Click <strong>Load unpacked</strong> and select this folder:
								<div className="mt-1.5 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-800 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200">
									<span className="min-w-0 flex-1 truncate">{companionPath}</span>
									<button
										type="button"
										onClick={() => void handleCopy('extPath', companionPath)}
										className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-sans hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
									>
										{copiedText === 'extPath' ? (
											<Check className="size-3 text-emerald-500" />
										) : (
											<Copy className="size-3" />
										)}
										<span>{copiedText === 'extPath' ? 'Copied' : 'Copy'}</span>
									</button>
									<button
										type="button"
										onClick={() => void window.desktopApi?.openCompanionFolder()}
										className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-blue-500/30 bg-blue-500/10 px-2 py-1 text-xs font-sans font-medium text-blue-700 hover:bg-blue-500/20 dark:text-sky-300"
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
							CDP lets IDB Studio inspect any Chrome/Edge tab started with remote debugging enabled.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2 text-xs text-slate-600 dark:text-slate-300">
						<p>
							Launch Chrome with remote debugging on port <strong>{cdpPort || '9222'}</strong> (note: recent Chrome requires a separate <code>--user-data-dir</code> if another Chrome window is already open):
						</p>
						<div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-800 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-200">
							<Terminal className="size-3.5 shrink-0 text-slate-400" />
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
								className="flex shrink-0 cursor-pointer items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-xs font-sans hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700"
							>
								{copiedText === 'cdpCmd' ? (
									<Check className="size-3 text-emerald-500" />
								) : (
									<Copy className="size-3" />
								)}
								<span>{copiedText === 'cdpCmd' ? 'Copied' : 'Copy'}</span>
							</button>
						</div>
						<p className="text-slate-500 dark:text-slate-400">
							Tip: If you don&apos;t want to restart Chrome or use flags, switch to <strong>Chrome Ext</strong> mode instead.
						</p>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
