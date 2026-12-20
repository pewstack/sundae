'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { Command as CommandPrimitive } from 'cmdk';
import { SearchIcon } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from './dialog';

export function Command(props: React.ComponentProps<typeof CommandPrimitive>) {
  return (
    <CommandPrimitive
      {...props}
      data-slot="command"
      className={cn('flex w-full flex-col overflow-hidden', props.className)}
    />
  );
}

export function CommandDialog(props: {
  title: string;
  description: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="gap-0 overflow-y-hidden p-0 sm:top-[22%] sm:max-w-xl sm:translate-y-0">
        <DialogTitle className="sr-only">{props.title}</DialogTitle>
        <DialogDescription className="sr-only">{props.description}</DialogDescription>
        <Command label={props.title}>{props.children}</Command>
      </DialogContent>
    </Dialog>
  );
}

export function CommandInput(props: React.ComponentProps<typeof CommandPrimitive.Input>) {
  return (
    <div
      data-slot="command-input-wrapper"
      className="flex shrink-0 items-center gap-2 border-b border-border px-3"
    >
      <SearchIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
      <CommandPrimitive.Input
        {...props}
        data-slot="command-input"
        className={cn(
          'min-h-11 w-full min-w-0 bg-transparent text-body-sm outline-hidden placeholder:text-muted-foreground pointer-coarse:text-base',
          props.className,
        )}
      />
    </div>
  );
}

export function CommandList(props: React.ComponentProps<typeof CommandPrimitive.List>) {
  return (
    <CommandPrimitive.List
      {...props}
      data-slot="command-list"
      className={cn('max-h-80 scroll-py-1 overflow-x-hidden overflow-y-auto p-1', props.className)}
    />
  );
}

export function CommandEmpty(props: React.ComponentProps<typeof CommandPrimitive.Empty>) {
  return (
    <CommandPrimitive.Empty
      {...props}
      data-slot="command-empty"
      className={cn('px-2 py-6 text-center text-muted-foreground', props.className)}
    />
  );
}

export function CommandGroup(props: React.ComponentProps<typeof CommandPrimitive.Group>) {
  return (
    <CommandPrimitive.Group
      {...props}
      data-slot="command-group"
      className={cn(
        '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-caption-bold [&_[cmdk-group-heading]]:text-muted-foreground',
        props.className,
      )}
    />
  );
}

export function CommandItem(props: React.ComponentProps<typeof CommandPrimitive.Item>) {
  return (
    <CommandPrimitive.Item
      {...props}
      data-slot="command-item"
      className={cn(
        'flex min-h-control cursor-pointer items-center gap-2 rounded-sm px-2 py-1 select-none data-[disabled=true]:pointer-events-none data-[disabled=true]:opacity-50 data-[selected=true]:bg-accent data-[selected=true]:text-accent-foreground dark:data-[selected=true]:bg-background [&_svg]:size-4 [&_svg]:shrink-0',
        props.className,
      )}
    />
  );
}
