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

export function WorkspaceMenuItem(props: React.ComponentProps<typeof SidebarMenuButton>) {
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        {...props}
        className={cn(
          "rounded-md text-secondary-foreground 2xl:min-h-10 2xl:gap-3 2xl:group-data-[state=expanded]/workspace:ps-3.5 [&>svg]:opacity-80 [&>svg:not([class*='size-'])]:size-[1.1em]",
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
      <div className="mx-2 mb-1 flex items-center justify-between border-t border-border pt-2 group-data-[state=collapsed]/workspace:justify-center 2xl:mx-3 2xl:pt-4">
        <SidebarGroupLabel className="flex items-center gap-2.5 px-0 text-label font-semibold text-heading">
          <PinIcon aria-hidden="true" className="size-[1.05em]" />
          {props.label}
        </SidebarGroupLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label={props.editLabel}
              className="-mx-1.5 size-8"
            >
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
