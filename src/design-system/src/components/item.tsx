import { cn } from '@sundae/design-system/lib/utils';

export function ItemGroup(props: React.ComponentProps<'ul'>) {
  return (
    <ul
      {...props}
      data-slot="item-group"
      className={cn('divide-y divide-border', props.className)}
    />
  );
}

export function Item(props: React.ComponentProps<'li'>) {
  return (
    <li
      {...props}
      data-slot="item"
      className={cn(
        'flex flex-wrap items-center gap-x-2.5 gap-y-1 py-1.5 text-body-sm wrap-anywhere',
        props.className,
      )}
    />
  );
}

export function ItemContent(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="item-content"
      className={cn('min-w-0 flex-auto basis-28', props.className)}
    />
  );
}

export function ItemTitle(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="item-title"
      className={cn('text-label leading-tight text-foreground', props.className)}
    />
  );
}

export function ItemDescription(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="item-description"
      className={cn('text-caption leading-tight text-muted-foreground', props.className)}
    />
  );
}

export function ItemActions(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="item-actions"
      className={cn('ms-auto flex flex-wrap items-center gap-1.5', props.className)}
    />
  );
}
