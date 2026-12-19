'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, ChevronDownIcon, ChevronsUpDownIcon, LayoutGridIcon } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem, useSidebar } from './sidebar';
import { useSurfaceTheme } from './surface';

// Move by tile or row and leave typeahead, Home and End to Radix.
function moveFocus(event: React.KeyboardEvent<HTMLDivElement>, columns: number) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) {
    return;
  }
  const steps: Record<string, number> = {
    ArrowLeft: -1,
    ArrowRight: 1,
    ArrowUp: -columns,
    ArrowDown: columns,
  };
  const step = steps[event.key];
  if (!step || !(event.target instanceof HTMLElement)) {
    return;
  }
  event.preventDefault();
  const tiles = [...event.currentTarget.children];
  const index = tiles.indexOf(event.target);
  const next = tiles[index + step];
  if (next instanceof HTMLElement) {
    next.focus();
  }
}

function brandColor(stage: boolean, color?: string) {
  return stage && color ? `color-mix(in srgb, ${color} 32%, var(--color-on-dark))` : color;
}

type AppMenuProps<Id extends string> = {
  label: string;
  apps: readonly { id: Id; name: string; icon: React.ReactNode; primaryColor?: string }[];
  activeApp?: Id;
  onAppChange: (id: Id) => void;
  className?: string;
};

function AppMenuContent<Id extends string>(props: AppMenuProps<Id> & { side: 'bottom' | 'right' }) {
  const columns = props.apps.length > 4 ? 3 : 2;
  return (
    <DropdownMenuContent
      data-sidebar="submenu"
      align="start"
      side={props.side}
      sideOffset={props.side === 'right' ? 12 : 8}
      className={cn('rounded-lg p-2', columns === 3 ? 'w-80' : 'w-60')}
    >
      <DropdownMenuLabel className="px-2 pt-1 pb-2">{props.label}</DropdownMenuLabel>
      <DropdownMenuGroup
        className={cn('grid gap-1', columns === 3 ? 'grid-cols-3' : 'grid-cols-2')}
        onKeyDownCapture={(event) => {
          moveFocus(event, columns);
        }}
      >
        {props.apps.map((app) => (
          <DropdownMenuItem
            key={app.id}
            aria-current={app.id === props.activeApp || undefined}
            className="relative flex-col justify-center gap-1.5 rounded-md px-1 py-2.5 text-center text-caption-bold only:col-span-full aria-current:bg-accent aria-current:text-accent-foreground data-highlighted:bg-muted dark:aria-current:bg-primary/10"
            onSelect={() => {
              props.onAppChange(app.id);
            }}
          >
            <span
              aria-hidden="true"
              style={{ color: app.primaryColor }}
              className="text-brand-pine [&_svg]:size-10 [&_svg]:rounded-lg [&_svg]:bg-current/10 [&_svg]:p-2 dark:[&_svg]:bg-canvas"
            >
              {app.icon}
            </span>
            {app.name}
            {app.id === props.activeApp && (
              <CheckIcon aria-hidden="true" className="absolute end-2 top-2 text-primary" />
            )}
          </DropdownMenuItem>
        ))}
      </DropdownMenuGroup>
    </DropdownMenuContent>
  );
}

export function AppSwitcher<Id extends string>(
  props: AppMenuProps<Id> & {
    brand?: React.ReactNode;
    compactBrand?: React.ReactNode;
  },
) {
  const { isMobile, open, setOpenMobile } = useSidebar();
  const compact = !isMobile && !open;
  const active = props.apps.find((app) => app.id === props.activeApp);
  const color = brandColor(useSurfaceTheme() === 'stage', active?.primaryColor);
  const compactBrand = compact && (props.compactBrand ?? active?.icon);
  if (props.apps.length === 0) {
    return null;
  }

  return (
    <SidebarMenu data-sidebar="app-switcher" className={cn('w-full', props.className)}>
      <SidebarMenuItem>
        <DropdownMenu modal={isMobile}>
          <DropdownMenuTrigger asChild>
            <SidebarMenuButton
              tooltip={props.label}
              onFocus={(event) => {
                // Keep the rail tooltip closed when a pointer selection returns focus here.
                if (!event.currentTarget.matches(':focus-visible')) {
                  event.preventDefault();
                }
              }}
              style={{ color }}
              className={cn(
                'min-h-11 w-full gap-2 rounded-md py-1 text-primary aria-expanded:bg-accent',
                !compact && 'ps-3.5 pe-2',
              )}
            >
              {compactBrand}
              <span className="grid min-w-0 flex-1 justify-items-start">
                {active && <span className="sr-only">{props.label}</span>}
                {!compact && props.brand}
                <span className="text-caption-bold text-subtle-foreground">
                  {active?.name ?? props.label}
                </span>
              </span>
              {!compactBrand && (
                <ChevronsUpDownIcon aria-hidden="true" className="size-3.5 text-muted-foreground" />
              )}
            </SidebarMenuButton>
          </DropdownMenuTrigger>
          <AppMenuContent
            {...props}
            side={isMobile ? 'bottom' : 'right'}
            onAppChange={(id) => {
              props.onAppChange(id);
              if (isMobile) {
                setOpenMobile(false);
              }
            }}
          />
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

// Keep the full grid available when the header has no room for shortcuts.
export function AppNavigation<Id extends string>(
  props: AppMenuProps<Id> & { shortcuts: readonly Id[] },
) {
  const stage = useSurfaceTheme() === 'stage';
  if (!props.apps.length) {
    return null;
  }

  return (
    <nav
      data-slot="app-navigation"
      aria-label={props.label}
      className={cn('flex items-center self-stretch lg:pt-3 2xl:pt-4', props.className)}
    >
      {props.shortcuts.map((id) => {
        const app = props.apps.find((entry) => entry.id === id);
        if (!app) {
          return null;
        }
        const color = app.primaryColor;
        return (
          <button
            key={id}
            type="button"
            aria-current={props.activeApp === id ? 'page' : undefined}
            className="relative hidden cursor-pointer items-center gap-2 self-stretch rounded-t-xl px-4 text-label text-subtle-foreground hover:text-primary focus-visible:-outline-offset-4 aria-[current=page]:font-semibold aria-[current=page]:text-primary lg:flex 2xl:gap-2.5 2xl:px-6"
            onClick={() => {
              props.onAppChange(id);
            }}
          >
            <span
              aria-hidden="true"
              className="[&_svg]:size-[1.1em] [&_svg]:stroke-[1.8]"
              style={{ color: brandColor(stage, color) }}
            >
              {app.icon}
            </span>
            {app.name}
          </button>
        );
      })}
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-2 rounded-md text-label hover:text-primary lg:ms-1 lg:pe-3 lg:before:me-2 lg:before:h-[1.2em] lg:before:w-px lg:before:bg-primary/20"
          >
            <LayoutGridIcon className="size-5 stroke-[1.8]" aria-hidden="true" />
            <span className="max-sm:sr-only">{props.label}</span>
            <ChevronDownIcon className="size-4 max-sm:hidden" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <AppMenuContent {...props} side="bottom" />
      </DropdownMenu>
    </nav>
  );
}
