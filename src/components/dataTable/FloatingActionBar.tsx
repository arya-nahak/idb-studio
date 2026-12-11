import { useState } from 'preact/hooks';
import { Trash2, Download, Copy, Check, X } from 'lucide-react';
import { deleteSelectedRows, exportSelectedRows, copySelectedRows } from '@/databases/actions';
import { setRowSelectionRef } from '@/components/dataTable/DataTable';
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';

export function FloatingActionBar({ selectedCount }: Readonly<{ selectedCount: number }>) {
	const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
	const [copied, setCopied] = useState(false);

	if (selectedCount === 0) return null;

	const handleCopy = async () => {
		await copySelectedRows();
		setCopied(true);
		setTimeout(() => setCopied(false), 1200);
	};

	return (
		<>
			<div className="bg-selected flex h-9 shrink-0 items-center gap-1 border-t pr-1.5 pl-3 text-xs select-none">
				<span className="text-foreground mr-auto font-medium">{selectedCount} selected</span>

				<Button
					variant="ghost"
					size="xs"
					onClick={() => void handleCopy()}
					className={copied ? 'text-success hover:text-success' : undefined}
				>
					{copied ? <Check /> : <Copy />}
					<span>{copied ? 'Copied' : 'Copy'}</span>
				</Button>

				<Button variant="ghost" size="xs" onClick={() => void exportSelectedRows()}>
					<Download />
					<span>Export</span>
				</Button>

				<Button
					variant="ghost"
					size="xs"
					onClick={() => setIsDeleteDialogOpen(true)}
					className="text-destructive hover:bg-destructive/10 hover:text-destructive"
				>
					<Trash2 />
					<span>Delete</span>
				</Button>

				<Button
					variant="ghost"
					size="icon-xs"
					aria-label="Clear selection"
					onClick={() => setRowSelectionRef.current?.({})}
				>
					<X />
				</Button>
			</div>

			{/* Delete Confirmation Dialog */}
			<Dialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>
							Delete {selectedCount} {selectedCount === 1 ? 'record' : 'records'}?
						</DialogTitle>
						<DialogDescription>
							This can&apos;t be undone. Export them first if you might need them again.
						</DialogDescription>
					</DialogHeader>
					<DialogFooter>
						<Button variant="outline" size="sm" onClick={() => setIsDeleteDialogOpen(false)}>
							Cancel
						</Button>
						<Button
							onClick={() => {
								void deleteSelectedRows().then(() => {
									setIsDeleteDialogOpen(false);
									setRowSelectionRef.current?.({});
								});
							}}
							size="sm"
							variant="destructive"
						>
							Delete
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</>
	);
}
