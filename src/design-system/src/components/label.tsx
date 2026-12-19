'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Label as LabelPrimitive } from 'radix-ui';

export function Label(props: React.ComponentProps<typeof LabelPrimitive.Root>) {
  return (
    <LabelPrimitive.Root
      {...props}
      data-slot="label"
      className={cn(
        'inline-flex items-center gap-2 has-[[role=checkbox],[role=radio],[role=switch]]:min-h-11 text-caption font-[550] text-secondary-foreground',
        props.className,
      )}
    />
  );
}
