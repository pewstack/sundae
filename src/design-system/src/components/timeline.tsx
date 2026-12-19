import { cn } from '@sundae/design-system/lib/utils';

export function Timeline(props: React.ComponentProps<'ol'>) {
  return (
    <ol
      {...props}
      data-slot="timeline"
      className={cn('ms-5 border-s border-dashed border-input', props.className)}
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
        'relative flex min-h-11 items-center gap-3 ps-4 text-body-sm wrap-anywhere before:absolute before:start-0 before:size-2 before:-translate-x-1/2 before:rounded-full before:bg-border [&>time]:shrink-0 [&>time]:text-caption [&>time]:text-muted-foreground',
        highlighted && 'before:bg-primary',
        className,
      )}
    />
  );
}
