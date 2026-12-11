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
			<div className="flex h-9 shrink-0 items-center justify-between border-t px-2 select-none">
				<Tooltip content="About IDB Studio">
					<button
						type="button"
						onClick={() => setInfoOpen(true)}
						className="text-muted-foreground hover:bg-accent hover:text-foreground flex h-6 cursor-pointer items-center gap-1.5 rounded-md px-1.5 text-xs transition-colors"
					>
						<Info className="size-3.5" strokeWidth={1.75} />
						<span>About</span>
					</button>
				</Tooltip>

				<span className="text-faint px-1.5 font-mono text-[11px]">v{version}</span>
			</div>

			<Dialog open={infoOpen} onOpenChange={setInfoOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>About IDB Studio</DialogTitle>
						<DialogDescription>
							Inspect and edit IndexedDB, LocalStorage and SessionStorage of any website.
						</DialogDescription>
					</DialogHeader>
					<div className="text-muted-foreground space-y-3 text-[13px]">
						<p>
							Version <span className="text-foreground font-mono">{version}</span>
						</p>
						<div className="flex gap-4">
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
								className="text-primary underline-offset-2 hover:underline"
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
