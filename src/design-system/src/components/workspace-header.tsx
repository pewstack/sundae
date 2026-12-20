'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { BellIcon, ChevronDownIcon, SearchIcon } from 'lucide-react';
import { useState } from 'react';
import { Button } from './button';
import { DropdownMenu, DropdownMenuContent, DropdownMenuTrigger } from './dropdown-menu';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from './popover';
import { SearchField } from './search-field';
import { SidebarTrigger, useSidebar } from './sidebar';

export function WorkspaceHeader(props: {
  toggleLabel: string;
  brand: React.ReactNode;
  navigation: React.ReactNode;
  utilities: React.ReactNode;
  compactContext?: React.ReactNode;
}) {
  const { isMobile } = useSidebar();
  return (
    <>
      <header
        data-slot="workspace-header"
        className="flex min-h-14 shrink-0 items-center gap-1 px-1 text-secondary-foreground sm:gap-3 sm:px-3 lg:grid lg:grid-cols-[minmax(13rem,1fr)_auto_1fr] 2xl:min-h-[clamp(3.5rem,3.45vw,4.3125rem)] 2xl:px-4 print:hidden"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 2xl:gap-4 sm:[&>[data-slot=wordmark]]:shrink-0">
          {isMobile && <SidebarTrigger aria-label={props.toggleLabel} />}
          {props.brand}
        </div>
        {props.navigation}
        <div className="flex items-center justify-end gap-1 2xl:gap-2">{props.utilities}</div>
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
  'hidden min-h-11 min-w-0 items-center gap-1.5 text-label font-medium before:me-2 before:h-[1.25em] before:w-px before:shrink-0 before:bg-primary/25 sm:flex';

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

export function WorkspaceSearch<Id extends string>(props: {
  label: string;
  emptyLabel: string;
  destinations: readonly { id: Id; name: string }[];
  initialQuery?: string;
  onNavigate: (id: Id, query: string) => void;
}) {
  const [query, setQuery] = useState(props.initialQuery ?? '');
  const term = query.trim().toLowerCase();
  const results = props.destinations.filter((item) => item.name.toLowerCase().includes(term));

  return (
    <Popover
      defaultOpen={props.initialQuery !== undefined}
      onOpenChange={() => {
        setQuery('');
      }}
    >
      <PopoverTrigger asChild>
        <Button
          size="icon"
          variant="ghost"
          aria-label={props.label}
          className="text-secondary-foreground"
        >
          <SearchIcon aria-hidden="true" className="size-5 stroke-[1.8] 2xl:size-6" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" aria-label={props.label} className="gap-1">
        <SearchField label={props.label} value={query} onChange={setQuery} />
        {results.map((item) => (
          <PopoverClose asChild key={item.id}>
            <Button
              variant="ghost"
              className="justify-start text-start"
              onClick={() => {
                props.onNavigate(item.id, query);
              }}
            >
              {item.name}
            </Button>
          </PopoverClose>
        ))}
        {!results.length && <output>{props.emptyLabel}</output>}
      </PopoverContent>
    </Popover>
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
          <BellIcon aria-hidden="true" className="size-5 stroke-[1.8] 2xl:size-6" />
          {props.unread && (
            <span className="absolute end-2 top-2 size-2 rounded-full bg-cherry ring-2 ring-workspace" />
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
          <span className="flex size-8 overflow-hidden rounded-full border-2 border-sheet ring-1 ring-border 2xl:size-10 [&>[data-slot=avatar]]:size-full">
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
