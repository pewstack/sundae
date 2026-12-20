import { cn } from '@sundae/design-system/lib/utils';

export function Empty(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="empty"
      className={cn(
        'flex flex-col items-center gap-1.5 px-3 py-5 text-center text-body-sm text-muted-foreground [&>svg]:size-6 [&>svg]:text-primary',
        props.className,
      )}
    />
  );
}

export function EmptyTitle(props: React.ComponentProps<'h3'>) {
  return (
    <h3
      {...props}
      data-slot="empty-title"
      className={cn('text-heading-3 text-foreground', props.className)}
    >
      {props.children}
    </h3>
  );
}
