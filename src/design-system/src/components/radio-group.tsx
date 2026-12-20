'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { RadioGroup as RadioGroupPrimitive } from 'radix-ui';

export function RadioGroup(props: React.ComponentProps<typeof RadioGroupPrimitive.Root>) {
  return (
    <RadioGroupPrimitive.Root
      {...props}
      data-slot="radio-group"
      className={cn(
        'grid gap-1 data-[orientation=horizontal]:flex data-[orientation=horizontal]:flex-wrap data-[orientation=horizontal]:gap-x-4',
        props.className,
      )}
    />
  );
}

export function RadioGroupItem(props: React.ComponentProps<typeof RadioGroupPrimitive.Item>) {
  return (
    <RadioGroupPrimitive.Item
      {...props}
      data-slot="radio-group-item"
      className={cn(
        'relative inline-flex size-4 shrink-0 cursor-pointer items-center justify-center rounded-full border border-input bg-card transition-colors after:absolute after:top-1/2 after:left-1/2 after:size-target after:-translate-1/2 disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive data-[state=checked]:border-primary',
        props.className,
      )}
    >
      <RadioGroupPrimitive.Indicator className="size-2 rounded-full bg-primary" />
    </RadioGroupPrimitive.Item>
  );
}
