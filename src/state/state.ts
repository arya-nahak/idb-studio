import { signal } from '@preact/signals';
import {
	ColumnFiltersState,
	PaginationState,
	SortingState,
	VisibilityState,
} from '@tanstack/react-table';

export type DbType = 'indexedDb' | 'storage';

export interface TableSchemaInfo {
	name: string;
	indexColumns: string[];
	hasOutOfLineKeys: boolean;
}

export interface DatabaseSchemaInfo {
	name: string;
	tables: TableSchemaInfo[];
}

const database = {
	type: signal<DbType>(),
	selected: signal(''),
	table: signal(''),
};

const dataTable = {
	rows: signal<object[]>([]),
	selectedRows: signal<object[]>([]),
	columns: signal<string[]>([]),
	searchTerm: signal(''),
	columnVisibility: signal<VisibilityState>({}),

	totalRows: signal(0),
	isLoading: signal(false),

	query: {
		sort: signal<SortingState>([]),
		filter: signal<ColumnFiltersState>([]),
		pagination: signal<PaginationState>({ pageIndex: 0, pageSize: 15 }),
	},
};

export type ThemeMode = 'dark' | 'light';

function getInitialTheme(): ThemeMode {
	try {
		if (typeof window !== 'undefined' && window.localStorage) {
			const saved = window.localStorage.getItem('idb-studio-theme');
			if (saved === 'light' || saved === 'dark') return saved;
		}
	} catch {
		// ignore storage restriction
	}
	return 'dark';
}

const desktop = {
	origin: signal(''),
	isWebviewReady: signal(false),
	refreshTick: signal(0),
	schemas: signal<DatabaseSchemaInfo[]>([]),
	theme: signal<ThemeMode>(getInitialTheme()),
};

export function toggleDesktopTheme() {
	const next: ThemeMode = desktop.theme.peek() === 'dark' ? 'light' : 'dark';
	desktop.theme.value = next;
	try {
		window.localStorage?.setItem('idb-studio-theme', next);
	} catch {
		// ignore
	}
}

const errors = signal<Array<{ message: string; details: string }>>([]);

export const state = {
	database,
	dataTable,
	desktop,
	errors,
};
