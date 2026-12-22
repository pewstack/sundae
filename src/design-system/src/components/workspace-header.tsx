'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { BellIcon, ChevronDownIcon, SearchIcon } from 'lucide-react';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from './button';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from './command';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './dropdown-menu';
import { Popover, PopoverContent, PopoverTrigger } from './popover';
import { SidebarTrigger, useSidebar } from './sidebar';

export function WorkspaceHeader(props: {
  toggleLabel: string;
  brand: React.ReactNode;
  /** Omitted where an area has no tabs, keeping the utilities in their column. */
  navigation?: React.ReactNode;
  utilities: React.ReactNode;
  compactContext?: React.ReactNode;
}) {
  const { isMobile } = useSidebar();
  return (
    <>
      <header
        data-slot="workspace-header"
        className="flex min-h-12 shrink-0 items-center gap-1 px-1 text-secondary-foreground sm:gap-2 sm:px-2 lg:grid lg:grid-cols-[minmax(13rem,1fr)_auto_1fr] print:hidden"
      >
        <div className="flex min-w-0 flex-1 items-center gap-2.5 sm:[&>[data-slot=wordmark]]:shrink-0">
          {isMobile && <SidebarTrigger aria-label={props.toggleLabel} />}
          {props.brand}
        </div>
        {props.navigation ?? <div aria-hidden="true" />}
        <div className="flex items-center justify-end gap-1">{props.utilities}</div>
      </header>
      {props.compactContext && (
        <div
          data-slot="workspace-context"
          className="flex items-center justify-between gap-3 px-3 text-secondary-foreground sm:px-4 lg:hidden print:hidden"
        >
          {props.compactContext}
        </div>
      )}
    </>
  );
}

const organizationClasses =
  'hidden min-h-control min-w-0 items-center gap-1.5 text-label font-medium before:me-1 before:h-[1.25em] before:w-px before:shrink-0 before:bg-primary/25 sm:flex';

export function WorkspaceOrganizationName(props: {
  name: string;
  className?: string;
  onOpen?: () => void;
}) {
  const name = <span className="truncate">{props.name}</span>;
  const className = cn(organizationClasses, props.className);
  if (props.onOpen) {
    return (
      <button
        type="button"
        title={props.name}
        className={cn(className, 'cursor-pointer hover:text-primary')}
        onClick={props.onOpen}
      >
        {name}
      </button>
    );
  }
  return (
    <span className={className} title={props.name}>
      {name}
    </span>
  );
}

export function WorkspaceOrganizationMenu(props: {
  name: string;
  label?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          title={props.name}
          aria-label={props.label}
          className={cn(organizationClasses, 'cursor-pointer hover:text-primary', props.className)}
        >
          <span className="truncate">{props.name}</span>
          <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">{props.children}</DropdownMenuContent>
    </DropdownMenu>
  );
}

/** One entry of the workspace command palette. */
export type WorkspaceCommand = {
  id: string;
  name: string;
  icon?: React.ReactNode;
  /** Query the user typed to reach this entry, so the caller can restore it. */
  onSelect: (query: string) => void;
};

export type WorkspaceCommandGroup = {
  id: string;
  name: string;
  items: readonly WorkspaceCommand[];
};

const subscribeToNothing = () => () => {
  // The platform cannot change while the page is open.
};

// The server does not know which modifier the visitor's keyboard carries.
function useShortcutModifier() {
  return useSyncExternalStore(
    subscribeToNothing,
    () => (navigator.userAgent.includes('Mac') ? '⌘' : 'Ctrl+'),
    () => '',
  );
}

// The palette answers the shortcut from anywhere in the workspace, so the
// listener sits on the window rather than on the trigger.
function useCommandShortcut(setOpen: (open: boolean) => void) {
  useEffect(() => {
    function open(event: KeyboardEvent) {
      if (event.key === 'k' && (event.metaKey || event.ctrlKey) && !event.altKey) {
        event.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener('keydown', open);
    return () => {
      window.removeEventListener('keydown', open);
    };
  }, [setOpen]);
}

export function WorkspaceSearch(props: {
  label: string;
  description: string;
  placeholder: string;
  emptyLabel: string;
  groups: readonly WorkspaceCommandGroup[];
  initialQuery?: string;
}) {
  const [open, setOpen] = useState(props.initialQuery !== undefined);
  const [query, setQuery] = useState(props.initialQuery ?? '');
  const modifier = useShortcutModifier();
  useCommandShortcut(setOpen);

  function close() {
    setOpen(false);
    setQuery('');
  }

  return (
    <>
      <Button
        size="icon"
        variant="ghost"
        aria-label={props.label}
        aria-keyshortcuts="Meta+K Control+K"
        title={modifier ? `${props.label} (${modifier}K)` : props.label}
        className="text-secondary-foreground"
        onClick={() => {
          setOpen(true);
        }}
      >
        <SearchIcon aria-hidden="true" className="size-4.5 stroke-[1.8]" />
      </Button>
      <CommandDialog
        open={open}
        title={props.label}
        description={props.description}
        onOpenChange={(next) => {
          if (next) {
            setOpen(true);
          } else {
            close();
          }
        }}
      >
        <CommandInput value={query} placeholder={props.placeholder} onValueChange={setQuery} />
        <CommandList>
          <CommandEmpty>{props.emptyLabel}</CommandEmpty>
          {props.groups.map((group) => (
            <CommandGroup key={group.id} heading={group.name}>
              {group.items.map((item) => (
                <CommandItem
                  key={item.id}
                  value={`${item.name} ${group.name}`}
                  onSelect={() => {
                    close();
                    item.onSelect(query);
                  }}
                >
                  {item.icon}
                  <span className="truncate">{item.name}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          ))}
        </CommandList>
      </CommandDialog>
    </>
  );
}

export function WorkspaceNotifications(props: {
  label: string;
  unread?: boolean;
  onOpenChange?: (open: boolean) => void;
  children: React.ReactNode;
}) {
  return (
    <Popover onOpenChange={props.onOpenChange}>
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label={props.label}
          className="relative text-secondary-foreground"
        >
          <BellIcon aria-hidden="true" className="size-4.5 stroke-[1.8]" />
          {props.unread && (
            <span className="absolute start-1/2 top-1/2 size-2 translate-x-0.5 -translate-y-2.5 rounded-full bg-cherry ring-2 ring-workspace" />
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={props.label}>
        {props.children}
      </PopoverContent>
    </Popover>
  );
}

export function WorkspaceAccount(props: {
  label: string;
  avatar: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" className="rounded-full" aria-label={props.label}>
          <span className="flex size-7 overflow-hidden rounded-full border-2 border-sheet ring-1 ring-border [&>[data-slot=avatar]]:size-full">
            {props.avatar}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={props.label}>
        {props.children}
      </PopoverContent>
    </Popover>
  );
}
