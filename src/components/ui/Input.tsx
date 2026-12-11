import * as React from 'preact/compat';

import { cn } from '@/lib/utils';

/** Shared look for text inputs, selects and textareas. */
export const inputClassName =
	'w-full min-w-0 rounded-md border border-input bg-card px-2.5 text-xs text-foreground outline-none transition-colors placeholder:text-faint hover:border-faint focus:border-ring disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive';

const Input = React.forwardRef<HTMLInputElement, React.ComponentProps<'input'>>(
	({ className, type, ...props }, ref) => {
		return (
			<input
				ref={ref}
				type={type}
				data-slot="input"
				className={cn(inputClassName, 'h-7', className)}
				{...props}
			/>
		);
	}
);

Input.displayName = 'Input';

export { Input };
