import { Table } from '@/components/panels/panel1/Table';
import { dexieDb } from '@/databases/indexedDb/dexie';
import { storageBridge } from '@/databases/bridge';
import { ChevronRight, ChevronDown, Database as DbIcon, Folder, FolderOpen } from 'lucide-react';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { DbType, state } from '@/state/state';

type DatabaseProps = {
	dbName: string;
	selectedDbType: DbType | undefined;
	filterQuery?: string;
};

async function getIndexedDbTables(dbName: string) {
	if (storageBridge.isDesktopMode()) {
		const schema = state.desktop.schemas.value.find((d) => d.name === dbName);
		return schema ? schema.tables.map((t) => t.name) : [];
	}

	try {
		const db = dexieDb.select(dbName);
		if (!db) return [];

		if (!db.isOpen()) await db?.open();
		return db.tables.map((table) => table.name);
	} catch (error) {
		console.warn(`Failed to open IndexedDB ${dbName}:`, error);
		return [];
	}
}

export function Database({ dbName, selectedDbType, filterQuery = '' }: Readonly<DatabaseProps>) {
	const isDbSelected = state.database.selected.value === dbName;
	const [open, setOpen] = useState<boolean>(isDbSelected || true);
	const [tables, setTables] = useState<string[]>([]);
	const [openFolders, setOpenFolders] = useState<Record<string, boolean>>({ databases: true });

	const desktopSchemas = state.desktop.schemas.value;
	const targetOrigin = state.desktop.origin.value || window.location.origin;

	const getTables = useCallback(async () => {
		try {
			let tables: string[] = [];

			if (selectedDbType === 'storage') tables = [targetOrigin];
			if (selectedDbType === 'indexedDb') tables = await getIndexedDbTables(dbName);

			setTables(tables);
		} catch (error) {
			console.warn(`Failed to get tables for ${dbName}:`, error);
		}
	}, [dbName, selectedDbType, desktopSchemas, targetOrigin]);

	useEffect(() => {
		void getTables();
	}, [getTables]);

	useEffect(() => {
		if (isDbSelected) setOpen(true);
	}, [isDbSelected]);

	const toggleFolder = (folderName: string) => {
		setOpenFolders((prev) => ({ ...prev, [folderName]: !prev[folderName] }));
	};

	// Filter tables if filterQuery is present
	const filteredTables = filterQuery
		? tables.filter((t) => t.toLowerCase().includes(filterQuery.toLowerCase()))
		: tables;

	if (
		filterQuery &&
		!dbName.toLowerCase().includes(filterQuery.toLowerCase()) &&
		filteredTables.length === 0
	) {
		return null;
	}

	return (
		<div className="mb-0.5">
			<button
				type="button"
				className="flex w-full cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs text-slate-700 transition-colors hover:bg-slate-200/60 dark:text-slate-200 dark:hover:bg-slate-800/70"
				onClick={() => setOpen(!open)}
			>
				<span className="text-slate-400 dark:text-slate-500">
					{open ? (
						<ChevronDown className="size-3.5 shrink-0" strokeWidth={1.75} />
					) : (
						<ChevronRight className="size-3.5 shrink-0" strokeWidth={1.75} />
					)}
				</span>
				<DbIcon className="size-3.5 shrink-0 text-blue-600 dark:text-sky-400" strokeWidth={1.75} />
				<span className="truncate font-medium text-slate-800 dark:text-slate-100">{dbName}</span>
			</button>

			{open && (
				<div className="ml-3.5 space-y-0.5 border-l border-slate-200/80 pl-2 dark:border-slate-800">
					{filteredTables.length > 0 ? (
						filteredTables.map((table) => {
							// Check if this table looks like a grouped folder (e.g. databases/logs or just table)
							if (table.includes('/')) {
								const parts = table.split('/');
								const folder = parts[0] || 'folder';
								const isFolderOpen = openFolders[folder] ?? true;

								return (
									<div key={table} className="space-y-0.5">
										<button
											type="button"
											onClick={() => toggleFolder(folder)}
											className="flex w-full cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs text-slate-600 hover:bg-slate-200/60 dark:text-slate-400 dark:hover:bg-slate-800/70"
										>
											<span className="text-slate-400 dark:text-slate-500">
												{isFolderOpen ? (
													<ChevronDown className="size-3 shrink-0" strokeWidth={1.75} />
												) : (
													<ChevronRight className="size-3 shrink-0" strokeWidth={1.75} />
												)}
											</span>
											{isFolderOpen ? (
												<FolderOpen className="size-3.5 text-slate-400 dark:text-slate-500" strokeWidth={1.75} />
											) : (
												<Folder className="size-3.5 text-slate-400 dark:text-slate-500" strokeWidth={1.75} />
											)}
											<span className="truncate">{folder}</span>
										</button>
										{isFolderOpen && (
											<div className="ml-4 border-l border-slate-200/80 pl-1.5 dark:border-slate-800">
												<Table table={table} dbName={dbName} />
											</div>
										)}
									</div>
								);
							}

							return <Table key={table} table={table} dbName={dbName} />;
						})
					) : (
						<div className="px-2 py-1 text-[11px] text-gray-400">No tables</div>
					)}
				</div>
			)}
		</div>
	);
}
