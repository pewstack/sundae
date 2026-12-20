'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { ChevronDownIcon } from 'lucide-react';
import { Accordion as AccordionPrimitive } from 'radix-ui';

export const Accordion = AccordionPrimitive.Root;

export function AccordionItem(props: React.ComponentProps<typeof AccordionPrimitive.Item>) {
  return (
    <AccordionPrimitive.Item
      {...props}
      data-slot="accordion-item"
      className={cn('border-b border-border last:border-b-0', props.className)}
    />
  );
}

export function AccordionTrigger(props: React.ComponentProps<typeof AccordionPrimitive.Trigger>) {
  return (
    <AccordionPrimitive.Header>
      <AccordionPrimitive.Trigger
        {...props}
        data-slot="accordion-trigger"
        className={cn(
          'group flex min-h-control w-full cursor-pointer items-center gap-2 py-2 text-start text-label wrap-anywhere hover:text-primary disabled:cursor-not-allowed disabled:opacity-50 data-[state=open]:text-primary',
          props.className,
        )}
      >
        {props.children}
        <ChevronDownIcon
          aria-hidden="true"
          className="ms-auto size-4 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180"
        />
      </AccordionPrimitive.Trigger>
    </AccordionPrimitive.Header>
  );
}

export function AccordionContent(props: React.ComponentProps<typeof AccordionPrimitive.Content>) {
  return (
    <AccordionPrimitive.Content
      {...props}
      data-slot="accordion-content"
      className={cn('pb-2 text-body-sm', props.className)}
    />
  );
}
