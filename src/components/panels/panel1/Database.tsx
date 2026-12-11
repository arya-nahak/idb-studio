import { Table } from '@/components/panels/panel1/Table';
import { dexieDb } from '@/databases/indexedDb/dexie';
import { storageBridge } from '@/databases/bridge';
import { ChevronRight, ChevronDown, Database as DbIcon, Folder, FolderOpen } from 'lucide-react';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { DbType, state } from '@/state/state';
import { treeItemClassName } from '@/components/panels/panel1/treeItem';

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

	const Chevron = open ? ChevronDown : ChevronRight;

	return (
		<div>
			<button
				type="button"
				aria-expanded={open}
				className={treeItemClassName(false, 'text-foreground gap-1 pl-1')}
				onClick={() => setOpen(!open)}
			>
				<Chevron className="text-faint size-3.5 shrink-0" strokeWidth={1.75} />
				<DbIcon className="text-muted-foreground size-3.5 shrink-0" strokeWidth={1.75} />
				<span className="truncate font-medium">{dbName}</span>
				<span className="text-faint ml-auto pl-2 font-mono text-[11px] tabular-nums">
					{tables.length}
				</span>
			</button>

			{open && (
				<div className="ml-[13px] border-l pl-1.5">
					{filteredTables.length > 0 ? (
						filteredTables.map((table) => {
							// Tables named "folder/name" are grouped under a collapsible folder
							if (table.includes('/')) {
								const parts = table.split('/');
								const folder = parts[0] || 'folder';
								const isFolderOpen = openFolders[folder] ?? true;
								const FolderChevron = isFolderOpen ? ChevronDown : ChevronRight;
								const FolderIcon = isFolderOpen ? FolderOpen : Folder;

								return (
									<div key={table}>
										<button
											type="button"
											aria-expanded={isFolderOpen}
											onClick={() => toggleFolder(folder)}
											className={treeItemClassName(false, 'gap-1 pl-1')}
										>
											<FolderChevron className="text-faint size-3.5 shrink-0" strokeWidth={1.75} />
											<FolderIcon className="text-faint size-3.5 shrink-0" strokeWidth={1.75} />
											<span className="truncate">{folder}</span>
										</button>
										{isFolderOpen && (
											<div className="ml-[13px] border-l pl-1.5">
												<Table table={table} dbName={dbName} />
											</div>
										)}
									</div>
								);
							}

							return <Table key={table} table={table} dbName={dbName} />;
						})
					) : (
						<div className="text-faint px-2 py-1 text-xs">No object stores</div>
					)}
				</div>
			)}
		</div>
	);
}
