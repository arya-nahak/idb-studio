import { Table } from '@tanstack/react-table';
import { ChevronDown, X, Check as CheckIcon } from 'lucide-react';
import { useEffect, useState } from 'preact/hooks';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';

interface TableFilterBarProps<TData> {
	table: Table<TData>;
	columns: string[];
	onClose: () => void;
}

function getColumnTitle(col: string) {
	if (col === '__primaryKey__') return 'Primary Key';
	return col;
}

export function TableFilterBar<TData>({
	table,
	columns,
	onClose,
}: Readonly<TableFilterBarProps<TData>>) {
	const [filterColumn, setFilterColumn] = useState('');
	const [filterVal, setFilterVal] = useState('');

	// Sync initial state if an active filter already exists
	useEffect(() => {
		const activeFilters = table.getState().columnFilters;
		const firstFilter = activeFilters[0];
		if (firstFilter) {
			setFilterColumn(firstFilter.id);
			setFilterVal((firstFilter.value as string) ?? '');
		}
	}, [table]);

	const handleApply = () => {
		if (filterColumn) {
			table.getColumn(filterColumn)?.setFilterValue(filterVal);
		}
	};

	const handleClear = () => {
		setFilterColumn('');
		setFilterVal('');
		table.resetColumnFilters();
	};

	const hasColumnError = filterVal.trim().length > 0 && !filterColumn;
	const selectedColumnLabel = filterColumn
		? getColumnTitle(filterColumn)
		: 'Select column...';

	return (
		<div className="flex shrink-0 flex-wrap items-center gap-2 text-xs animate-in fade-in slide-in-from-top-1">
			<span className="shrink-0 font-medium text-slate-600 dark:text-slate-300">Filter column:</span>

			{/* Column selector */}
			<div className="relative flex shrink-0 items-center">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							className={`group flex h-8 w-[150px] cursor-pointer items-center justify-between rounded-lg border bg-white px-2.5 text-xs shadow-2xs transition-colors outline-none dark:bg-[#0f1623] ${
								hasColumnError
									? 'border-red-400 hover:border-red-500'
									: 'border-slate-200 hover:border-slate-300 dark:border-slate-800 dark:hover:border-slate-700'
							}`}
						>
							<span
								className={`truncate text-left ${
									filterColumn ? 'font-medium text-slate-800 dark:text-slate-100' : 'text-slate-400 dark:text-slate-500'
								}`}
							>
								{selectedColumnLabel}
							</span>
							<ChevronDown className="size-3.5 shrink-0 text-slate-400 transition-transform duration-200 group-data-[state=open]:rotate-180" />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-[180px] max-h-60 overflow-y-auto p-1" align="start">
						{columns.length === 0 ? (
							<div className="px-2 py-1.5 text-xs text-slate-400 select-none">
								No columns available
							</div>
						) : (
							columns.map((col) => {
								const isSelected = filterColumn === col;
								const displayName = getColumnTitle(col);
								return (
									<DropdownMenuItem
										key={col}
										onClick={() => setFilterColumn(isSelected ? '' : col)}
										className={`flex cursor-pointer items-center justify-between gap-2 px-2.5 py-1.5 text-xs rounded-md transition-colors ${
											isSelected
												? 'bg-blue-500/10 font-medium text-blue-600 dark:bg-sky-500/15 dark:text-sky-300'
												: 'text-slate-700 dark:text-slate-300'
										}`}
									>
										<span className="truncate">{displayName}</span>
										{isSelected && (
											<CheckIcon className="size-3.5 text-blue-600 dark:text-sky-400 shrink-0" />
										)}
									</DropdownMenuItem>
								);
							})
						)}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{/* Filter value input */}
			<input
				type="text"
				placeholder="Filter value..."
				value={filterVal}
				title={hasColumnError ? 'Please select a column first' : undefined}
				onChange={(e) => setFilterVal((e.target as HTMLInputElement).value)}
				onKeyDown={(e) => {
					if (e.key === 'Enter') {
						handleApply();
					}
				}}
				className={`h-8 min-w-[120px] flex-1 rounded-lg border bg-white px-3 text-xs text-slate-800 shadow-2xs outline-none transition-all placeholder:text-slate-400 dark:bg-[#0f1623] dark:text-slate-200 dark:placeholder:text-slate-500 ${
					hasColumnError
						? 'border-red-500 focus:border-red-500 focus:ring-1 focus:ring-red-500/20'
						: 'border-slate-200 hover:border-slate-300 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-800 dark:focus:border-sky-500 dark:focus:ring-sky-500/20'
				}`}
			/>

			{/* Apply button */}
			<button
				type="button"
				onClick={handleApply}
				disabled={hasColumnError || !filterColumn}
				className={`flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg px-3.5 text-xs font-medium shadow-2xs transition-colors ${
					hasColumnError || !filterColumn
						? 'bg-blue-600/50 text-white/80 cursor-not-allowed dark:bg-sky-500/40'
						: 'bg-blue-600 text-white hover:bg-blue-700 dark:bg-sky-500 dark:text-slate-950 dark:hover:bg-sky-400'
				}`}
			>
				Apply
			</button>

			{/* Clear button */}
			<button
				type="button"
				onClick={handleClear}
				className="flex h-8 shrink-0 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200"
			>
				Clear
			</button>

			{/* Close button */}
			<button
				type="button"
				onClick={onClose}
				className="ml-auto flex size-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/60 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
			>
				<X className="size-3.5" />
			</button>
		</div>
	);
}
