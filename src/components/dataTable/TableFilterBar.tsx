import { Table } from '@tanstack/react-table';
import { ChevronDown, X, Check as CheckIcon } from 'lucide-react';
import { useEffect, useState } from 'preact/hooks';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Button } from '@/components/ui/Button';
import { inputClassName } from '@/components/ui/Input';
import { cn } from '@/lib/utils';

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
	const selectedColumnLabel = filterColumn ? getColumnTitle(filterColumn) : 'column';

	return (
		<div className="bg-muted flex h-10 shrink-0 items-center gap-1.5 border-b px-2 text-xs">
			<span className="text-muted-foreground shrink-0 pl-1">Where</span>

			<DropdownMenu>
				<DropdownMenuTrigger asChild>
					<button
						type="button"
						aria-invalid={hasColumnError}
						className={cn(
							inputClassName,
							'group flex h-7 w-40 shrink-0 cursor-pointer items-center justify-between gap-2'
						)}
					>
						<span className={cn('truncate font-mono', !filterColumn && 'text-faint font-sans')}>
							{selectedColumnLabel}
						</span>
						<ChevronDown className="text-faint size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
					</button>
				</DropdownMenuTrigger>
				<DropdownMenuContent className="max-h-60 w-48 overflow-y-auto" align="start">
					{columns.length === 0 ? (
						<div className="text-faint px-2 py-1.5 text-xs select-none">No columns</div>
					) : (
						columns.map((col) => {
							const isSelected = filterColumn === col;
							return (
								<DropdownMenuItem
									key={col}
									onClick={() => setFilterColumn(isSelected ? '' : col)}
									className="flex items-center justify-between gap-2"
								>
									<span className="truncate font-mono">{getColumnTitle(col)}</span>
									{isSelected && <CheckIcon className="text-primary size-3.5 shrink-0" />}
								</DropdownMenuItem>
							);
						})
					)}
				</DropdownMenuContent>
			</DropdownMenu>

			<span className="text-muted-foreground shrink-0">contains</span>

			<input
				type="text"
				placeholder="value"
				value={filterVal}
				title={hasColumnError ? 'Pick a column first' : undefined}
				aria-invalid={hasColumnError}
				onChange={(e) => setFilterVal((e.target as HTMLInputElement).value)}
				onKeyDown={(e) => {
					if (e.key === 'Enter') handleApply();
				}}
				className={cn(inputClassName, 'h-7 max-w-72 min-w-24 flex-1 font-mono')}
			/>

			<Button size="sm" onClick={handleApply} disabled={hasColumnError || !filterColumn}>
				Apply
			</Button>
			<Button variant="ghost" size="sm" onClick={handleClear}>
				Clear
			</Button>

			<Button
				variant="ghost"
				size="icon-sm"
				aria-label="Close filter"
				onClick={onClose}
				className="ml-auto"
			>
				<X />
			</Button>
		</div>
	);
}
