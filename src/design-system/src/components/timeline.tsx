import { cn } from '@sundae/design-system/lib/utils';

export function Timeline(props: React.ComponentProps<'ol'>) {
  return (
    <ol
      {...props}
      data-slot="timeline"
      className={cn('ms-4 border-s border-dashed border-primary/45', props.className)}
    />
  );
}

export function TimelineItem(props: React.ComponentProps<'li'> & { highlighted?: boolean }) {
  const { highlighted, className, ...itemProps } = props;

  return (
    <li
      {...itemProps}
      data-slot="timeline-item"
      className={cn(
        'relative flex min-h-timeline-row items-center gap-2.5 ps-3.5 pe-1 text-body-sm leading-snug wrap-anywhere before:absolute before:-start-px before:size-2 before:-translate-x-1/2 before:rounded-full before:bg-timeline before:ring-2 before:ring-sheet [&>time]:shrink-0 [&>time]:min-w-[2.65em] [&>time]:text-subtle-foreground',
        highlighted && 'before:bg-primary',
        className,
      )}
    />
  );
}
