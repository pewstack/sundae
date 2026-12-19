import { cn } from '@sundae/design-system/lib/utils';

export function Timeline(props: React.ComponentProps<'ol'>) {
  return (
    <ol
      {...props}
      data-slot="timeline"
      className={cn('ms-4.5 border-s border-dashed border-primary/45 2xl:ms-5.5', props.className)}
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
        'relative flex min-h-timeline-row items-center gap-3 ps-4 pe-1 2xl:gap-4 2xl:ps-5.5 text-body-sm leading-snug wrap-anywhere before:absolute before:-start-px before:size-2 before:-translate-x-1/2 before:rounded-full before:bg-timeline before:ring-2 before:ring-sheet 2xl:before:size-2.5 [&>time]:shrink-0 [&>time]:min-w-[2.65em] [&>time]:text-subtle-foreground',
        highlighted && 'before:bg-primary',
        className,
      )}
    />
  );
}
