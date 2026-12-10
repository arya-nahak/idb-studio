import ReactJsonViewer, { InteractionProps } from 'react-json-view';
import { state } from '@/state/state';

export function JsonViewer({
	title,
	value,
	onEdit,
	onAdd,
}: Readonly<{
	title: string;
	value: object[] | object;
	onEdit: (props: InteractionProps) => void;
	onAdd?: (props: InteractionProps) => void;
}>) {
	const isDark = state.desktop.theme.value === 'dark';

	return (
		<ReactJsonViewer
			theme={isDark ? 'tomorrow' : 'rjv-default'}
			style={{ fontFamily: 'monospace', backgroundColor: 'transparent' }}
			name={title}
			displayObjectSize
			collapsed={1}
			quotesOnKeys={false}
			enableClipboard={false}
			displayDataTypes={false}
			collapseStringsAfterLength={100}
			groupArraysAfterLength={50}
			src={value}
			onEdit={onEdit}
			onAdd={onAdd}
		/>
	);
}
