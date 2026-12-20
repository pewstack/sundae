import { cn } from '@sundae/design-system/lib/utils';
import type { VariantProps } from 'class-variance-authority';
import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';

export const badgeVariants = cva(
  'inline-flex w-fit max-w-full wrap-anywhere items-center gap-1 rounded-full px-1.5 py-0.5 text-caption-bold leading-4 tracking-normal [&>svg]:size-3',
  {
    variants: {
      variant: {
        default: 'bg-accent text-accent-foreground',
        secondary: 'bg-secondary text-secondary-foreground',
        outline: 'border border-border text-foreground',
        success: 'bg-success-soft text-success',
        published:
          'bg-success-soft px-2 text-published before:size-1.5 before:shrink-0 before:rounded-full before:bg-current',
        info: 'bg-info-soft text-info',
        warning: 'bg-warning-soft text-warning',
        destructive: 'bg-danger-soft text-danger',
      },
    },
    defaultVariants: { variant: 'default' },
  },
);

export function Badge(
  props: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants> & { asChild?: boolean },
) {
  const { asChild, variant = 'default', className, ...badgeProps } = props;
  const Component = asChild ? Slot.Root : 'span';

  return (
    <Component
      data-slot="badge"
      data-variant={variant}
      className={cn(badgeVariants({ variant }), className)}
      {...badgeProps}
    />
  );
}
