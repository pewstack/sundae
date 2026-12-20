'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Label as LabelPrimitive } from 'radix-ui';

export function Label(props: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      {...props}
      data-slot="label"
      className={cn(
        'inline-flex items-center gap-1.5 has-[[role=checkbox],[role=radio],[role=switch]]:min-h-control text-caption font-[550] text-secondary-foreground',
        props.className,
      )}
    />
  );
}
