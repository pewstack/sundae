'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Tabs as TabsPrimitive } from 'radix-ui';

export function Tabs(props: React.ComponentProps<typeof TabsPrimitive.Root>) {
  return (
    <TabsPrimitive.Root
      {...props}
      data-slot="tabs"
      className={cn('flex gap-4 data-[orientation=horizontal]:flex-col sm:gap-5', props.className)}
    />
  );
}

export function TabsList(props: React.ComponentProps<typeof TabsPrimitive.List>) {
  return (
    <TabsPrimitive.List
      {...props}
      data-slot="tabs-list"
      className={cn('view-tabs w-fit data-[orientation=vertical]:flex-col', props.className)}
    />
  );
}

export function TabsTrigger(props: React.ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      {...props}
      data-slot="tabs-trigger"
      className={cn(
        'view-tab cursor-pointer disabled:cursor-not-allowed disabled:opacity-50',
        props.className,
      )}
    />
  );
}

export function TabsContent(props: React.ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      {...props}
      data-slot="tabs-content"
      className={cn('min-w-0 flex-1', props.className)}
    />
  );
}
