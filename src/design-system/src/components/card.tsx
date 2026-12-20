import { cn } from '@sundae/design-system/lib/utils';

export function Card(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card"
      className={cn(
        'flex min-w-0 flex-col gap-3 text-body-sm text-card-foreground',
        props.className,
      )}
    />
  );
}

export function CardHeader(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card-header"
      className={cn(
        'grid min-h-8 items-center gap-x-2 gap-y-0.5 has-data-[slot=card-action]:grid-cols-[1fr_auto]',
        props.className,
      )}
    />
  );
}

export function CardTitle(props: React.ComponentProps<'h2'>) {
  return (
    <h2
      {...props}
      data-slot="card-title"
      className={cn('text-heading-2 wrap-anywhere text-heading', props.className)}
    >
      {props.children}
    </h2>
  );
}

export function CardDescription(props: React.ComponentProps<'p'>) {
  return (
    <p
      {...props}
      data-slot="card-description"
      className={cn('text-body-sm text-muted-foreground', props.className)}
    />
  );
}

export function CardAction(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card-action"
      className={cn('col-start-2 row-span-2 row-start-1 justify-self-end', props.className)}
    />
  );
}

export function CardContent(props: React.ComponentProps<'div'>) {
  return <div {...props} data-slot="card-content" />;
}

export function CardFooter(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="card-footer"
      className={cn('flex flex-wrap items-center gap-2', props.className)}
    />
  );
}
