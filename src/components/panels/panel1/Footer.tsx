import { Info } from 'lucide-react';
import { Tooltip } from '@/components/ui/Tooltip';
import { useState } from 'preact/hooks';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/Dialog';

export function Panel1Footer() {
	const [infoOpen, setInfoOpen] = useState(false);
	const version = process.env.APP_VERSION || '3.0.1';

	return (
		<>
			<div className="flex h-11 shrink-0 items-center justify-between border-t border-slate-200/70 bg-slate-50/90 px-4 select-none dark:border-slate-800/80 dark:bg-[#0b101b]">
				<Tooltip content="About IDB Studio">
					<button
						type="button"
						onClick={() => setInfoOpen(true)}
						className="flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs text-slate-500 transition-colors hover:bg-slate-200/60 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-200"
					>
						<Info className="size-3.5" strokeWidth={1.75} />
						<span className="text-[11px] font-medium">About</span>
					</button>
				</Tooltip>

				<span className="rounded-md bg-slate-200/70 px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600 dark:bg-slate-800/80 dark:text-slate-400">
					v{version}
				</span>
			</div>

			<Dialog open={infoOpen} onOpenChange={setInfoOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>About IDB Studio</DialogTitle>
						<DialogDescription>
							Modern desktop GUI for inspecting and managing IndexedDB, LocalStorage, and SessionStorage.
						</DialogDescription>
					</DialogHeader>
					<div className="space-y-3 py-2 text-sm text-slate-600 dark:text-slate-300">
						<p>Version: v{version}</p>
						<div className="flex gap-4 pt-2">
							<a
								href="https://chromewebstore.google.com/detail/idb-crud-database-manager/olbigpjodejcmmdkafnhaphdblimjogg"
								target="_blank"
								rel="noopener noreferrer"
								onClick={(e) => {
									if (window.desktopApi?.openExternal) {
										e.preventDefault();
										void window.desktopApi.openExternal(
											'https://chromewebstore.google.com/detail/idb-crud-database-manager/olbigpjodejcmmdkafnhaphdblimjogg'
										);
									}
								}}
								className="text-blue-600 hover:underline dark:text-sky-400"
							>
								Chrome Web Store
							</a>
							<a
								href="https://github.com/arya-nahak/idb-studio"
								target="_blank"
								rel="noopener noreferrer"
								onClick={(e) => {
									if (window.desktopApi?.openExternal) {
										e.preventDefault();
										void window.desktopApi.openExternal('https://github.com/arya-nahak/idb-studio');
									}
								}}
								className="text-blue-600 hover:underline dark:text-sky-400"
							>
								GitHub Repository
							</a>
						</div>
					</div>
				</DialogContent>
			</Dialog>
		</>
	);
}
