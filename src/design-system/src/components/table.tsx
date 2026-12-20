import { cn } from '@sundae/design-system/lib/utils';

export function Table(props: React.ComponentProps<'table'>) {
  return (
    <div data-slot="table-container" className="w-full overflow-x-auto">
      <table
        {...props}
        data-slot="table"
        className={cn('w-full text-start text-body-sm text-foreground', props.className)}
      />
    </div>
  );
}

export function TableCaption(props: React.ComponentProps<'caption'>) {
  return (
    <caption
      {...props}
      data-slot="table-caption"
      className={cn(
        'caption-bottom px-2.5 pt-2 text-start text-caption text-muted-foreground',
        props.className,
      )}
    />
  );
}

export function TableHeader(props: React.ComponentProps<'thead'>) {
  return (
    <thead
      {...props}
      data-slot="table-header"
      className={cn('border-b border-border', props.className)}
    />
  );
}

export function TableBody(props: React.ComponentProps<'tbody'>) {
  return (
    <tbody
      {...props}
      data-slot="table-body"
      className={cn('divide-y divide-border', props.className)}
    />
  );
}

export function TableFooter(props: React.ComponentProps<'tfoot'>) {
  return (
    <tfoot
      {...props}
      data-slot="table-footer"
      className={cn('border-t border-border bg-muted/50 text-label text-heading', props.className)}
    />
  );
}

export function TableRow(props: React.ComponentProps<'tr'>) {
  return (
    <tr
      {...props}
      data-slot="table-row"
      className={cn(
        'transition-colors in-[tbody]:hover:bg-muted/50 in-[tbody]:focus-within:bg-muted/50 aria-selected:bg-accent data-[state=selected]:bg-accent',
        props.className,
      )}
    />
  );
}

const cellStyles =
  'px-2.5 py-1.5 text-start align-middle has-[>[role=checkbox]]:h-target has-[>[role=checkbox]]:w-control has-[>[role=checkbox]]:text-center [&>[role=checkbox]]:align-middle';

export function TableHead(props: React.ComponentProps<'th'>) {
  return (
    <th
      scope="col"
      {...props}
      data-slot="table-head"
      className={cn(cellStyles, 'text-label text-heading', props.className)}
    />
  );
}

export function TableCell(props: React.ComponentProps<'td'>) {
  return <td {...props} data-slot="table-cell" className={cn(cellStyles, props.className)} />;
}
