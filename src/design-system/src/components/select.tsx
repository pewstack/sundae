'use client';

import { cn } from '@sundae/design-system/lib/utils';
import { CheckIcon, ChevronDownIcon } from 'lucide-react';
import { Select as SelectPrimitive } from 'radix-ui';
import { inputStyles } from './input';
import { useSurfaceAttributes } from './surface';

export function Select(
  props: Omit<React.ComponentProps<typeof SelectPrimitive.Root>, 'children'> & {
    id?: string;
    className?: string;
    placeholder?: React.ReactNode;
    children: React.ReactNode;
    'aria-invalid'?: boolean;
    'aria-describedby'?: string;
    'aria-label'?: string;
  },
) {
  const {
    id,
    className,
    placeholder,
    children,
    'aria-invalid': ariaInvalid,
    'aria-describedby': ariaDescribedBy,
    'aria-label': ariaLabel,
    ...rootProps
  } = props;
  const surface = useSurfaceAttributes();

  return (
    <SelectPrimitive.Root {...rootProps}>
      <SelectPrimitive.Trigger
        id={id}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-label={ariaLabel}
        data-slot="select-trigger"
        className={cn(
          inputStyles,
          'flex cursor-pointer items-center justify-between gap-2 [&>span]:truncate',
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDownIcon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          collisionPadding={12}
          {...surface}
          data-slot="select-content"
          className="z-50 max-h-(--radix-select-content-available-height) min-w-(--radix-select-trigger-width) overflow-y-auto rounded-md border border-border bg-popover p-1 text-body-sm wrap-anywhere text-popover-foreground shadow-floating"
        >
          <SelectPrimitive.Viewport>{children}</SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}

export function SelectOption(props: React.ComponentProps<typeof SelectPrimitive.Item>) {
  return (
    <SelectPrimitive.Item
      {...props}
      data-slot="select-option"
      className={cn(
        'relative flex min-h-control cursor-pointer items-center gap-2 rounded-sm py-1 pr-8 pl-2 outline-offset-[-2px] select-none data-disabled:pointer-events-none data-disabled:opacity-50 data-highlighted:bg-accent data-highlighted:text-accent-foreground dark:data-highlighted:bg-background',
        props.className,
      )}
    >
      <SelectPrimitive.ItemText>{props.children}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-2 flex items-center">
        <CheckIcon aria-hidden="true" className="size-4" />
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  );
}
