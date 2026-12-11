import { Table } from '@tanstack/react-table';
import { Columns3 } from 'lucide-react';
import {
	DropdownMenu,
	DropdownMenuCheckboxItem,
	DropdownMenuContent,
	DropdownMenuLabel,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Tooltip } from '@/components/ui/Tooltip';
import { state } from '@/state/state';
import { buttonVariants } from '@/components/ui/Button';

interface ColumnToggleProps<TData> {
	table: Table<TData>;
	isCompact?: boolean;
}

export function ColumnToggle<TData>({
	table,
	isCompact = false,
}: Readonly<ColumnToggleProps<TData>>) {
	// Subscribe directly to columns and columnVisibility signals
	const visibility = state.dataTable.columnVisibility.value;
	const columns = state.dataTable.columns.value;
	const activeColumns = columns.filter((col) => Boolean(col && col.trim() && col !== 'select'));

	return (
		<DropdownMenu>
			<Tooltip content="Show or hide columns" side="bottom">
				<DropdownMenuTrigger asChild>
					<button
						type="button"
						className={buttonVariants({ variant: 'ghost', size: isCompact ? 'icon-sm' : 'sm' })}
					>
						<Columns3 />
						{!isCompact && <span>Columns</span>}
					</button>
				</DropdownMenuTrigger>
			</Tooltip>
			<DropdownMenuContent className="w-[180px]">
				<DropdownMenuLabel>Visible columns</DropdownMenuLabel>
				<DropdownMenuSeparator />
				{activeColumns.map((colName) => {
					const isVisible = visibility[colName] !== false;
					const displayName = colName === '__primaryKey__' ? 'Primary Key' : colName;
					return (
						<DropdownMenuCheckboxItem
							key={colName}
							className="font-mono"
							checked={isVisible}
							onCheckedChange={(val: boolean) => {
								const nextVisibility = {
									...state.dataTable.columnVisibility.value,
									[colName]: !!val,
								};
								state.dataTable.columnVisibility.value = nextVisibility;
								table.setColumnVisibility(nextVisibility);
							}}
						>
							{displayName}
						</DropdownMenuCheckboxItem>
					);
				})}
				{activeColumns.length === 0 && (
					<div className="text-faint px-2 py-1.5 text-xs select-none">No columns</div>
				)}
			</DropdownMenuContent>
		</DropdownMenu>
	);
}
