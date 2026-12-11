import { Column } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react';
import { cn } from '@/lib/utils';

interface ColumnHeaderProps<TData, TValue> extends React.HTMLAttributes<HTMLDivElement> {
	column: Column<TData, TValue>;
	title: string;
}

function renderSortIcon(sortDirection: false | 'asc' | 'desc') {
	if (sortDirection === 'desc') {
		return <ArrowDown className="text-primary size-3" />;
	}
	if (sortDirection === 'asc') {
		return <ArrowUp className="text-primary size-3" />;
	}
	return <ChevronsUpDown className="size-3 opacity-0 transition-opacity group-hover:opacity-100" />;
}

export function ColumnHeader<TData, TValue>({
	column,
	title,
	className,
}: Readonly<ColumnHeaderProps<TData, TValue>>) {
	if (!column.getCanSort()) {
		return (
			<div className={cn('text-muted-foreground truncate text-xs font-medium', className)}>
				{title}
			</div>
		);
	}

	const sortDirection = column.getIsSorted();

	return (
		<button
			type="button"
			className={cn(
				'group text-muted-foreground hover:text-foreground flex w-full cursor-pointer items-center justify-between gap-1.5 text-xs font-medium select-none',
				className
			)}
			onClick={() => column.toggleSorting(sortDirection === 'asc')}
		>
			<span className="truncate">{title}</span>
			<span className="text-faint shrink-0">{renderSortIcon(sortDirection)}</span>
		</button>
	);
}
