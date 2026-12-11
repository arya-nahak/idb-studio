import { Database } from '@/components/panels/panel1/Database';
import { dexieDb } from '@/databases/indexedDb/dexie';
import { storageBridge } from '@/databases/bridge';
import { loadTable } from '@/databases/actions';
import { state } from '@/state/state';
import {
	Database as DbIcon,
	Search,
	HardDrive,
	Clock,
	RotateCw,
	ChevronDown,
	Check as CheckIcon,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'preact/hooks';
import { Tooltip } from '@/components/ui/Tooltip';
import { batch } from '@preact/signals';
import {
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Button } from '@/components/ui/Button';
import { inputClassName } from '@/components/ui/Input';
import { cn } from '@/lib/utils';
import { treeIconClassName, treeItemClassName } from '@/components/panels/panel1/treeItem';

type StorageCategory = 'indexedDb' | 'Local storage' | 'Session storage';

function getStorageCategory(dbType: string | undefined, selectedDatabase: string): StorageCategory {
	if (dbType !== 'storage') return 'indexedDb';
	return selectedDatabase === 'Session storage' ? 'Session storage' : 'Local storage';
}

function getStorageMeta(category: StorageCategory) {
	if (category === 'Local storage') {
		return { label: 'Local Storage', Icon: HardDrive };
	}
	if (category === 'Session storage') {
		return { label: 'Session Storage', Icon: Clock };
	}
	return { label: 'IndexedDB', Icon: DbIcon };
}

export function Panel1() {
	const selectedDbType = state.database.type.value;
	const selectedDatabase = state.database.selected.value;
	const desktopOrigin = state.desktop.origin.value;
	const refreshTick = state.desktop.refreshTick.value;
	const isWebviewReady = state.desktop.isWebviewReady.value;
	const targetOrigin = desktopOrigin || window.location.origin;

	const [isConnected, setIsConnected] = useState(false);
	const [dbNames, setDbNames] = useState<string[]>([]);
	const [searchQuery, setSearchQuery] = useState('');

	const selectedStorageCategory = getStorageCategory(selectedDbType, selectedDatabase);
	const { label: currentStorageLabel, Icon: CurrentIcon } = getStorageMeta(selectedStorageCategory);

	const loadDatabases = useCallback(async () => {
		try {
			setIsConnected(false);
			if (storageBridge.isDesktopMode()) {
				if (!storageBridge.isActive() || !state.desktop.isWebviewReady.value) {
					setDbNames([]);
					state.desktop.schemas.value = [];
					setIsConnected(true);
					return;
				}
				const res = await storageBridge.listDatabases();
				batch(() => {
					state.desktop.origin.value = res.origin;
					state.desktop.schemas.value = res.databases;
				});
				setDbNames(res.databases.map((d) => d.name));
				setIsConnected(true);
				return;
			}
			await dexieDb.connect();
			const names = dexieDb.dbNames();
			setDbNames(names);
			setIsConnected(true);
		} catch (error) {
			console.warn('Failed to load databases:', error);
			setIsConnected(true);
		}
	}, []);

	useEffect(() => {
		void loadDatabases();
	}, [loadDatabases, refreshTick, isWebviewReady]);

	const handleSelectStorageCategory = (category: StorageCategory) => {
		if (category === 'indexedDb') {
			batch(() => {
				state.database.type.value = 'indexedDb';
				state.database.selected.value = '';
				state.database.table.value = '';
			});
			void loadDatabases();
		} else {
			batch(() => {
				state.database.type.value = 'storage';
				state.database.selected.value = category;
				state.database.table.value = targetOrigin;
			});
		}
	};

	const handleRefresh = async () => {
		if (selectedStorageCategory !== 'indexedDb') {
			await loadTable();
		} else {
			await loadDatabases();
			if (state.database.table.value) {
				await loadTable();
			}
		}
	};

	const searchPlaceholder =
		selectedStorageCategory === 'indexedDb' ? 'Filter stores' : 'Filter keys';
	const refreshTooltip =
		selectedStorageCategory === 'indexedDb' ? 'Reload databases' : 'Reload storage';

	const isStorageRowSelected =
		selectedDbType === 'storage' &&
		selectedDatabase === selectedStorageCategory &&
		state.database.table.value === targetOrigin;

	const renderIndexedDbTree = () => {
		if (!isConnected) {
			return <div className="text-faint px-2 py-1.5 text-xs">Loading…</div>;
		}
		if (dbNames.length === 0) {
			return <div className="text-faint px-2 py-1.5 text-xs">No databases on this origin</div>;
		}
		return (
			<>
				{dbNames.map((dbName) => (
					<Database
						key={dbName}
						dbName={dbName}
						selectedDbType="indexedDb"
						filterQuery={searchQuery}
					/>
				))}
			</>
		);
	};

	const categories: StorageCategory[] = ['indexedDb', 'Local storage', 'Session storage'];

	return (
		<div className="flex h-full flex-col select-none">
			{/* Storage type switcher */}
			<div className="flex h-10 shrink-0 items-center border-b px-2">
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<button
							type="button"
							className="group hover:bg-accent flex h-7 w-full cursor-pointer items-center justify-between rounded-md px-2 text-left transition-colors"
						>
							<span className="flex min-w-0 items-center gap-2">
								<CurrentIcon className="text-muted-foreground size-3.5 shrink-0" strokeWidth={2} />
								<span className="truncate text-[13px] font-semibold">{currentStorageLabel}</span>
							</span>
							<ChevronDown className="text-faint size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-180" />
						</button>
					</DropdownMenuTrigger>
					<DropdownMenuContent className="w-52" align="start">
						{categories.map((category) => {
							const { label, Icon } = getStorageMeta(category);
							const isActive = selectedStorageCategory === category;
							return (
								<DropdownMenuItem
									key={category}
									onClick={() => handleSelectStorageCategory(category)}
									className="flex items-center justify-between gap-2"
								>
									<span className="flex items-center gap-2">
										<Icon className="text-muted-foreground size-3.5" strokeWidth={1.75} />
										<span className={isActive ? 'font-medium' : undefined}>{label}</span>
									</span>
									{isActive && <CheckIcon className="text-primary size-3.5" />}
								</DropdownMenuItem>
							);
						})}
					</DropdownMenuContent>
				</DropdownMenu>
			</div>

			{/* Filter + reload */}
			<div className="flex items-center gap-1 px-2 pt-2 pb-1">
				<div className="relative flex flex-1 items-center">
					<Search className="text-faint pointer-events-none absolute left-2 size-3.5" />
					<input
						type="text"
						value={searchQuery}
						onChange={(e) => {
							const val = (e.target as HTMLInputElement).value;
							setSearchQuery(val);
							if (selectedStorageCategory !== 'indexedDb') {
								state.dataTable.searchTerm.value = val;
							}
						}}
						placeholder={searchPlaceholder}
						className={cn(inputClassName, 'bg-background h-7 pl-7')}
					/>
				</div>
				<Tooltip content={refreshTooltip}>
					<Button
						variant="ghost"
						size="icon-sm"
						aria-label={refreshTooltip}
						onClick={() => void handleRefresh()}
					>
						<RotateCw />
					</Button>
				</Tooltip>
			</div>

			{/* Tree */}
			<div className="flex-1 overflow-y-auto px-2 py-1">
				{selectedStorageCategory === 'indexedDb' ? (
					renderIndexedDbTree()
				) : (
					<button
						type="button"
						title={targetOrigin}
						onClick={() => {
							batch(() => {
								state.database.type.value = 'storage';
								state.database.selected.value = selectedStorageCategory;
								state.database.table.value = targetOrigin;
							});
							void loadTable();
						}}
						className={treeItemClassName(isStorageRowSelected)}
					>
						<CurrentIcon className={treeIconClassName(isStorageRowSelected)} strokeWidth={1.75} />
						<span className="truncate font-mono text-xs">{targetOrigin}</span>
					</button>
				)}
			</div>
		</div>
	);
}
