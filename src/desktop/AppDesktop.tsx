import { Panels } from '@/components/panels/Panels';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/Dialog';
import { Tooltip } from '@/components/ui/Tooltip';
import { Button } from '@/components/ui/Button';
import { inputClassName } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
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
	AlertTriangle,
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
	}, [
		connectionMode,
		selectedExtTabId,
		selectedCdpWsUrl,
		syncOriginAndRefresh,
		resetInspectorTables,
	]);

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
					existing || targets.find((t) => t.url.includes('localhost')) || targets[0]!;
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

	const modeTabs: Array<{ mode: ConnectionMode; label: string; hint: string; Icon: typeof Globe }> =
		[
			{ mode: 'webview', label: 'Built-in', hint: 'Browse inside IDB Studio', Icon: Globe },
			{
				mode: 'extension',
				label: 'Extension',
				hint: 'Your signed-in Chrome tabs, via the companion extension',
				Icon: Plug,
			},
			{
				mode: 'cdp',
				label: 'CDP',
				hint: 'Chrome or Edge started with --remote-debugging-port',
				Icon: Chrome,
			},
		];

	const viewModes: Array<{ mode: ViewMode; label: string; Icon: typeof Globe }> = [
		{ mode: 'browser', label: 'Browser only', Icon: PanelLeft },
		{ mode: 'split', label: 'Browser and inspector', Icon: Columns2 },
		{ mode: 'inspector', label: 'Inspector only', Icon: PanelRight },
	];

	const extTabSummary = `${extTabs.length} ${extTabs.length === 1 ? 'tab' : 'tabs'}`;
	const codeChip = 'rounded-sm bg-muted px-1 py-px font-mono text-[12px] text-foreground';

	return (
		<div
			id="idb-studio-app"
			className="bg-background text-foreground flex h-screen w-screen flex-col overflow-hidden"
		>
			<header className="bg-sidebar flex h-10 shrink-0 items-stretch gap-3 border-b pr-2 pl-3 select-none">
				{/* Brand */}
				<div className="flex shrink-0 items-center gap-2">
					{/* Same artwork as build/icon.svg; fixed colors so it matches the app icon in both themes */}
					<svg viewBox="0 0 20 20" className="size-[18px]" aria-hidden="true">
						<rect width="20" height="20" rx="4.5" fill="#191b1c" />
						<rect
							x="0.25"
							y="0.25"
							width="19.5"
							height="19.5"
							rx="4.3"
							fill="none"
							stroke="#323335"
							strokeWidth="0.5"
						/>
						<g
							fill="none"
							stroke="#41c7ae"
							strokeWidth="1.8"
							strokeLinecap="round"
							strokeLinejoin="round"
						>
							<ellipse cx="10" cy="6.4" rx="4.4" ry="1.7" />
							<path d="M5.6 6.4v7.2c0 .95 1.97 1.7 4.4 1.7s4.4-.75 4.4-1.7V6.4" />
							<path d="M5.6 10c0 .95 1.97 1.7 4.4 1.7s4.4-.75 4.4-1.7" />
						</g>
					</svg>
					<span className="text-[13px] font-semibold">IDB Studio</span>
				</div>

				{/* Connection mode */}
				<nav role="tablist" aria-label="Connection" className="flex shrink-0 items-stretch">
					{modeTabs.map(({ mode, label, hint, Icon }) => {
						const isActive = connectionMode === mode;
						return (
							<Tooltip key={mode} content={hint}>
								<button
									type="button"
									role="tab"
									aria-selected={isActive}
									onClick={() => switchMode(mode)}
									className={`relative flex h-10 cursor-pointer items-center gap-1.5 px-2.5 text-xs transition-colors after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-t-sm ${
										isActive
											? 'text-foreground after:bg-primary font-medium'
											: 'text-muted-foreground hover:text-foreground'
									}`}
								>
									<Icon className="size-3.5" />
									<span>{label}</span>
									{mode === 'extension' && (
										<span
											aria-label={extConnected ? 'connected' : 'not connected'}
											className={`size-1.5 rounded-full ${extConnected ? 'bg-success' : 'bg-faint'}`}
										/>
									)}
								</button>
							</Tooltip>
						);
					})}
				</nav>

				<div className="bg-border my-2.5 w-px shrink-0" />

				{/* Mode-specific controls */}
				{connectionMode === 'webview' && (
					<div className="flex min-w-0 flex-1 items-center gap-0.5">
						<Tooltip content="Back">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Back"
								disabled={!canGoBack}
								onClick={() => webviewRef.current?.goBack()}
							>
								<ArrowLeft />
							</Button>
						</Tooltip>
						<Tooltip content="Forward">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Forward"
								disabled={!canGoForward}
								onClick={() => webviewRef.current?.goForward()}
							>
								<ArrowRight />
							</Button>
						</Tooltip>
						<Tooltip content="Reload page">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Reload page"
								onClick={() => webviewRef.current?.reload()}
							>
								<RotateCw className={isLoadingPage ? 'animate-spin' : undefined} />
							</Button>
						</Tooltip>
						<Tooltip content="Demo playground">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Demo playground"
								onClick={() => navigateTo(DEMO_URL)}
							>
								<Home />
							</Button>
						</Tooltip>
						<form onSubmit={handleSubmitUrl} className="ml-1 flex min-w-0 flex-1">
							<input
								type="text"
								value={urlInput}
								// Preact's JSX types use the DOM name `spellcheck`
								// eslint-disable-next-line react/no-unknown-property
								spellcheck={false}
								aria-label="Address"
								onInput={(e) => setUrlInput((e.target as HTMLInputElement).value)}
								onFocus={(e) => (e.target as HTMLInputElement).select()}
								placeholder="localhost:3000"
								className={cn(inputClassName, 'bg-background h-7 font-mono')}
							/>
						</form>
					</div>
				)}

				{connectionMode === 'extension' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<span className="text-muted-foreground shrink-0 text-xs">
							{extConnected ? extTabSummary : 'Not connected'}
						</span>
						<select
							value={selectedExtTabId ?? ''}
							aria-label="Chrome tab"
							onChange={(e) => {
								const val = (e.target as HTMLSelectElement).value;
								setSelectedExtTabId(val ? Number(val) : null);
							}}
							disabled={extTabs.length === 0}
							className={cn(inputClassName, 'bg-background h-7 flex-1 cursor-pointer')}
						>
							{extTabs.length === 0 ? (
								<option value="">No tabs yet</option>
							) : (
								extTabs.map((t) => (
									<option key={t.tabId} value={t.tabId}>
										{t.title} — {t.url}
									</option>
								))
							)}
						</select>
						<Button variant="ghost" size="sm" onClick={() => setExtHelpOpen(true)}>
							<HelpCircle />
							<span>Setup</span>
						</Button>
					</div>
				)}

				{connectionMode === 'cdp' && (
					<div className="flex min-w-0 flex-1 items-center gap-2">
						<label className="text-muted-foreground flex shrink-0 items-center gap-1.5 text-xs">
							Port
							<input
								type="text"
								inputMode="numeric"
								value={cdpPort}
								onInput={(e) => setCdpPort((e.target as HTMLInputElement).value)}
								className={cn(inputClassName, 'bg-background h-7 w-16 font-mono')}
							/>
						</label>
						<Button
							variant="outline"
							size="sm"
							disabled={cdpLoading}
							onClick={() => void handleConnectCdp()}
						>
							{cdpLoading ? 'Connecting…' : 'Connect'}
						</Button>
						<select
							value={selectedCdpWsUrl}
							aria-label="Chrome tab"
							onChange={(e) => setSelectedCdpWsUrl((e.target as HTMLSelectElement).value)}
							disabled={cdpTargets.length === 0}
							className={cn(inputClassName, 'bg-background h-7 flex-1 cursor-pointer')}
						>
							{cdpTargets.length === 0 ? (
								<option value="">No tabs</option>
							) : (
								cdpTargets.map((t) => (
									<option key={t.id} value={t.webSocketDebuggerUrl}>
										{t.title} — {t.url}
									</option>
								))
							)}
						</select>
						<Button variant="ghost" size="sm" onClick={() => setCdpHelpOpen(true)}>
							<HelpCircle />
							<span>Help</span>
						</Button>
					</div>
				)}

				{/* Right side */}
				<div className="flex shrink-0 items-center gap-1">
					{origin && connectionMode !== 'webview' && (
						<span
							title={`Inspecting ${origin}`}
							className="text-muted-foreground mr-1 hidden max-w-48 items-center gap-1.5 font-mono text-[11px] xl:flex"
						>
							<span className="bg-success size-1.5 shrink-0 rounded-full" />
							<span className="truncate">{origin}</span>
						</span>
					)}

					{connectionMode === 'webview' && (
						<div className="bg-background flex items-center rounded-md border p-px">
							{viewModes.map(({ mode, label, Icon }) => (
								<Tooltip key={mode} content={label}>
									<Button
										variant="ghost"
										size="icon-xs"
										aria-label={label}
										aria-pressed={viewMode === mode}
										onClick={() => setViewMode(mode)}
										className="rounded-[3px]"
									>
										<Icon />
									</Button>
								</Tooltip>
							))}
						</div>
					)}

					<Tooltip content="Re-read storage from the page">
						<Button
							variant="ghost"
							size="sm"
							onClick={() => {
								if (connectionMode === 'extension') {
									void window.desktopApi?.extRefreshTabs();
								}
								void syncOriginAndRefresh();
							}}
						>
							<RefreshCw />
							<span className="hidden md:inline">Sync</span>
						</Button>
					</Tooltip>

					{connectionMode === 'webview' && (
						<Tooltip content="Page DevTools">
							<Button
								variant="ghost"
								size="icon-sm"
								aria-label="Page DevTools"
								onClick={() => webviewRef.current?.openDevTools()}
							>
								<Bug />
							</Button>
						</Tooltip>
					)}

					<Tooltip content={theme === 'dark' ? 'Light theme' : 'Dark theme'}>
						<Button
							variant="ghost"
							size="icon-sm"
							aria-label="Toggle theme"
							onClick={toggleDesktopTheme}
						>
							{theme === 'dark' ? <Sun /> : <Moon />}
						</Button>
					</Tooltip>
				</div>
			</header>

			{connectionMode === 'cdp' && cdpError && (
				<div className="bg-warning/10 flex items-center gap-3 border-b px-3 py-1.5 text-xs">
					<AlertTriangle className="text-warning size-3.5 shrink-0" />
					<span className="min-w-0 flex-1">{cdpError}</span>
					<Button variant="outline" size="xs" onClick={() => setCdpHelpOpen(true)}>
						Launch command
					</Button>
					<Button variant="ghost" size="xs" onClick={() => switchMode('extension')}>
						Use extension instead
					</Button>
				</div>
			)}

			{connectionMode === 'extension' && !extConnected && (
				<div className="bg-muted text-muted-foreground flex items-center gap-3 border-b px-3 py-1.5 text-xs">
					<Plug className="size-3.5 shrink-0" />
					<span className="min-w-0 flex-1">
						Load the companion extension in Chrome once to inspect your signed-in tabs. No restart
						or second login needed.
					</span>
					<Button variant="outline" size="xs" onClick={() => setExtHelpOpen(true)}>
						Set up
					</Button>
				</div>
			)}

			{/* Workspace */}
			<div ref={containerRef} className="relative flex min-h-0 flex-1 overflow-hidden">
				{/* Embedded page (always mounted so the bridge stays alive) */}
				<div
					className="bg-background relative flex h-full shrink-0 flex-col overflow-hidden"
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
						<div className="bg-destructive/10 flex items-center gap-2 border-b px-3 py-1.5 text-xs">
							<AlertTriangle className="text-destructive size-3.5 shrink-0" />
							<span className="min-w-0 flex-1 truncate">
								Couldn&apos;t load <span className="font-mono">{activeUrl}</span>: {loadError}
							</span>
							<Button variant="outline" size="xs" onClick={() => webviewRef.current?.reload()}>
								Retry
							</Button>
							<Button variant="ghost" size="xs" onClick={() => navigateTo(DEMO_URL)}>
								Open demo
							</Button>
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

				{showWebviewPane && showInspectorPane && (
					<div
						role="separator"
						aria-orientation="vertical"
						onMouseDown={() => setIsDraggingSplit(true)}
						className={`hover:bg-primary relative z-10 w-px shrink-0 cursor-col-resize transition-colors after:absolute after:inset-y-0 after:-right-1 after:-left-1 ${
							isDraggingSplit ? 'bg-primary' : 'bg-border'
						}`}
					/>
				)}

				{/* Inspector */}
				<div
					className="bg-background relative min-w-0 flex-1 overflow-hidden"
					style={{
						display: showInspectorPane ? 'block' : 'none',
					}}
				>
					{isDraggingSplit && <div className="absolute inset-0 z-20 cursor-col-resize" />}
					<Panels />
				</div>
			</div>

			{/* Companion extension setup */}
			<Dialog open={extHelpOpen} onOpenChange={setExtHelpOpen}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>Set up the Chrome extension</DialogTitle>
						<DialogDescription>
							The companion extension lets IDB Studio read storage from the tabs you already have
							open in Chrome, signed in as you.
						</DialogDescription>
					</DialogHeader>
					<ol className="text-muted-foreground marker:text-faint list-decimal space-y-3 pl-4 text-[13px]">
						<li>
							Open <span className={codeChip}>chrome://extensions</span> and turn on{' '}
							<span className="text-foreground">Developer mode</span>.
						</li>
						<li>
							Click <span className="text-foreground">Load unpacked</span> and choose this folder:
							<div className="bg-background text-foreground mt-1.5 flex items-center gap-1 rounded-md border py-1 pr-1 pl-2.5 font-mono text-[11px]">
								<span className="min-w-0 flex-1 truncate" title={companionPath}>
									{companionPath}
								</span>
								<Button
									variant="ghost"
									size="xs"
									onClick={() => void handleCopy('extPath', companionPath)}
									className={
										copiedText === 'extPath' ? 'text-success hover:text-success' : undefined
									}
								>
									{copiedText === 'extPath' ? <Check /> : <Copy />}
									<span className="font-sans">{copiedText === 'extPath' ? 'Copied' : 'Copy'}</span>
								</Button>
								<Button
									variant="outline"
									size="xs"
									onClick={() => void window.desktopApi?.openCompanionFolder()}
								>
									<FolderOpen />
									<span className="font-sans">Open folder</span>
								</Button>
							</div>
						</li>
						<li>
							Your open tabs show up in the tab picker under{' '}
							<span className="text-foreground">Extension</span>.
						</li>
					</ol>
				</DialogContent>
			</Dialog>

			{/* CDP setup */}
			<Dialog open={cdpHelpOpen} onOpenChange={setCdpHelpOpen}>
				<DialogContent className="max-w-lg">
					<DialogHeader>
						<DialogTitle>Connect over DevTools Protocol</DialogTitle>
						<DialogDescription>
							Works with any Chrome or Edge window started with remote debugging turned on.
						</DialogDescription>
					</DialogHeader>
					<div className="text-muted-foreground space-y-3 text-[13px]">
						<p>
							Start Chrome with debugging on port{' '}
							<span className={codeChip}>{cdpPort || '9222'}</span>. Recent versions also need a
							separate <span className={codeChip}>--user-data-dir</span> if Chrome is already
							running.
						</p>
						<div className="bg-background text-foreground flex items-start gap-2 rounded-md border py-1.5 pr-1 pl-2.5 font-mono text-[11px]">
							<Terminal className="text-faint mt-0.5 size-3.5 shrink-0" />
							<span className="min-w-0 flex-1 break-all">
								chrome.exe --remote-debugging-port={cdpPort || '9222'}{' '}
								--user-data-dir=&quot;%TEMP%\chrome-debug&quot;
							</span>
							<Button
								variant="ghost"
								size="xs"
								onClick={() =>
									void handleCopy(
										'cdpCmd',
										`chrome.exe --remote-debugging-port=${cdpPort || '9222'} --user-data-dir="%TEMP%\\chrome-debug"`
									)
								}
								className={copiedText === 'cdpCmd' ? 'text-success hover:text-success' : undefined}
							>
								{copiedText === 'cdpCmd' ? <Check /> : <Copy />}
								<span className="font-sans">{copiedText === 'cdpCmd' ? 'Copied' : 'Copy'}</span>
							</Button>
						</div>
						<p className="text-xs">
							Don&apos;t want to restart Chrome? Use the{' '}
							<span className="text-foreground">Extension</span> mode instead.
						</p>
					</div>
				</DialogContent>
			</Dialog>
		</div>
	);
}
