import { Table } from '@tanstack/react-table';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from '@/components/ui/Select';
import { Tooltip } from '@/components/ui/Tooltip';
import { Button } from '@/components/ui/Button';

interface PaginationProps<TData> {
	table: Table<TData>;
}

export function Pagination<TData>({ table }: Readonly<PaginationProps<TData>>) {
	const rowCount = Math.max(0, table.getRowCount());
	const pageCount = Math.max(1, table.getPageCount());
	const { pageIndex, pageSize } = table.getState().pagination;
	const firstRow = rowCount === 0 ? 0 : pageIndex * pageSize + 1;
	const lastRow = Math.min(rowCount, (pageIndex + 1) * pageSize);

	const navButtons = [
		{
			label: 'First page',
			Icon: ChevronsLeft,
			onClick: () => table.setPageIndex(0),
			disabled: !table.getCanPreviousPage(),
		},
		{
			label: 'Previous page',
			Icon: ChevronLeft,
			onClick: () => table.previousPage(),
			disabled: !table.getCanPreviousPage(),
		},
		{
			label: 'Next page',
			Icon: ChevronRight,
			onClick: () => table.nextPage(),
			disabled: !table.getCanNextPage(),
		},
		{
			label: 'Last page',
			Icon: ChevronsRight,
			onClick: () => table.setPageIndex(table.getPageCount() - 1),
			disabled: !table.getCanNextPage(),
		},
	];

	return (
		<div className="bg-card text-muted-foreground flex h-9 shrink-0 items-center justify-between gap-3 border-t pr-1.5 pl-3 text-xs select-none">
			<span className="font-mono whitespace-nowrap tabular-nums">
				{firstRow}–{lastRow} <span className="text-faint">of</span> {rowCount}
			</span>

			<div className="flex items-center gap-3">
				<div className="flex items-center gap-1.5 whitespace-nowrap">
					<span>Rows</span>
					<Select
						value={`${pageSize}`}
						onValueChange={(value: string) => {
							table.setPageSize(Number(value));
						}}
					>
						<SelectTrigger size="xs" aria-label="Rows per page" className="w-[52px] font-mono">
							<SelectValue placeholder={pageSize} />
						</SelectTrigger>
						<SelectContent side="top" align="center">
							{[10, 15, 20, 30, 50, 100].map((size) => (
								<SelectItem key={size} value={`${size}`} className="font-mono">
									{size}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				<span className="font-mono whitespace-nowrap tabular-nums">
					{pageIndex + 1}/{pageCount}
				</span>

				<div className="flex items-center">
					{navButtons.map(({ label, Icon, onClick, disabled }) => (
						<Tooltip key={label} content={label} side="top">
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label={label}
								onClick={onClick}
								disabled={disabled}
							>
								<Icon />
							</Button>
						</Tooltip>
					))}
				</div>
			</div>
		</div>
	);
}
