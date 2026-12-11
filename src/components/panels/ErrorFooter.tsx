import { state } from '@/state/state';
import { useState } from 'preact/compat';
import { X, AlertCircle, ChevronDown, ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/Button';

interface Error {
	message: string;
	details?: string;
}

export function ErrorFooter() {
	const errors = state.errors.value;
	const [isCollapsed, setIsCollapsed] = useState(true);

	if (!errors || errors.length === 0) return null;

	return (
		<div className="border-destructive/35 bg-popover shadow-popover absolute right-3 bottom-3 left-3 z-50 flex max-h-96 flex-col overflow-hidden rounded-lg border">
			<div className="flex h-9 shrink-0 items-center justify-between gap-2 pr-1.5 pl-3">
				<div className="flex min-w-0 items-center gap-2 text-[13px]">
					<AlertCircle className="text-destructive size-3.5 shrink-0" />
					<span className="text-destructive font-medium">
						{errors.length} {errors.length === 1 ? 'error' : 'errors'}
					</span>
					{isCollapsed && (
						<span className="text-muted-foreground truncate">{errors.at(-1)?.message}</span>
					)}
				</div>
				<div className="flex shrink-0 items-center">
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={isCollapsed ? 'Show errors' : 'Hide errors'}
						onClick={() => setIsCollapsed(!isCollapsed)}
					>
						{isCollapsed ? <ChevronUp /> : <ChevronDown />}
					</Button>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label="Dismiss errors"
						onClick={() => (state.errors.value = [])}
					>
						<X />
					</Button>
				</div>
			</div>
			{!isCollapsed && (
				<ol className="min-h-0 flex-1 divide-y overflow-y-auto border-t">
					{errors.map((error: Error, index: number) => (
						<li key={index} className="flex gap-3 px-3 py-2 text-xs">
							<span className="text-faint w-4 shrink-0 text-right font-mono tabular-nums">
								{index + 1}
							</span>
							<div className="min-w-0 space-y-0.5">
								<div className="text-foreground font-medium">{error.message}</div>
								{error.details && (
									<div className="text-muted-foreground font-mono break-words">{error.details}</div>
								)}
							</div>
						</li>
					))}
				</ol>
			)}
		</div>
	);
}
