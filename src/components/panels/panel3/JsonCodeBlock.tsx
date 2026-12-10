import { useMemo } from 'preact/hooks';

interface JsonCodeBlockProps {
	json: string;
	editable?: boolean;
	onChange?: (val: string) => void;
}

function renderValueToken(valText: string) {
	const trimmed = valText.trim();
	const hasTrailingComma = trimmed.endsWith(',');
	const core = hasTrailingComma ? trimmed.slice(0, -1) : trimmed;

	let colorClass = 'text-slate-700 dark:text-slate-300';
	if (core.startsWith('"')) {
		colorClass = 'text-amber-700 dark:text-amber-300';
	} else if (core === 'true' || core === 'false' || core === 'null') {
		colorClass = 'font-medium text-indigo-600 dark:text-violet-400';
	} else if (!Number.isNaN(Number(core)) && core.length > 0) {
		colorClass = 'text-purple-600 dark:text-emerald-400';
	}

	return (
		<>
			<span className={colorClass}>{core}</span>
			{hasTrailingComma && <span className="text-slate-400 dark:text-slate-500">,</span>}
		</>
	);
}

function parseJsonKeyValue(trimmed: string): { keyStr: string; valRest: string } | null {
	if (!trimmed.startsWith('"')) return null;

	let isEscaped = false;
	let endQuoteIdx = -1;

	for (let i = 1; i < trimmed.length; i++) {
		const char = trimmed[i];
		if (isEscaped) {
			isEscaped = false;
		} else if (char === '\\') {
			isEscaped = true;
		} else if (char === '"') {
			endQuoteIdx = i;
			break;
		}
	}

	if (endQuoteIdx === -1) return null;

	const afterKey = trimmed.slice(endQuoteIdx + 1).trimStart();
	if (!afterKey.startsWith(':')) return null;

	return {
		keyStr: trimmed.slice(0, endQuoteIdx + 1),
		valRest: afterKey.slice(1).trimStart(),
	};
}

function highlightJsonLine(line: string): preact.VNode {
	const trimmed = line.trimStart();
	const indentLen = line.length - trimmed.length;
	const indent = line.slice(0, indentLen);

	// Check if this line is a "key": value pair
	const parsedKeyVal = parseJsonKeyValue(trimmed);
	if (parsedKeyVal) {
		return (
			<>
				<span>{indent}</span>
				<span className="font-medium text-sky-700 dark:text-sky-300">{parsedKeyVal.keyStr}</span>
				<span className="text-slate-400 dark:text-slate-500">: </span>
				{renderValueToken(parsedKeyVal.valRest)}
			</>
		);
	}

	return (
		<>
			<span>{indent}</span>
			{renderValueToken(trimmed)}
		</>
	);
}

export function JsonCodeBlock({ json, editable = false, onChange }: Readonly<JsonCodeBlockProps>) {
	const lines = useMemo(() => json.split('\n'), [json]);

	if (editable) {
		return (
			<textarea
				rows={Math.min(20, Math.max(8, lines.length + 1))}
				value={json}
				onChange={(e) => onChange?.((e.target as HTMLTextAreaElement).value)}
				className="w-full rounded-xl border border-slate-200 bg-white p-3 font-mono text-[11px] leading-relaxed text-slate-800 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 dark:border-slate-800 dark:bg-[#090d16] dark:text-slate-100 dark:focus:border-sky-500 dark:focus:ring-sky-500/20"
			/>
		);
	}

	return (
		<div className="overflow-x-auto rounded-xl border border-slate-200/90 bg-slate-50/80 p-3 font-mono text-[11px] leading-relaxed select-text dark:border-slate-800 dark:bg-[#090d16]">
			<table className="w-full border-collapse">
				<tbody>
					{lines.map((line, idx) => (
						<tr key={idx} className="hover:bg-slate-200/40 dark:hover:bg-slate-800/40">
							<td className="w-8 select-none pr-3 text-right font-mono text-slate-300 dark:text-slate-600">
								{idx + 1}
							</td>
							<td className="pl-2 whitespace-pre text-slate-800 font-mono dark:text-slate-200">
								{highlightJsonLine(line)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
