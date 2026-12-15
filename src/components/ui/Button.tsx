import * as React from 'preact/compat';
import { Slot } from '@radix-ui/react-slot';
import { cva, type VariantProps } from 'class-variance-authority';

import { cn } from '@/lib/utils';

const buttonVariants = cva(
	"inline-flex shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-md font-medium whitespace-nowrap transition-colors duration-100 select-none outline-none focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring disabled:pointer-events-none disabled:opacity-45 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-3.5",
	{
		variants: {
			variant: {
				default: 'bg-primary text-primary-foreground hover:bg-primary/88',
				destructive: 'bg-destructive text-white hover:bg-destructive/88',
				outline: 'border border-input bg-card text-foreground hover:bg-accent',
				secondary: 'bg-muted text-foreground hover:bg-accent',
				ghost:
					'text-muted-foreground hover:bg-accent hover:text-foreground aria-pressed:bg-accent aria-pressed:text-foreground',
				link: 'text-primary underline-offset-2 hover:underline',
			},
			size: {
				default: 'h-8 px-3 text-[14px]',
				sm: 'h-7 px-2.5 text-xs',
				xs: 'h-6 px-2 text-xs',
				icon: 'size-8',
				'icon-sm': 'size-7',
				'icon-xs': 'size-6',
			},
		},
		defaultVariants: {
			variant: 'default',
			size: 'default',
		},
	}
);

function Button({
	className,
	variant,
	size,
	asChild = false,
	...props
}: React.ComponentProps<'button'> &
	VariantProps<typeof buttonVariants> & {
		asChild?: boolean;
	}) {
	const Comp = asChild ? Slot : 'button';

	return (
		<Comp
			data-slot="button"
			type={asChild ? undefined : (props.type ?? 'button')}
			className={cn(buttonVariants({ variant, size, className }))}
			{...props}
		/>
	);
}

export { Button, buttonVariants };
