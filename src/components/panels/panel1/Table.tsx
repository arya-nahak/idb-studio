import { state } from '@/state/state';
import { batch } from '@preact/signals';
import { FileText } from 'lucide-react';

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
			className={`group relative flex w-full cursor-pointer items-center justify-between overflow-hidden rounded-lg py-1.5 pr-3 pl-2.5 text-xs transition-all ${
				isSelected
					? 'bg-blue-500/10 font-medium text-blue-600 dark:bg-sky-500/15 dark:text-sky-300'
					: 'text-slate-600 hover:bg-slate-200/60 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800/70 dark:hover:text-slate-100'
			}`}
			key={table}
			onClick={() => {
				batch(() => {
					state.database.type.value = 'indexedDb';
					state.database.selected.value = dbName;
					state.database.table.value = table;
				});
			}}
		>
			<div className="flex min-w-0 items-center gap-2">
				<FileText
					className={`size-3.5 shrink-0 ${
						isSelected
							? 'text-blue-600 dark:text-sky-400'
							: 'text-slate-400 group-hover:text-slate-600 dark:text-slate-500 dark:group-hover:text-slate-300'
					}`}
					strokeWidth={1.75}
				/>
				<span className="truncate text-left">{table}</span>
			</div>
			{isSelected && (
				<span className="absolute inset-y-1 right-0 w-[3px] rounded-l-full bg-blue-600 dark:bg-sky-400" />
			)}
		</button>
	);
}
