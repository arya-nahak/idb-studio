import {
	ColumnDef,
	ColumnFiltersState,
	flexRender,
	getCoreRowModel,
	PaginationState,
	RowSelectionState,
	SortingState,
	Updater,
	useReactTable,
	VisibilityState,
} from '@tanstack/react-table';
import {
	Table,
	TableBody,
	TableCell,
	TableHead,
	TableHeader,
	TableRow,
} from '@/components/ui/Table';
import React, { createRef, Dispatch, SetStateAction, useEffect, useMemo } from 'preact/compat';
import { Pagination } from '@/components/dataTable/Pagination';
import { state } from '@/state/state';
import { TableToolbar } from '@/components/dataTable/TableToolbar';
import { FloatingActionBar } from '@/components/dataTable/FloatingActionBar';
import { Loader } from '@/components/ui/Loader';
import { useSignalEffect } from '@preact/signals';
import { Panel3 } from '@/components/panels/panel3/Panel3';
import {
	paneHandleClassName,
	ResizableHandle,
	ResizablePanel,
	ResizablePanelGroup,
} from '@/components/ui/Resizable';
import { TableFilterBar } from '@/components/dataTable/TableFilterBar';

interface DataTableProps<TData, TValue> {
	columns: ColumnDef<TData, TValue>[];
	data: TData[];
	totalRows: number;
}

function valueToString(val: unknown): string {
	if (typeof val === 'string') return val;
	if (typeof val === 'number' || typeof val === 'boolean' || typeof val === 'bigint')
		return String(val);
	if (val === null) return 'null';
	if (val instanceof Date) return val.toISOString();
	if (typeof val === 'object') {
		try {
			return JSON.stringify(val);
		} catch {
			return '';
		}
	}
	return '';
}

export const setRowSelectionRef = createRef<Dispatch<SetStateAction<RowSelectionState>>>();

export function DataTable<TData, TValue>({
	columns,
	data,
	totalRows,
}: Readonly<DataTableProps<TData, TValue>>) {
	const [rowSelection, setRowSelection] = React.useState<RowSelectionState>({});
	const [isFilterOpen, setIsFilterOpen] = React.useState(false);

	setRowSelectionRef.current = setRowSelection;

	const sorting = state.dataTable.query.sort.value;
	const columnFilters = state.dataTable.query.filter.value;
	const pagination = state.dataTable.query.pagination.value;
	const columnVisibility = state.dataTable.columnVisibility.value;
	const isLoading = state.dataTable.isLoading.value;
	const searchTerm = state.dataTable.searchTerm.value.toLowerCase().trim();

	function handleColumnVisibility(updaterOrValue: Updater<VisibilityState>) {
		const value =
			typeof updaterOrValue === 'function'
				? updaterOrValue(state.dataTable.columnVisibility.value)
				: updaterOrValue;
		state.dataTable.columnVisibility.value = value;
	}

	function handleSorting(updaterOrValue: Updater<SortingState>) {
		const value = typeof updaterOrValue === 'function' ? updaterOrValue(sorting) : updaterOrValue;
		state.dataTable.query.sort.value = value;
	}

	function handleColumnFilters(updaterOrValue: Updater<ColumnFiltersState>) {
		const value =
			typeof updaterOrValue === 'function' ? updaterOrValue(columnFilters) : updaterOrValue;
		state.dataTable.query.filter.value = value;
	}

	function handlePagination(updaterOrValue: Updater<PaginationState>) {
		const value =
			typeof updaterOrValue === 'function' ? updaterOrValue(pagination) : updaterOrValue;
		state.dataTable.query.pagination.value = value;
	}

	function handleRowSelection(updaterOrValue: Updater<RowSelectionState>) {
		const value =
			typeof updaterOrValue === 'function' ? updaterOrValue(rowSelection) : updaterOrValue;
		setRowSelection(value);
	}

	// Filter data by searchTerm if present (including nested objects)
	const filteredData = useMemo(() => {
		if (!searchTerm) return data;
		return data.filter((row: TData) => {
			const record = row as Record<string, unknown>;
			return Object.values(record).some((val) => {
				const str = valueToString(val);
				return str.toLowerCase().includes(searchTerm);
			});
		});
	}, [data, searchTerm]);

	useEffect(() => {
		const selectedRows = Object.keys(rowSelection)
			.map((key: string) => filteredData[Number(key)])
			.filter((row) => row != undefined);
		state.dataTable.selectedRows.value = selectedRows;
	}, [rowSelection, filteredData]);

	useSignalEffect(() => {
		const selectedTable = state.database.table.value;
		const selectedDatabase = state.database.selected.value;
		if (selectedTable || selectedDatabase) {
			setRowSelection({});
		}
	});

	useEffect(() => {
		setRowSelection({});
	}, [sorting, pagination]);

	const table = useReactTable({
		data: filteredData,
		columns,
		manualSorting: true,
		manualFiltering: true,
		manualPagination: true,
		getCoreRowModel: getCoreRowModel(),
		onColumnVisibilityChange: handleColumnVisibility,
		onRowSelectionChange: handleRowSelection,
		onSortingChange: handleSorting,
		onColumnFiltersChange: handleColumnFilters,
		onPaginationChange: handlePagination,
		rowCount: totalRows,
		state: {
			sorting,
			columnFilters,
			columnVisibility,
			pagination,
			rowSelection,
		},
	});

	const selectedRowCount = Object.keys(rowSelection).filter((k) => rowSelection[k]).length;
	const hasRows = (table.getRowModel().rows?.length ?? 0) > 0;

	return (
		<div className="bg-background relative flex h-full min-w-0 flex-col">
			<TableToolbar
				table={table}
				isFilterOpen={isFilterOpen}
				onToggleFilter={() => setIsFilterOpen((prev) => !prev)}
			/>

			{isFilterOpen && (
				<TableFilterBar
					table={table}
					columns={state.dataTable.columns.value.filter((col) =>
						Boolean(col && col.trim() && col !== 'select')
					)}
					onClose={() => setIsFilterOpen(false)}
				/>
			)}

			<div className="min-h-0 min-w-0 flex-1">
				<ResizablePanelGroup direction="horizontal" className="h-full w-full">
					{/* Records */}
					<ResizablePanel defaultSize={66} minSize={35} className="min-w-0">
						<div className="bg-card relative flex h-full min-w-0 flex-col">
							{isLoading && <Loader />}
							<div className="relative flex min-h-0 flex-1 flex-col overflow-auto">
								<Table
									className={`w-full border-collapse text-left ${hasRows ? '' : 'h-full flex-1'}`}
								>
									{columns.length > 0 && (
										<TableHeader className="bg-muted sticky top-0 z-10">
											{table.getHeaderGroups().map((headerGroup) => (
												<TableRow
													key={headerGroup.id}
													className="h-8 border-b shadow-[0_1px_0_var(--border)] hover:bg-transparent"
												>
													{headerGroup.headers.map((header) => (
														<TableHead
															key={header.id}
															className="border-border/60 text-muted-foreground h-8 border-r px-3 py-0 text-xs font-medium select-none last:border-r-0"
														>
															{header.isPlaceholder
																? null
																: flexRender(header.column.columnDef.header, header.getContext())}
														</TableHead>
													))}
												</TableRow>
											))}
										</TableHeader>
									)}
									<TableBody className={hasRows ? undefined : 'h-full flex-1'}>
										{hasRows ? (
											table.getRowModel().rows.map((row) => {
												const isSelected = row.getIsSelected();
												return (
													<TableRow
														key={row.id}
														data-state={isSelected ? 'selected' : undefined}
														aria-selected={isSelected}
														onClick={() => row.toggleSelected()}
														className={`border-border/70 h-8 cursor-default border-b transition-none ${
															isSelected
																? 'bg-selected hover:bg-selected shadow-[inset_2px_0_0_var(--primary)]'
																: 'hover:bg-accent/60'
														}`}
													>
														{row.getVisibleCells().map((cell) => (
															<TableCell key={cell.id} className="max-w-xs truncate px-3 py-0">
																{flexRender(cell.column.columnDef.cell, cell.getContext())}
															</TableCell>
														))}
													</TableRow>
												);
											})
										) : (
											<TableRow className="h-full hover:bg-transparent">
												<TableCell
													colSpan={Math.max(columns.length, 1)}
													className="text-faint h-full text-center align-middle text-xs"
												>
													{isLoading ? '' : 'No records'}
												</TableCell>
											</TableRow>
										)}
									</TableBody>
								</Table>
							</div>

							<FloatingActionBar selectedCount={selectedRowCount} />
							<Pagination table={table} />
						</div>
					</ResizablePanel>

					<ResizableHandle className={paneHandleClassName} />

					{/* Record inspector */}
					<ResizablePanel defaultSize={34} minSize={20} maxSize={55} className="min-w-0">
						<div className="bg-card flex h-full flex-col overflow-hidden">
							<Panel3 />
						</div>
					</ResizablePanel>
				</ResizablePanelGroup>
			</div>
		</div>
	);
}
