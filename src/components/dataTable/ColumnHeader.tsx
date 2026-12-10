import { Column } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ColumnHeaderProps<TData, TValue> extends React.HTMLAttributes<HTMLDivElement> {
	column: Column<TData, TValue>;
	title: string;
}

function renderSortIcon(sortDirection: false | 'asc' | 'desc') {
	if (sortDirection === 'desc') {
		return <ArrowDown className="size-3.5 text-blue-600 dark:text-sky-400" />;
	}
	if (sortDirection === 'asc') {
		return <ArrowUp className="size-3.5 text-blue-600 dark:text-sky-400" />;
	}
	return <ChevronsUpDown className="size-3.5" />;
}

export function ColumnHeader<TData, TValue>({
	column,
	title,
	className,
}: Readonly<ColumnHeaderProps<TData, TValue>>) {
	if (!column.getCanSort()) {
		return (
			<div className={cn('text-xs font-semibold text-slate-700 dark:text-slate-300', className)}>
				{title}
			</div>
		);
	}

	const sortDirection = column.getIsSorted();

	return (
		<button
			type="button"
			className={cn(
				'group flex w-full cursor-pointer items-center justify-between gap-1.5 text-xs font-semibold text-slate-700 transition-colors select-none hover:text-slate-950 dark:text-slate-300 dark:hover:text-white',
				className
			)}
			onClick={() => column.toggleSorting(sortDirection === 'asc')}
		>
			<span className="truncate">{title}</span>
			<span className="shrink-0 text-slate-400 group-hover:text-slate-700 dark:text-slate-500 dark:group-hover:text-slate-200">
				{renderSortIcon(sortDirection)}
			</span>
		</button>
	);
}
