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

interface PaginationProps<TData> {
	table: Table<TData>;
}

export function Pagination<TData>({ table }: Readonly<PaginationProps<TData>>) {
	const rowCount = Math.max(0, table.getRowCount());
	const pageCount = Math.max(1, table.getPageCount());
	const selectedCount = table.getFilteredSelectedRowModel().rows.length;
	const currentPage = table.getState().pagination.pageIndex + 1;

	return (
		<div className="flex h-11 shrink-0 items-center justify-between gap-3 border-t border-slate-200/80 bg-slate-50/60 px-4 text-xs text-slate-600 select-none dark:border-slate-800 dark:bg-[#0b101b]/70 dark:text-slate-400">
			{/* Left side: Row count and selected count */}
			<div className="flex shrink-0 items-center gap-2 whitespace-nowrap">
				<span>{rowCount} rows</span>
				{selectedCount > 0 && (
					<span className="font-medium text-blue-600 dark:text-sky-400">{selectedCount} selected</span>
				)}
			</div>

			{/* Right side: Page size, page index, and nav buttons */}
			<div className="flex items-center gap-3">
				<div className="flex items-center gap-1.5">
					<span className="text-slate-500 whitespace-nowrap dark:text-slate-400">Rows per page</span>
					<Select
						value={`${table.getState().pagination.pageSize}`}
						onValueChange={(value: string) => {
							table.setPageSize(Number(value));
						}}
					>
						<SelectTrigger size="xs" className="h-6 w-[54px] rounded-md border-slate-200 bg-white shadow-2xs dark:border-slate-800 dark:bg-slate-900">
							<SelectValue placeholder={table.getState().pagination.pageSize} />
						</SelectTrigger>
						<SelectContent side="top" align="center">
							{[10, 15, 20, 30, 50, 100].map((pageSize) => (
								<SelectItem key={pageSize} value={`${pageSize}`} className="cursor-pointer text-xs">
									{pageSize}
								</SelectItem>
							))}
						</SelectContent>
					</Select>
				</div>

				<div className="text-slate-600 whitespace-nowrap dark:text-slate-300">
					Page {currentPage} of {pageCount}
				</div>

				<div className="flex items-center gap-1">
					<Tooltip content="First page" side="top">
						<button
							type="button"
							className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-35 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							onClick={() => table.setPageIndex(0)}
							disabled={!table.getCanPreviousPage()}
						>
							<ChevronsLeft className="size-3" />
						</button>
					</Tooltip>

					<Tooltip content="Previous page" side="top">
						<button
							type="button"
							className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-35 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							onClick={() => table.previousPage()}
							disabled={!table.getCanPreviousPage()}
						>
							<ChevronLeft className="size-3" />
						</button>
					</Tooltip>

					<Tooltip content="Next page" side="top">
						<button
							type="button"
							className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-35 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							onClick={() => table.nextPage()}
							disabled={!table.getCanNextPage()}
						>
							<ChevronRight className="size-3" />
						</button>
					</Tooltip>

					<Tooltip content="Last page" side="top">
						<button
							type="button"
							className="flex h-6 w-6 cursor-pointer items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 shadow-2xs transition-colors hover:bg-slate-100 disabled:pointer-events-none disabled:opacity-35 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
							onClick={() => table.setPageIndex(table.getPageCount() - 1)}
							disabled={!table.getCanNextPage()}
						>
							<ChevronsRight className="size-3" />
						</button>
					</Tooltip>
				</div>
			</div>
		</div>
	);
}
