import { state } from '@/state/state';
import { batch } from '@preact/signals';
import { Table2 } from 'lucide-react';
import { treeIconClassName, treeItemClassName } from '@/components/panels/panel1/treeItem';

type TableProps = {
	table: string;
	dbName: string;
};

export function Table({ table, dbName }: Readonly<TableProps>) {
	const selectedDatabase = state.database.selected.value;
	const selectedTable = state.database.table.value;

	const isSelected = selectedTable === table && selectedDatabase === dbName;

	return (
		<button
			type="button"
			aria-current={isSelected ? 'true' : undefined}
			className={treeItemClassName(isSelected)}
			onClick={() => {
				batch(() => {
					state.database.type.value = 'indexedDb';
					state.database.selected.value = dbName;
					state.database.table.value = table;
				});
			}}
		>
			<Table2 className={treeIconClassName(isSelected)} strokeWidth={1.75} />
			<span className="truncate">{table}</span>
		</button>
	);
}
