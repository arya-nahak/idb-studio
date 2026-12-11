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

	let colorClass = 'text-syntax-punct';
	if (core.startsWith('"')) {
		colorClass = 'text-syntax-string';
	} else if (core === 'true' || core === 'false' || core === 'null') {
		colorClass = 'text-syntax-literal';
	} else if (!Number.isNaN(Number(core)) && core.length > 0) {
		colorClass = 'text-syntax-number';
	}

	return (
		<>
			<span className={colorClass}>{core}</span>
			{hasTrailingComma && <span className="text-syntax-punct">,</span>}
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
				<span className="text-syntax-key">{parsedKeyVal.keyStr}</span>
				<span className="text-syntax-punct">: </span>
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
				// Preact's JSX types use the DOM name `spellcheck`
				// eslint-disable-next-line react/no-unknown-property
				spellcheck={false}
				wrap="off"
				autoFocus
				value={json}
				onChange={(e) => onChange?.((e.target as HTMLTextAreaElement).value)}
				className="bg-background text-foreground block h-full min-h-full w-full resize-none px-3 py-2 font-mono text-xs leading-5 outline-none focus-visible:outline-none"
			/>
		);
	}

	return (
		<div className="min-w-max py-1.5 font-mono text-xs leading-5 select-text">
			<table className="w-full border-collapse">
				<tbody>
					{lines.map((line, idx) => (
						<tr key={idx} className="hover:bg-accent/50">
							<td className="text-faint w-9 border-r pr-2 text-right align-top tabular-nums select-none">
								{idx + 1}
							</td>
							<td className="text-foreground pr-4 pl-3 whitespace-pre">
								{highlightJsonLine(line)}
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
