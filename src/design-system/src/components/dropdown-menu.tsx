'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, MinusIcon } from 'lucide-react';
import { DropdownMenu as MenuPrimitive } from 'radix-ui';
import { useSurfaceAttributes } from './surface';

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuGroup = MenuPrimitive.Group;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;

export function DropdownMenuContent(props: React.ComponentProps<typeof MenuPrimitive.Content>) {
  const surface = useSurfaceAttributes();

  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        align="end"
        sideOffset={6}
        collisionPadding={12}
        {...surface}
        {...props}
        data-slot="dropdown-menu-content"
        className={cn(
          'z-50 max-h-(--radix-dropdown-menu-content-available-height) max-w-(--radix-dropdown-menu-content-available-width) min-w-44 overflow-y-auto rounded-md border border-border bg-popover p-1 text-body-sm wrap-anywhere text-popover-foreground shadow-floating',
          props.className,
        )}
      />
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuLabel(props: React.ComponentProps<typeof MenuPrimitive.Label>) {
  return (
    <MenuPrimitive.Label
      {...props}
      data-slot="dropdown-menu-label"
      className={cn('px-2 py-1 text-caption-bold text-muted-foreground', props.className)}
    />
  );
}

export function DropdownMenuSeparator(props: React.ComponentProps<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator
      {...props}
      data-slot="dropdown-menu-separator"
      className={cn('my-1 h-px bg-border', props.className)}
    />
  );
}

const itemStyles =
  'flex min-h-control cursor-pointer items-center gap-2 rounded-sm px-2 py-1 outline-offset-[-2px] select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground dark:data-highlighted:bg-background [&_svg]:size-4 [&_svg]:shrink-0';

export function DropdownMenuItem(
  props: React.ComponentProps<typeof MenuPrimitive.Item> & {
    variant?: 'default' | 'destructive';
  },
) {
  const { variant = 'default', className, ...itemProps } = props;

  return (
    <MenuPrimitive.Item
      {...itemProps}
      data-slot="dropdown-menu-item"
      data-variant={variant}
      className={cn(
        itemStyles,
        variant === 'destructive' &&
          'text-destructive data-highlighted:bg-danger-soft data-highlighted:text-destructive',
        className,
      )}
    />
  );
}

function ItemIndicator(props: { indeterminate?: boolean }) {
  const Icon = props.indeterminate ? MinusIcon : CheckIcon;
  return (
    <MenuPrimitive.ItemIndicator className="ms-auto text-primary">
      <Icon aria-hidden="true" />
    </MenuPrimitive.ItemIndicator>
  );
}

export function DropdownMenuCheckboxItem(
  props: React.ComponentProps<typeof MenuPrimitive.CheckboxItem>,
) {
  return (
    <MenuPrimitive.CheckboxItem
      {...props}
      data-slot="dropdown-menu-checkbox-item"
      className={cn(itemStyles, props.className)}
    >
      {props.children}
      <ItemIndicator indeterminate={props.checked === 'indeterminate'} />
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuRadioItem(props: React.ComponentProps<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem
      {...props}
      data-slot="dropdown-menu-radio-item"
      className={cn(itemStyles, props.className)}
    >
      {props.children}
      <ItemIndicator />
    </MenuPrimitive.RadioItem>
  );
}
