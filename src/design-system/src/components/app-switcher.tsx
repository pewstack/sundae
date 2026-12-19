'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, ChevronsUpDownIcon } from 'lucide-react';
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

function useBrandColor(color?: string) {
  const stage = useSurfaceTheme() === 'stage';
  return stage && color ? `color-mix(in srgb, ${color} 32%, var(--color-on-dark))` : color;
}

export function AppSwitcher<Id extends string>(props: {
  label: string;
  brand?: React.ReactNode;
  compactBrand?: React.ReactNode;
  apps: readonly { id: Id; name: string; icon: React.ReactNode; primaryColor?: string }[];
  activeApp?: Id;
  onAppChange: (id: Id) => void;
  className?: string;
}) {
  const { isMobile, open, setOpenMobile } = useSidebar();
  const compact = !isMobile && !open;
  const active = props.apps.find((app) => app.id === props.activeApp);
  const brandColor = useBrandColor(active?.primaryColor);
  const compactBrand = compact && (props.compactBrand ?? active?.icon);
  const columns = props.apps.length > 4 ? 3 : 2;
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
              style={{ color: brandColor }}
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
          <DropdownMenuContent
            data-sidebar="submenu"
            align="start"
            side={isMobile ? 'bottom' : 'right'}
            sideOffset={isMobile ? 8 : 12}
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
                  aria-current={app === active || undefined}
                  className="relative flex-col justify-center gap-1.5 rounded-md px-1 py-2.5 text-center text-caption-bold only:col-span-full aria-current:bg-accent aria-current:text-accent-foreground data-highlighted:bg-muted dark:aria-current:bg-primary/10"
                  onSelect={() => {
                    props.onAppChange(app.id);
                    if (isMobile) {
                      setOpenMobile(false);
                    }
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
                  {app === active && (
                    <CheckIcon aria-hidden="true" className="absolute end-2 top-2 text-primary" />
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}
