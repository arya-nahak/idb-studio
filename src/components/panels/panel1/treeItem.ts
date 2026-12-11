import { cn } from '@/lib/utils';

/** Row style shared by every entry in the sidebar tree. */
export function treeItemClassName(isSelected = false, className?: string) {
	return cn(
		'group relative flex h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-2 text-left text-xs transition-colors duration-75',
		isSelected
			? 'bg-selected text-foreground shadow-[inset_2px_0_0_var(--primary)]'
			: 'text-muted-foreground hover:bg-accent hover:text-foreground',
		className
	);
}

export function treeIconClassName(isSelected = false) {
	return cn(
		'size-3.5 shrink-0',
		isSelected ? 'text-primary' : 'text-faint group-hover:text-muted-foreground'
	);
}
