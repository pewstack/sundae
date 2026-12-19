'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Switch as SwitchPrimitive } from 'radix-ui';

export function Switch(props: React.ComponentProps<typeof SwitchPrimitive.Root>) {
  return (
    <SwitchPrimitive.Root
      {...props}
      data-slot="switch"
      className={cn(
        'relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full bg-input p-0.5 transition-colors after:absolute after:-inset-y-2.5 after:inset-x-0 disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-primary',
        props.className,
      )}
    >
      <SwitchPrimitive.Thumb
        data-slot="switch-thumb"
        className="pointer-events-none size-5 rounded-full bg-card shadow-raised transition-transform data-[state=checked]:translate-x-5"
      />
    </SwitchPrimitive.Root>
  );
}
