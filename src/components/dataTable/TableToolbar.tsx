import { state } from '@/state/state';
import { ListFilter, Plus, RotateCw, Download, Upload, Search } from 'lucide-react';
import { ColumnToggle } from '@/components/dataTable/ColumnToggle';
import { Table as TanstackTable } from '@tanstack/react-table';
import { useEffect, useRef, useState } from 'preact/hooks';
import { exportRecords, importRecords, loadTable, createRecord } from '@/databases/actions';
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
import { Tooltip } from '@/components/ui/Tooltip';
import { inputClassName } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

interface TableToolbarProps<TData> {
	table: TanstackTable<TData>;
	isFilterOpen?: boolean;
	onToggleFilter?: () => void;
}

export function TableToolbar<TData>({
	table,
	isFilterOpen = false,
	onToggleFilter,
}: Readonly<TableToolbarProps<TData>>) {
	const selectedTable = state.database.table.value;
	const columns = state.dataTable.columns.value;

	const toolbarRef = useRef<HTMLDivElement>(null);
	const fileInputRef = useRef<HTMLInputElement>(null);

	const [isCompact, setIsCompact] = useState(false);

	// Create dialog state
	const [isCreateOpen, setIsCreateOpen] = useState(false);
	const [newRecordJson, setNewRecordJson] = useState('{\n  \n}');
	const [createError, setCreateError] = useState('');

	// Responsive observer for container width
	useEffect(() => {
		if (!toolbarRef.current) return;
		const observer = new ResizeObserver((entries) => {
			for (const entry of entries) {
				setIsCompact(entry.contentRect.width < 680);
			}
		});
		observer.observe(toolbarRef.current);
		return () => observer.disconnect();
	}, []);

	// Reset create template when opening dialog
	useEffect(() => {
		if (isCreateOpen) {
			const template: Record<string, unknown> = {};
			columns.forEach((col) => {
				if (col !== '__primaryKey__') {
					template[col] = '';
				}
			});
			setNewRecordJson(JSON.stringify(template, null, 2));
			setCreateError('');
		}
	}, [isCreateOpen, columns]);

	const handleAddRecord = async () => {
		try {
			const parsed: unknown = JSON.parse(newRecordJson);
			if (typeof parsed !== 'object' || parsed === null) {
				throw new TypeError('Record must be a JSON object');
			}
			await createRecord(parsed);
			setIsCreateOpen(false);
		} catch (error: unknown) {
			setCreateError(error instanceof Error ? error.message : 'Invalid JSON format');
		}
	};

	const handleFileSelect = async (event: Event) => {
		const target = event.target as HTMLInputElement;
		const file = target.files?.[0];
		if (file) {
			await importRecords(file);
			await loadTable();
		}
		target.value = '';
	};

	const hasActiveFilter = state.dataTable.query.filter.value.length > 0;
	const actionSize = isCompact ? 'icon-sm' : 'sm';

	return (
		<div ref={toolbarRef} className="bg-card border-b select-none">
			<div className="flex h-10 min-w-0 shrink-0 items-center gap-1 px-2">
				<div className="relative max-w-60 min-w-28 flex-1">
					<Search className="text-faint pointer-events-none absolute top-1/2 left-2 size-3.5 -translate-y-1/2" />
					<input
						type="text"
						value={state.dataTable.searchTerm.value}
						onChange={(e) => {
							state.dataTable.searchTerm.value = (e.target as HTMLInputElement).value;
						}}
						placeholder="Search this page"
						className={cn(inputClassName, 'bg-background h-7 pl-7')}
					/>
				</div>

				<div className="bg-border mx-1 h-4 w-px" />

				<div className="flex shrink-0 items-center gap-0.5">
					<Tooltip content="Filter by column" side="bottom">
						<Button
							variant="ghost"
							size={actionSize}
							aria-pressed={hasActiveFilter || isFilterOpen}
							onClick={() => onToggleFilter?.()}
							className={hasActiveFilter ? 'text-primary aria-pressed:text-primary' : undefined}
						>
							<ListFilter />
							{!isCompact && <span>Filter</span>}
						</Button>
					</Tooltip>

					<Tooltip content="New record" side="bottom">
						<Button variant="ghost" size={actionSize} onClick={() => setIsCreateOpen(true)}>
							<Plus />
							{!isCompact && <span>Add</span>}
						</Button>
					</Tooltip>

					<Tooltip content="Reload records" side="bottom">
						<Button
							variant="ghost"
							size={actionSize}
							onClick={() => {
								setRowSelectionRef.current?.({});
								void loadTable();
							}}
						>
							<RotateCw />
							{!isCompact && <span>Reload</span>}
						</Button>
					</Tooltip>
				</div>

				<div className="ml-auto flex shrink-0 items-center gap-0.5">
					<Tooltip content="Import from JSON file" side="bottom">
						<Button variant="ghost" size={actionSize} onClick={() => fileInputRef.current?.click()}>
							<Upload />
							{!isCompact && <span>Import</span>}
						</Button>
					</Tooltip>
					<input
						ref={fileInputRef}
						type="file"
						accept=".json"
						className="hidden"
						onChange={(event) => void handleFileSelect(event)}
					/>

					<Tooltip content="Export to JSON file" side="bottom">
						<Button variant="ghost" size={actionSize} onClick={() => void exportRecords()}>
							<Download />
							{!isCompact && <span>Export</span>}
						</Button>
					</Tooltip>

					<ColumnToggle table={table} isCompact={isCompact} />
				</div>
			</div>

			<Dialog open={isCreateOpen} onOpenChange={setIsCreateOpen}>
				<DialogContent className="max-w-md">
					<DialogHeader>
						<DialogTitle>New record</DialogTitle>
						<DialogDescription>
							Adds a record to <span className="text-foreground font-mono">{selectedTable}</span>.
							Must be a JSON object.
						</DialogDescription>
					</DialogHeader>

					<div>
						<textarea
							rows={10}
							// Preact's JSX types use the DOM name `spellcheck`
							// eslint-disable-next-line react/no-unknown-property
							spellcheck={false}
							value={newRecordJson}
							onChange={(e) => setNewRecordJson((e.target as HTMLTextAreaElement).value)}
							aria-invalid={Boolean(createError)}
							className={cn(inputClassName, 'bg-background p-2.5 font-mono leading-relaxed')}
							placeholder='{ "key": "value" }'
						/>
						{createError && <p className="text-destructive mt-1.5 text-xs">{createError}</p>}
					</div>

					<DialogFooter>
						<Button variant="outline" size="sm" onClick={() => setIsCreateOpen(false)}>
							Cancel
						</Button>
						<Button size="sm" onClick={() => void handleAddRecord()}>
							Add record
						</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
		</div>
	);
}
