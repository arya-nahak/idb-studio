import { state } from '@/state/state';
import { useState, useEffect, useMemo } from 'preact/hooks';
import { X, Copy, Check, Pencil } from 'lucide-react';
import { setRowSelectionRef } from '@/components/dataTable/DataTable';
import { JsonCodeBlock } from '@/components/panels/panel3/JsonCodeBlock';
import { updateRecordDirect } from '@/databases/actions';
import { Button } from '@/components/ui/Button';
import { Tooltip } from '@/components/ui/Tooltip';
import { parseValueForDisplay, safeJsonStringify } from '@/lib/utils';

export { parseValueForDisplay };

function handleClose() {
	setRowSelectionRef.current?.({});
}

export function Panel3() {
	const selectedRows = state.dataTable.selectedRows.value;
	const selectedTable = state.database.table.value;

	const [jsonCopied, setJsonCopied] = useState(false);
	const [isEditing, setIsEditing] = useState(false);
	const [editedJson, setEditedJson] = useState('');
	const [editError, setEditError] = useState('');

	const primaryRecord = selectedRows[0] as Record<string, unknown> | undefined;

	useEffect(() => {
		if (primaryRecord) {
			setEditedJson(safeJsonStringify(parseValueForDisplay(primaryRecord), 2));
			setIsEditing(false);
			setEditError('');
		}
	}, [primaryRecord]);

	const displayRows = useMemo(() => {
		return selectedRows.map((row) => parseValueForDisplay(row));
	}, [selectedRows]);

	const handleCopyAllJson = async () => {
		const textToCopy = safeJsonStringify(displayRows, 2);
		await navigator.clipboard.writeText(textToCopy);
		setJsonCopied(true);
		setTimeout(() => setJsonCopied(false), 1200);
	};

	const handleSaveEdit = async () => {
		if (!primaryRecord) return;
		try {
			const parsed: unknown = JSON.parse(editedJson);
			if (typeof parsed !== 'object' || parsed === null) {
				throw new TypeError('Record must be a JSON object');
			}
			await updateRecordDirect(primaryRecord, parsed);
			setIsEditing(false);
			setEditError('');
		} catch (error: unknown) {
			setEditError(error instanceof Error ? error.message : 'Invalid JSON format');
		}
	};

	if (!selectedTable || selectedRows.length === 0 || !primaryRecord) {
		return (
			<div className="flex h-full flex-col select-none">
				<div className="bg-muted text-muted-foreground flex h-8 shrink-0 items-center border-b px-3 text-xs font-medium">
					Record
				</div>
				<div className="flex flex-1 items-center justify-center p-6 text-center">
					<p className="text-faint text-xs">Select a row to see its JSON</p>
				</div>
			</div>
		);
	}

	const rawJsonDisplay = safeJsonStringify(
		displayRows.length === 1 ? displayRows[0] : displayRows,
		2
	);
	const title = selectedRows.length === 1 ? 'Record' : `${selectedRows.length} records`;

	return (
		<div className="flex h-full flex-col overflow-hidden select-none">
			<div className="bg-muted flex h-8 shrink-0 items-center justify-between gap-2 border-b pr-1 pl-3">
				<span className="text-muted-foreground text-xs font-medium">
					{isEditing ? 'Editing record' : title}
				</span>
				{!isEditing && (
					<div className="flex items-center">
						<Tooltip content={jsonCopied ? 'Copied' : 'Copy JSON'} side="bottom">
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label="Copy JSON"
								onClick={() => void handleCopyAllJson()}
								className={jsonCopied ? 'text-success hover:text-success' : undefined}
							>
								{jsonCopied ? <Check /> : <Copy />}
							</Button>
						</Tooltip>
						<Tooltip content="Edit record" side="bottom">
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label="Edit record"
								onClick={() => setIsEditing(true)}
							>
								<Pencil />
							</Button>
						</Tooltip>
						<Tooltip content="Clear selection" side="bottom">
							<Button
								variant="ghost"
								size="icon-xs"
								aria-label="Clear selection"
								onClick={handleClose}
							>
								<X />
							</Button>
						</Tooltip>
					</div>
				)}
			</div>

			<div className="min-h-0 flex-1 overflow-auto">
				<JsonCodeBlock
					json={isEditing ? editedJson : rawJsonDisplay}
					editable={isEditing}
					onChange={setEditedJson}
				/>
			</div>

			{isEditing && (
				<div className="shrink-0 border-t px-3 py-2">
					{editError && <p className="text-destructive mb-2 font-mono text-xs">{editError}</p>}
					<div className="flex items-center justify-end gap-1.5">
						<Button
							size="sm"
							variant="ghost"
							onClick={() => {
								setIsEditing(false);
								setEditedJson(safeJsonStringify(parseValueForDisplay(primaryRecord), 2));
								setEditError('');
							}}
						>
							Cancel
						</Button>
						<Button size="sm" onClick={() => void handleSaveEdit()}>
							Save
						</Button>
					</div>
				</div>
			)}
		</div>
	);
}
