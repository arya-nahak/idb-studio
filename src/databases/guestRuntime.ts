import Dexie, { IndexableType } from 'dexie';
import { ColumnFilter, ColumnSort } from '@tanstack/react-table';
import { safeJsonStringify } from '@/lib/utils';

export type StorageKind = 'Local storage' | 'Session storage';

export interface TableSchemaInfo {
	name: string;
	indexColumns: string[];
	hasOutOfLineKeys: boolean;
}

export interface DatabaseSchemaInfo {
	name: string;
	tables: TableSchemaInfo[];
}

export interface SanitizeOptions {
	jsonSafe?: boolean;
}

const dexieInstances: Record<string, Dexie> = {};

export function sanitizeValue(
	val: unknown,
	opts: SanitizeOptions = {},
	seen = new WeakSet()
): unknown {
	if (val === null || val === undefined) return val;
	const t = typeof val;
	if (t === 'string' || t === 'number' || t === 'boolean') return val;
	if (t === 'bigint') return opts.jsonSafe ? val.toString() : val;
	if (t === 'function' || t === 'symbol') return String(val);

	if (val instanceof Date) return opts.jsonSafe ? val.toISOString() : val;
	if (val instanceof RegExp) return opts.jsonSafe ? val.toString() : val;

	if (typeof ArrayBuffer !== 'undefined') {
		if (val instanceof ArrayBuffer) {
			return opts.jsonSafe ? `[ArrayBuffer: ${val.byteLength} bytes]` : val;
		}
		if (ArrayBuffer.isView(val)) {
			return opts.jsonSafe ? `[${val.constructor.name}: ${val.byteLength} bytes]` : val;
		}
	}

	if (typeof Blob !== 'undefined' && val instanceof Blob) {
		const typeSuffix = val.type ? `, type: ${val.type}` : '';
		return `[Blob: ${val.size} bytes${typeSuffix}]`;
	}

	if (Array.isArray(val)) {
		if (seen.has(val)) return '[Circular]';
		seen.add(val);
		return val.map((item) => sanitizeValue(item, opts, seen));
	}

	if (val instanceof Map) {
		if (seen.has(val)) return '[Circular]';
		seen.add(val);
		return Object.fromEntries(
			Array.from(val.entries()).map(([k, v]) => [String(k), sanitizeValue(v, opts, seen)])
		);
	}

	if (val instanceof Set) {
		if (seen.has(val)) return '[Circular]';
		seen.add(val);
		return Array.from(val.values()).map((item) => sanitizeValue(item, opts, seen));
	}

	if (t === 'object') {
		if (seen.has(val as object)) return '[Circular]';
		seen.add(val as object);
		const out: Record<string, unknown> = {};
		for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
			out[k] = sanitizeValue(v, opts, seen);
		}
		return out;
	}

	return String(val);
}

async function getDexieInstance(dbName: string): Promise<Dexie | null> {
	if (!dbName) return null;
	let db = dexieInstances[dbName];
	if (!db) {
		db = new Dexie(dbName);
		dexieInstances[dbName] = db;
	}
	if (!db.isOpen()) {
		try {
			await db.open();
		} catch {
			db.close();
			db = new Dexie(dbName);
			dexieInstances[dbName] = db;
			await db.open();
		}
	}
	return db;
}

function getTableKeyInfo(table: Dexie.Table) {
	const primKeyPath = table.schema.primKey.keyPath;
	const primaryKey = Array.isArray(primKeyPath) ? primKeyPath[0] : primKeyPath;
	const hasOutOfLineKeys = !primaryKey?.trim();
	const keyField = hasOutOfLineKeys ? '__primaryKey__' : primaryKey;
	return { keyField, hasOutOfLineKeys };
}

function getSchemaColumns(table: Dexie.Table): string[] {
	const cols = new Set<string>();
	const primaryKeys = table.schema.primKey.keyPath;
	const indexKeys = table.schema.indexes.map((idx) => idx.keyPath);
	[primaryKeys, ...indexKeys].flat().forEach((key) => {
		if (key) cols.add(key);
	});
	return [...cols];
}

function extractColumnsFromRows(rows: object[], table?: Dexie.Table): string[] {
	const uniqueColumns = new Set<string>();
	if (rows.length === 0 && table) {
		for (const col of getSchemaColumns(table)) uniqueColumns.add(col);
	} else {
		for (const row of rows) {
			for (const key of Object.keys(row)) uniqueColumns.add(key);
		}
	}
	return [...uniqueColumns];
}

function isFieldIndexed(table: Dexie.Table, field: string): boolean {
	const schema = table.schema;
	return (
		schema.indexes.some((index) => {
			const keyPath = index.keyPath;
			if (Array.isArray(keyPath)) return keyPath.includes(field);
			return keyPath === field;
		}) || schema.primKey.keyPath === field
	);
}

function applyMemoryFilter(
	collection: Dexie.Collection,
	filter: ColumnFilter | undefined
): Dexie.Collection {
	if (!filter?.value) return collection;
	const filterValue = String(filter.value);
	if (!filterValue) return collection;

	return collection.filter((item) => {
		const fieldValue = item[filter.id];
		if (fieldValue === null) return filterValue.toLowerCase().includes('null');
		if (fieldValue === undefined) return filterValue.toLowerCase().includes('undefined');
		const str =
			typeof fieldValue === 'object' ? safeJsonStringify(fieldValue, 0) : String(fieldValue);
		return str.toLowerCase().includes(filterValue.toLowerCase());
	});
}

function createOptimizedCollection(
	table: Dexie.Table,
	sort: ColumnSort | undefined,
	filter: ColumnFilter | undefined
) {
	const sortField = sort?.id;
	const filterField = filter?.id;
	const filterValue = filter?.value ? String(filter.value) : '';

	const needsMemorySort = sortField ? !isFieldIndexed(table, sortField) : false;
	const needsMemoryFilter = filterField ? !isFieldIndexed(table, filterField) : false;

	let collection: Dexie.Collection;
	if (sortField && filterField && !needsMemorySort && !needsMemoryFilter) {
		const ordered = sort.desc ? table.orderBy(sortField).reverse() : table.orderBy(sortField);
		collection = applyMemoryFilter(ordered, filter);
	} else if (sortField && !needsMemorySort) {
		collection = sort.desc ? table.orderBy(sortField).reverse() : table.orderBy(sortField);
	} else if (filterField && !needsMemoryFilter && filterValue) {
		const isNumeric = /^-?\d+(\.\d+)?(e[+-]?\d+)?$/i.test(filterValue);
		if (isNumeric) {
			const numericValue = Number.parseFloat(filterValue);
			collection = Number.isNaN(numericValue)
				? table.toCollection()
				: table.where(filterField).anyOf([numericValue, filterValue]);
		} else {
			collection = table.where(filterField).startsWith(filterValue);
		}
	} else {
		collection = table.toCollection();
	}

	return { collection, needsMemorySort, needsMemoryFilter };
}

function getCurrentOrigin(): string {
	return window.location.origin === 'null' ? window.location.href : window.location.origin;
}

async function listDatabases(): Promise<{ origin: string; databases: DatabaseSchemaInfo[] }> {
	const origin = getCurrentOrigin();
	const names = await Dexie.getDatabaseNames();
	const databases: DatabaseSchemaInfo[] = [];

	for (const name of names) {
		if (!name) continue;
		try {
			const db = await getDexieInstance(name);
			if (!db) continue;
			const tables: TableSchemaInfo[] = db.tables.map((table) => ({
				name: table.name,
				indexColumns: getSchemaColumns(table),
				hasOutOfLineKeys: getTableKeyInfo(table).hasOutOfLineKeys,
			}));
			databases.push({ name, tables });
		} catch (error) {
			console.warn(`Failed to inspect IndexedDB ${name}:`, error);
			databases.push({ name, tables: [] });
		}
	}

	return { origin, databases };
}

async function idbLoadRecords(
	payload: {
		dbName: string;
		tableName: string;
		sort?: ColumnSort;
		filter?: ColumnFilter;
		pageIndex: number;
		pageSize: number;
		loadCounts: boolean;
	},
	opts: SanitizeOptions
) {
	const db = await getDexieInstance(payload.dbName);
	if (!db) return { rows: [], totalCount: null, columns: [] };

	const table = db.table(payload.tableName);
	const { sort, filter, pageIndex, pageSize, loadCounts } = payload;
	const { collection, needsMemorySort, needsMemoryFilter } = createOptimizedCollection(
		table,
		sort,
		filter
	);

	let processedCollection = needsMemoryFilter
		? applyMemoryFilter(collection, filter).clone()
		: collection.clone();

	const totalCount = loadCounts
		? await (needsMemoryFilter
				? applyMemoryFilter(collection, filter).clone()
				: collection.clone()
			).count()
		: null;

	const { hasOutOfLineKeys } = getTableKeyInfo(table);
	let rows: object[] = [];

	if (needsMemorySort && sort) {
		if (hasOutOfLineKeys) {
			const itemsWithKeys: Array<{ item: any; __primaryKey__: any }> = [];
			await processedCollection.each((item, cursor) => {
				itemsWithKeys.push({ item, __primaryKey__: cursor.primaryKey });
			});
			itemsWithKeys.sort((a, b) => {
				const aVal = a.item?.[sort.id];
				const bVal = b.item?.[sort.id];
				if (aVal === bVal) return 0;
				if (aVal == null) return 1;
				if (bVal == null) return -1;
				const compA = typeof aVal === 'object' ? safeJsonStringify(aVal, 0) : aVal;
				const compB = typeof bVal === 'object' ? safeJsonStringify(bVal, 0) : bVal;
				const cmp = compA < compB ? -1 : 1;
				return sort.desc ? -cmp : cmp;
			});
			const start = pageIndex * pageSize;
			rows = itemsWithKeys.slice(start, start + pageSize).map((entry) => ({
				...(entry.item !== null && typeof entry.item === 'object'
					? entry.item
					: { value: entry.item }),
				__primaryKey__: entry.__primaryKey__,
			}));
		} else {
			if (sort.desc) processedCollection = processedCollection.reverse();
			const items = await processedCollection.sortBy(sort.id);
			const start = pageIndex * pageSize;
			rows = items.slice(start, start + pageSize);
		}
	} else if (hasOutOfLineKeys) {
		const items: any[] = [];
		await processedCollection
			.offset(pageIndex * pageSize)
			.limit(pageSize)
			.each((item, cursor) => {
				if (item !== null && typeof item === 'object') {
					items.push({ ...item, __primaryKey__: cursor.primaryKey });
				} else {
					items.push({ value: item, __primaryKey__: cursor.primaryKey });
				}
			});
		rows = items;
	} else {
		rows = (await processedCollection
			.offset(pageIndex * pageSize)
			.limit(pageSize)
			.toArray()) as object[];
	}

	const sanitizedRows = sanitizeValue(rows, opts) as object[];
	const columns = extractColumnsFromRows(sanitizedRows, table);
	return { rows: sanitizedRows, totalCount, columns };
}

async function idbCreateRecord(payload: { dbName: string; tableName: string; newRow: object }) {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return;
	const { keyField } = getTableKeyInfo(table);
	if (keyField === '__primaryKey__') {
		const { __primaryKey__, ...rest } = payload.newRow as Record<string, unknown>;
		await table.add(rest, __primaryKey__ as IndexableType);
	} else {
		await table.add(payload.newRow);
	}
}

async function idbUpdateRecord(payload: {
	dbName: string;
	tableName: string;
	existingRow: object;
	updatedRow: object;
}) {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return;
	const { keyField, hasOutOfLineKeys } = getTableKeyInfo(table);
	const primaryValue = (payload.existingRow as Record<string, unknown>)[
		keyField ?? ''
	] as IndexableType;
	await table.delete(primaryValue);
	if (hasOutOfLineKeys) {
		const { __primaryKey__: _ignored, ...rest } = payload.updatedRow as Record<string, unknown>;
		await table.add(rest, primaryValue);
	} else {
		await table.add(payload.updatedRow);
	}
}

async function idbDuplicateRows(payload: { dbName: string; tableName: string; rows: object[] }) {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return;
	const { keyField, hasOutOfLineKeys } = getTableKeyInfo(table);

	for (const row of payload.rows) {
		let clone: Record<string, unknown>;
		try {
			clone = structuredClone(row) as Record<string, unknown>;
		} catch {
			clone = JSON.parse(safeJsonStringify(row)) as Record<string, unknown>;
		}
		if (hasOutOfLineKeys) {
			delete clone.__primaryKey__;
			await table.add(clone);
			continue;
		}
		if (!keyField) continue;
		const primKey = table.schema.primKey as { autoIncrement?: boolean };
		if (primKey?.autoIncrement) {
			delete clone[keyField];
		} else if (typeof clone[keyField] === 'string') {
			clone[keyField] = `${String(clone[keyField])}_copy`;
		} else if (typeof clone[keyField] === 'number') {
			clone[keyField] = Number(clone[keyField]) + 1;
		}
		await table.add(clone);
	}
}

async function idbDeleteRecords(payload: {
	dbName: string;
	tableName: string;
	selectedRows: object[];
}) {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return;
	const { keyField } = getTableKeyInfo(table);
	const primaryValues: IndexableType[] = payload.selectedRows.map(
		(row) => (row as Record<string, unknown>)[keyField ?? ''] as IndexableType
	);
	await table.bulkDelete(primaryValues);
}

async function idbExportRecords(
	payload: { dbName: string; tableName: string },
	opts: SanitizeOptions
): Promise<string> {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return '[]';
	const { hasOutOfLineKeys } = getTableKeyInfo(table);
	const chunks: string[] = [];
	await table.each((record, cursor) => {
		const row = hasOutOfLineKeys ? { ...record, __primaryKey__: cursor.primaryKey } : record;
		chunks.push(safeJsonStringify(sanitizeValue(row, opts), 2));
	});
	return `[\n${chunks.map((c) => c.split('\n').map((l) => `  ${l}`).join('\n')).join(',\n')}\n]`;
}

async function idbImportRecords(payload: {
	dbName: string;
	tableName: string;
	jsonData: any[];
}) {
	const db = await getDexieInstance(payload.dbName);
	const table = db?.table(payload.tableName);
	if (!table) return;
	const { hasOutOfLineKeys } = getTableKeyInfo(table);
	if (hasOutOfLineKeys) {
		const keys: any[] = [];
		const items = payload.jsonData.map((item) => {
			const { __primaryKey__, ...rest } = item;
			keys.push(__primaryKey__);
			return rest;
		});
		await table.bulkAdd(items, keys);
	} else {
		await table.bulkAdd(payload.jsonData);
	}
}

function getWebStorage(storageType: StorageKind): Storage {
	return storageType === 'Local storage' ? window.localStorage : window.sessionStorage;
}

function parseStorageValue(rawValue: string): unknown {
	let parsed: unknown;
	try {
		parsed = JSON.parse(rawValue);
	} catch {
		return rawValue;
	}
	if (typeof parsed === 'string') {
		const trimmed = parsed.trim();
		if (
			(trimmed.startsWith('{') && trimmed.endsWith('}')) ||
			(trimmed.startsWith('[') && trimmed.endsWith(']'))
		) {
			try {
				parsed = JSON.parse(trimmed);
			} catch {
				// keep as string
			}
		}
	}
	return parsed;
}

function serializeStorageValue(val: unknown): string {
	return typeof val === 'string' ? val : JSON.stringify(val);
}

function getAllStorageRows(storageType: StorageKind) {
	const storage = getWebStorage(storageType);
	const rows: Array<{ key: string; value: unknown }> = [];
	for (const [key, value] of Object.entries(storage)) {
		rows.push({ key, value: parseStorageValue(String(value)) });
	}
	return rows;
}

function storageLoadRecords(
	payload: {
		storageType: StorageKind;
		sort?: ColumnSort;
		filter?: ColumnFilter;
		pageIndex: number;
		pageSize: number;
		loadCounts: boolean;
	},
	opts: SanitizeOptions
) {
	let rows: Array<Record<string, unknown>> = getAllStorageRows(payload.storageType);
	const { sort, filter, pageIndex, pageSize, loadCounts } = payload;

	if (filter?.id && filter?.value) {
		const filterValue = String(filter.value).toLowerCase();
		rows = rows.filter((row) => {
			const rawVal = row[filter.id];
			const rowValue = typeof rawVal === 'string' ? rawVal : (safeJsonStringify(rawVal, 0) ?? '');
			return rowValue.toLowerCase().includes(filterValue);
		});
	}

	if (sort?.id) {
		rows = rows.sort((a, b) => {
			const valA = a[sort.id];
			const valB = b[sort.id];
			if (valA === valB) return 0;
			if (valA == null) return 1;
			if (valB == null) return -1;
			const rowValueA = typeof valA === 'string' ? valA : (safeJsonStringify(valA, 0) ?? '');
			const rowValueB = typeof valB === 'string' ? valB : (safeJsonStringify(valB, 0) ?? '');
			return sort.desc ? rowValueB.localeCompare(rowValueA) : rowValueA.localeCompare(rowValueB);
		});
	}

	const totalCount = loadCounts ? rows.length : null;
	const start = pageIndex * pageSize;
	const paged = rows.slice(start, start + pageSize);

	return {
		rows: sanitizeValue(paged, opts) as object[],
		totalCount,
		columns: extractColumnsFromRows(paged),
		origin: getCurrentOrigin(),
	};
}

function storageCreateRecord(payload: { storageType: StorageKind; newRow: Record<string, unknown> }) {
	if (!('key' in payload.newRow) || !('value' in payload.newRow)) {
		throw new Error('key and value are required for storage');
	}
	getWebStorage(payload.storageType).setItem(
		String(payload.newRow.key),
		serializeStorageValue(payload.newRow.value)
	);
}

function storageUpdateRecord(payload: {
	storageType: StorageKind;
	existingRow: Record<string, unknown>;
	updatedRow: Record<string, unknown>;
}) {
	if (!('key' in payload.updatedRow) || !('value' in payload.updatedRow)) {
		throw new Error('key and value are required for storage');
	}
	if (!('key' in payload.existingRow) || !('value' in payload.existingRow)) {
		throw new Error('key and value are required for storage');
	}
	const storage = getWebStorage(payload.storageType);
	storage.removeItem(String(payload.existingRow.key));
	storage.setItem(String(payload.updatedRow.key), serializeStorageValue(payload.updatedRow.value));
}

function storageDuplicateRows(payload: {
	storageType: StorageKind;
	rows: Array<{ key?: unknown; value?: unknown }>;
}) {
	const storage = getWebStorage(payload.storageType);
	for (const r of payload.rows) {
		if (r.key !== undefined) {
			const keyStr = typeof r.key === 'string' ? r.key : safeJsonStringify(r.key, 0);
			const newKey = `${keyStr}_copy_${Date.now().toString(36)}`;
			storage.setItem(newKey, serializeStorageValue(r.value));
		}
	}
}

function storageDeleteRecords(payload: {
	storageType: StorageKind;
	selectedRows: Array<Record<string, unknown>>;
}) {
	const storage = getWebStorage(payload.storageType);
	for (const row of payload.selectedRows) {
		if ('key' in row) storage.removeItem(String(row.key));
	}
}

function storageExportRecords(payload: { storageType: StorageKind }): string {
	const rows = getAllStorageRows(payload.storageType);
	const chunks = rows.map((r) => JSON.stringify(r, null, 2));
	return `[\n${chunks.map((c) => c.split('\n').map((l) => `  ${l}`).join('\n')).join(',\n')}\n]`;
}

function storageImportRecords(payload: { storageType: StorageKind; jsonData: any[] }) {
	const storage = getWebStorage(payload.storageType);
	for (const row of payload.jsonData) {
		if (typeof row !== 'object' || row === null) {
			throw new Error('row must be an object, use a JSON file exported from IDB Studio');
		}
		if (!('key' in row) || !('value' in row)) {
			throw new Error('key and value are required for localStorage/sessionStorage');
		}
		storage.setItem(String(row.key), serializeStorageValue(row.value));
	}
}

export async function handleBridgeAction(
	action: string,
	payload: Record<string, any> = {},
	opts: SanitizeOptions = {}
) {
	switch (action) {
		case 'getOrigin':
			return getCurrentOrigin();
		case 'idb:listDatabases':
			return listDatabases();
		case 'idb:loadRecords':
			return idbLoadRecords(payload as any, opts);
		case 'idb:createRecord':
			return idbCreateRecord(payload as any);
		case 'idb:updateRecord':
			return idbUpdateRecord(payload as any);
		case 'idb:duplicateRows':
			return idbDuplicateRows(payload as any);
		case 'idb:deleteRecords':
			return idbDeleteRecords(payload as any);
		case 'idb:exportRecords':
			return idbExportRecords(payload as any, opts);
		case 'idb:importRecords':
			return idbImportRecords(payload as any);
		case 'storage:loadRecords':
			return storageLoadRecords(payload as any, opts);
		case 'storage:createRecord':
			return storageCreateRecord(payload as any);
		case 'storage:updateRecord':
			return storageUpdateRecord(payload as any);
		case 'storage:duplicateRows':
			return storageDuplicateRows(payload as any);
		case 'storage:deleteRecords':
			return storageDeleteRecords(payload as any);
		case 'storage:exportRecords':
			return storageExportRecords(payload as any);
		case 'storage:importRecords':
			return storageImportRecords(payload as any);
		default:
			throw new Error(`Unknown bridge action: ${action}`);
	}
}
