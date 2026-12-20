import { cn } from '@sundae/design-system/lib/utils';

export function Skeleton(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      aria-hidden="true"
      data-slot="skeleton"
      className={cn('h-3.5 animate-pulse rounded-sm bg-muted dark:bg-border', props.className)}
    />
  );
}
