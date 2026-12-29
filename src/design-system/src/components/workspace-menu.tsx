'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { PinIcon, PlusIcon } from 'lucide-react';
import { Button } from './button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { SidebarGroupLabel, SidebarMenu, SidebarMenuButton, SidebarMenuItem } from './sidebar';
import { usePaletteReveal } from './use-palette-reveal';

/**
 * Wraps destinations that cross app palettes, so the next palette is revealed
 * from the click instead of replacing the old one all at once.
 * @param props - Container attributes; each destination inside names where it
 * leads with `data-app-palette`.
 * @returns The destinations, listening for the click that starts the reveal.
 */
export function WorkspaceMenuPalette(props: React.ComponentProps<'div'>) {
  const prepareReveal = usePaletteReveal();
  return (
    <div
      {...props}
      data-slot="workspace-menu-palette"
      className={cn('grid gap-3', props.className)}
      onClickCapture={prepareReveal}
    />
  );
}

export function WorkspaceMenuItem(props: React.ComponentProps<typeof SidebarMenuButton>) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        {...props}
        className={cn(
          "rounded-md text-secondary-foreground [&>svg]:opacity-80 [&>svg:not([class*='size-'])]:size-[1.1em]",
          props.className,
        )}
      />
    </SidebarMenuItem>
  );
}

export function WorkspacePins<Id extends string>(props: {
  label: string;
  editLabel: string;
  options: readonly { id: Id; name: string }[];
  pins: readonly Id[];
  onChange: (pins: readonly Id[]) => void;
  children: React.ReactNode;
}) {
  return (
    <div>
      <div className="mx-2 flex items-center justify-between border-t border-border pt-1 group-data-[state=collapsed]/workspace:justify-center">
        <SidebarGroupLabel className="flex items-center gap-2 px-0 text-label font-semibold text-heading">
          <PinIcon aria-hidden="true" className="size-[1.05em]" />
          {props.label}
        </SidebarGroupLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button size="icon" variant="ghost" aria-label={props.editLabel} className="-mx-1.5">
              <PlusIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {props.options.map((item) => (
              <DropdownMenuCheckboxItem
                key={item.id}
                checked={props.pins.includes(item.id)}
                onCheckedChange={(checked) => {
                  props.onChange(
                    checked
                      ? [...props.pins, item.id]
                      : props.pins.filter((pin) => pin !== item.id),
                  );
                }}
              >
                {item.name}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <SidebarMenu aria-label={props.label}>{props.children}</SidebarMenu>
    </div>
  );
}
