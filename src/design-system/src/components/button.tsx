import { cn } from '@sundae/design-system/lib/utils';
import type { VariantProps } from 'class-variance-authority';
import { cva } from 'class-variance-authority';
import { Slot } from 'radix-ui';
import { Spinner } from './spinner';

export const buttonVariants = cva(
  "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-sm text-button-md disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none pointer-coarse:min-h-11 pointer-coarse:min-w-11 [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary:
          'bg-secondary text-secondary-foreground hover:bg-control-hover hover:text-accent-foreground',
        outline: 'border border-border bg-card text-card-foreground hover:bg-control-hover',
        destructive: 'bg-destructive text-destructive-foreground hover:bg-destructive/90',
        'destructive-ghost': 'text-destructive hover:bg-danger-soft',
        ghost: 'text-subtle-foreground hover:bg-accent hover:text-accent-foreground',
        stage: 'rounded-full bg-heading text-button-sm text-primary-foreground hover:bg-primary',
        link: 'text-primary underline-offset-4 hover:underline focus-visible:underline',
      },
      size: {
        default: 'min-h-control px-3 py-1.5',
        sm: 'min-h-7 px-2.5 py-1 text-button-sm',
        lg: 'min-h-9 gap-2 px-4 py-2 text-button-lg',
        icon: 'size-control shrink-0',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
);

export function Button(
  props: React.ComponentProps<'button'> &
    VariantProps<typeof buttonVariants> &
    ({ asChild?: false; loading?: boolean } | { asChild: true; loading?: never; disabled?: never }),
) {
  const {
    asChild,
    loading,
    children,
    variant = 'default',
    size = 'default',
    className,
    ...buttonProps
  } = props;
  const Component = asChild ? Slot.Root : 'button';

  return (
    <Component
      data-slot="button"
      data-variant={variant}
      data-size={size}
      type={asChild ? undefined : 'button'}
      className={cn(buttonVariants({ variant, size }), className)}
      {...buttonProps}
      disabled={loading ? true : buttonProps.disabled}
      aria-busy={loading ? true : buttonProps['aria-busy']}
    >
      {loading ? (
        <>
          <Spinner />
          {children}
        </>
      ) : (
        children
      )}
    </Component>
  );
}
