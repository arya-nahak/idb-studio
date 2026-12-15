import { state } from '@/state/state';
import { DataTable } from '@/components/dataTable/DataTable';
import { useMemo } from 'preact/hooks';
import { ColumnDef } from '@tanstack/react-table';
import { ColumnHeader } from '@/components/dataTable/ColumnHeader';
import { Checkbox } from '@/components/ui/Checkbox';
import { Database } from 'lucide-react';
import { ErrorFooter } from '@/components/panels/ErrorFooter';
import { safeJsonStringify } from '@/lib/utils';

const selectCheckboxColumn = {
	id: 'select',
	header: ({ table }: { table: any }) => (
		<div className="flex items-center justify-center">
			<Checkbox
				checked={
					table.getRowModel().rows.length > 0 &&
					(table.getIsAllPageRowsSelected() ||
						(table.getIsSomePageRowsSelected() && 'indeterminate'))
				}
				disabled={table.getRowModel().rows.length === 0}
				onCheckedChange={(value: boolean) => table.toggleAllPageRowsSelected(!!value)}
				aria-label="Select all"
			/>
		</div>
	),
	cell: ({ row }: { row: any }) => (
		<div
			className="flex items-center justify-center"
			onClick={(e) => e.stopPropagation()}
			onKeyDown={(e) => e.stopPropagation()}
			role="presentation"
		>
			<Checkbox
				checked={row.getIsSelected()}
				onCheckedChange={(value: boolean) => row.toggleSelected(!!value)}
				aria-label="Select row"
			/>
		</div>
	),
	enableSorting: false,
	enableHiding: false,
	size: 36,
};

const objectCellClassName = 'block truncate font-mono text-xs text-muted-foreground';

function renderStringOrPrimitive(value: unknown) {
	if (typeof value === 'string') {
		const trimmed = value.trim();
		if (
			(trimmed.startsWith('{') && trimmed.endsWith('}')) ||
			(trimmed.startsWith('[') && trimmed.endsWith(']'))
		) {
			try {
				const parsed = JSON.parse(trimmed);
				const jsonStr = safeJsonStringify(parsed);
				return (
					<span className={objectCellClassName} title={jsonStr}>
						{jsonStr}
					</span>
				);
			} catch {
				// not valid JSON, display as normal string
			}
		}
	}

	const displayStr = typeof value === 'string' ? value : String(value as number | boolean | bigint);
	const isNumeric = typeof value === 'number' || typeof value === 'bigint';
	return (
		<span
			className={`block truncate font-mono text-xs ${isNumeric ? 'text-syntax-number tabular-nums' : 'text-foreground'}`}
			title={displayStr.length > 40 ? displayStr : undefined}
		>
			{displayStr}
		</span>
	);
}

function renderCellContent(value: unknown) {
	if (value === null) {
		return <span className="text-faint font-mono text-xs italic select-none">null</span>;
	}

	if (value === undefined || value === '') {
		return <span className="text-faint select-none">–</span>;
	}

	if (value instanceof Date) {
		return (
			<span
				className="text-foreground block truncate font-mono text-xs"
				title={value.toISOString()}
			>
				{value.toISOString()}
			</span>
		);
	}

	if (typeof value === 'object') {
		const jsonStr = safeJsonStringify(value);
		return (
			<span className={objectCellClassName} title={jsonStr}>
				{jsonStr}
			</span>
		);
	}

	if (typeof value === 'boolean') {
		return <span className="text-syntax-literal font-mono text-xs">{String(value)}</span>;
	}

	return renderStringOrPrimitive(value);
}

function constructColumns(columns: string[]) {
	const validColumns = columns.filter((colName) =>
		Boolean(colName && colName.trim() && colName !== 'select')
	);
	if (validColumns.length === 0) {
		return [];
	}

	const columnDefs: ColumnDef<any>[] = validColumns.map((columnName) => {
		const title = columnName === '__primaryKey__' ? 'Primary Key' : columnName;
		return {
			id: columnName,
			accessorKey: columnName,
			header: ({ column }) => <ColumnHeader column={column} title={title} />,
			cell: ({ row }) => renderCellContent(row.getValue(columnName)),
		};
	});

	columnDefs.unshift(selectCheckboxColumn);

	return columnDefs;
}

export function Panel2() {
	const selectedDatabase = state.database.selected.value;
	const selectedTable = state.database.table.value;

	const rows = state.dataTable.rows.value;
	const totalRows = state.dataTable.totalRows.value;
	const columns = state.dataTable.columns.value;

	const computedColumns = useMemo(() => {
		return constructColumns(columns);
	}, [columns]);

	if (!selectedDatabase || !selectedTable) {
		return (
			<div className="bg-background relative flex h-full min-w-0 flex-col">
				<div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center select-none">
					<Database className="text-faint mb-2 size-5" strokeWidth={1.5} />
					<p className="text-foreground text-[14px] font-medium">Nothing selected</p>
					<p className="text-muted-foreground text-xs">
						Pick an object store or storage area in the sidebar.
					</p>
				</div>
				<ErrorFooter />
			</div>
		);
	}

	return (
		<div className="bg-background relative flex h-full min-w-0 flex-col">
			<div className="min-h-0 flex-1 overflow-hidden">
				<DataTable columns={computedColumns} data={rows} totalRows={totalRows} />
			</div>
			<ErrorFooter />
		</div>
	);
}
