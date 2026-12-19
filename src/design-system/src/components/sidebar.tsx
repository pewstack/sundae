'use client';

import { cn } from '@sundae/design-system/lib/utils';
import {
  ChevronRightIcon,
  MenuIcon,
  PanelLeftCloseIcon,
  PanelLeftOpenIcon,
  XIcon,
} from 'lucide-react';
import { Collapsible, Dialog as Drawer, Slot } from 'radix-ui';
import { createContext, useContext, useId, useState, useSyncExternalStore } from 'react';
import { Button } from './button';
import { dialogOverlayStyles } from './dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from './dropdown-menu';
import { useSurfaceTheme } from './surface';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './tooltip';

const mobileQuery = '(width < 48rem)';

function isMobileViewport() {
  return window.matchMedia(mobileQuery).matches;
}

function isTextEntry(target: EventTarget) {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, textarea, select'))
  );
}

type SidebarStateProps = {
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
};

function useSidebarState(props: SidebarStateProps) {
  const id = useId();
  const [uncontrolled, setUncontrolled] = useState(props.defaultOpen ?? true);
  const [openMobile, setOpenMobile] = useState(false);
  const open = props.open ?? uncontrolled;

  const isMobile = useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(mobileQuery);
      function onChange() {
        // Never reopen a dismissed drawer when returning from desktop.
        setOpenMobile(false);
        notify();
      }
      media.addEventListener('change', onChange);
      return () => {
        media.removeEventListener('change', onChange);
      };
    },
    isMobileViewport,
    () => false,
  );

  function setOpen(next: boolean) {
    if (props.open === undefined) {
      setUncontrolled(next);
    }
    props.onOpenChange?.(next);
  }

  function toggleSidebar() {
    if (isMobile) {
      setOpenMobile(!openMobile);
    } else {
      setOpen(!open);
    }
  }

  const state: 'expanded' | 'collapsed' = open ? 'expanded' : 'collapsed';
  return { id, state, open, setOpen, isMobile, openMobile, setOpenMobile, toggleSidebar };
}

const SidebarContext = createContext<ReturnType<typeof useSidebarState> | null>(null);

export function useSidebar() {
  const sidebar = useContext(SidebarContext);
  if (!sidebar) {
    throw new Error('Sidebar components require a SidebarProvider.');
  }
  return sidebar;
}

export function SidebarProvider(props: React.ComponentProps<'div'> & SidebarStateProps) {
  const { defaultOpen, open, onOpenChange, className, onKeyDown, ...wrapper } = props;
  const sidebar = useSidebarState({ defaultOpen, open, onOpenChange });

  function handleKeyDown(event: React.KeyboardEvent<HTMLDivElement>) {
    onKeyDown?.(event);
    if (
      event.defaultPrevented ||
      event.repeat ||
      event.altKey ||
      event.shiftKey ||
      !(event.metaKey || event.ctrlKey) ||
      event.key.toLowerCase() !== 'b' ||
      isTextEntry(event.target)
    ) {
      return;
    }
    event.preventDefault();
    // Offcanvas panels and submenus unmount their focused controls when toggled.
    if (
      event.target instanceof Element &&
      event.target.closest('[data-collapsible="offcanvas"], [data-sidebar="submenu"]')
    ) {
      event.currentTarget.querySelector<HTMLButtonElement>('[data-sidebar="trigger"]')?.focus();
    }
    sidebar.toggleSidebar();
  }

  return (
    <SidebarContext value={sidebar}>
      <TooltipProvider delayDuration={250}>
        <Drawer.Root
          open={sidebar.isMobile && sidebar.openMobile}
          onOpenChange={(next) => {
            sidebar.setOpenMobile(next);
          }}
        >
          {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions -- Scope the shortcut to events from focused descendants. */}
          <div
            {...wrapper}
            data-slot="sidebar-wrapper"
            className={cn('flex min-h-dvh w-full', className)}
            onKeyDown={handleKeyDown}
          />
        </Drawer.Root>
      </TooltipProvider>
    </SidebarContext>
  );
}

export function Sidebar(
  props: React.ComponentProps<'nav'> & {
    'aria-label': string;
    closeLabel: string;
    collapsible?: 'icon' | 'offcanvas';
  },
) {
  const { closeLabel, collapsible = 'icon', className, ...navigation } = props;
  const { id, isMobile, state } = useSidebar();
  const theme = useSurfaceTheme();
  const styles =
    'flex min-h-0 flex-col bg-card text-card-foreground dark:bg-background print:hidden';

  if (isMobile) {
    return (
      <Drawer.Portal>
        <Drawer.Overlay
          data-slot="dialog-overlay"
          data-theme={theme}
          className={dialogOverlayStyles}
        />
        <Drawer.Content
          data-slot="sidebar-drawer"
          data-theme={theme}
          aria-describedby={undefined}
          className="fixed inset-y-0 start-0 z-50 flex w-[min(16rem,100%-2.75rem)] flex-col rounded-e-xl bg-card text-card-foreground shadow-overlay dark:bg-background"
        >
          <div className="flex items-center justify-between gap-2 border-b border-border py-1 ps-4 pe-2">
            <Drawer.Title className="text-heading-4 wrap-anywhere text-heading">
              {props['aria-label']}
            </Drawer.Title>
            <Drawer.Close asChild>
              <Button variant="ghost" size="icon" className="size-11" aria-label={closeLabel}>
                <XIcon aria-hidden="true" />
              </Button>
            </Drawer.Close>
          </div>
          <nav
            {...navigation}
            data-slot="sidebar"
            data-state="expanded"
            className={cn(styles, 'flex-1 rounded-ee-xl', className)}
          />
        </Drawer.Content>
      </Drawer.Portal>
    );
  }

  return (
    <nav
      {...navigation}
      id={id}
      data-slot="sidebar"
      data-state={state}
      data-collapsible={collapsible}
      className={cn(
        styles,
        'sticky top-0 max-h-dvh w-52 shrink-0 border-e border-border max-md:hidden',
        collapsible === 'icon'
          ? 'data-[state=collapsed]:w-14 pointer-coarse:data-[state=collapsed]:w-16'
          : 'data-[state=collapsed]:hidden',
        className,
      )}
    />
  );
}

export function SidebarTrigger(props: React.ComponentProps<'button'> & { 'aria-label': string }) {
  const { id, open, isMobile, toggleSidebar } = useSidebar();
  const PanelIcon = open ? PanelLeftCloseIcon : PanelLeftOpenIcon;
  const Icon = isMobile ? MenuIcon : PanelIcon;
  const button = (
    <Button
      variant="ghost"
      size="icon"
      data-sidebar="trigger"
      aria-keyshortcuts="Control+b Meta+b"
      {...props}
      {...(isMobile ? {} : { 'aria-controls': id, 'aria-expanded': open })}
      className={cn('size-8 max-md:size-11', props.className)}
      onClick={(event) => {
        props.onClick?.(event);
        if (!isMobile && !event.defaultPrevented) {
          toggleSidebar();
        }
      }}
    >
      {props.children ?? <Icon className="size-4.5" aria-hidden="true" />}
    </Button>
  );

  return isMobile ? <Drawer.Trigger asChild>{button}</Drawer.Trigger> : button;
}

export function SidebarInset(props: React.ComponentProps<'main'>) {
  return (
    <main {...props} data-slot="sidebar-inset" className={cn('min-w-0 flex-1', props.className)} />
  );
}

export function SidebarHeader(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="sidebar-header"
      className={cn('flex min-h-14 shrink-0 items-center px-4.5', props.className)}
    />
  );
}

export function SidebarContent(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="sidebar-content"
      className={cn(
        'flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto overscroll-contain p-2',
        props.className,
      )}
    />
  );
}

export function SidebarFooter(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="sidebar-footer"
      className={cn('shrink-0 border-t border-border px-3 py-2.5', props.className)}
    />
  );
}

export function SidebarGroup(props: React.ComponentProps<'div'>) {
  return <div {...props} data-slot="sidebar-group" className={cn('grid gap-1', props.className)} />;
}

export function SidebarGroupLabel(props: React.ComponentProps<'div'>) {
  const { isMobile, open } = useSidebar();
  return (
    <div
      {...props}
      data-slot="sidebar-group-label"
      className={cn(
        'px-2.5 text-caption-bold wrap-anywhere text-muted-foreground',
        !isMobile && !open && 'sr-only',
        props.className,
      )}
    />
  );
}

export function SidebarMenu(props: React.ComponentProps<'ul'>) {
  return <ul {...props} data-slot="sidebar-menu" className={cn('grid gap-0.5', props.className)} />;
}

export function SidebarMenuItem(props: React.ComponentProps<'li'>) {
  return <li {...props} data-slot="sidebar-menu-item" className={cn('min-w-0', props.className)} />;
}

type SidebarDestinationProps = React.ComponentProps<'button'> & {
  isActive?: boolean;
} & ({ asChild?: false } | { asChild: true; disabled?: never });

const menuButtonStyles =
  "flex min-h-8.5 w-full cursor-pointer items-center gap-2.5 rounded-sm px-2.5 py-1.5 text-start text-label font-medium wrap-anywhere text-subtle-foreground no-underline hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50 aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-primary max-md:min-h-11 pointer-coarse:min-h-11 [&>svg]:shrink-0 [&>svg]:stroke-[1.75] [&>svg:not([class*='size-'])]:size-4";

export function SidebarMenuButton(props: SidebarDestinationProps & { tooltip?: string }) {
  const { asChild, isActive, tooltip, className, onClick, ...buttonProps } = props;
  const { isMobile, open, setOpenMobile } = useSidebar();
  const collapsed = !isMobile && !open;
  const [tooltipOpen, setTooltipOpen] = useState(false);
  const Component = asChild ? Slot.Root : 'button';

  function handleClick(event: React.MouseEvent<HTMLButtonElement>) {
    onClick?.(event);
    if (
      !isMobile ||
      props['aria-haspopup'] === 'menu' ||
      event.ctrlKey ||
      event.metaKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    // Client routers prevent the browser's default navigation on links.
    if (!event.defaultPrevented || event.currentTarget.matches('a[href]')) {
      setOpenMobile(false);
    }
  }

  const button = (
    <Component
      type={asChild ? undefined : 'button'}
      aria-current={isActive ? 'page' : undefined}
      {...buttonProps}
      data-slot="sidebar-menu-button"
      data-active={isActive}
      className={cn(
        menuButtonStyles,
        collapsed && 'mx-auto size-9 justify-center px-0 pointer-coarse:size-11 [&>span]:sr-only',
        className,
      )}
      onClick={handleClick}
    />
  );

  if (!tooltip) {
    return button;
  }
  return (
    <Tooltip
      open={collapsed && tooltipOpen}
      onOpenChange={(next) => {
        setTooltipOpen(collapsed && next);
      }}
    >
      <TooltipTrigger
        asChild
        onBlur={() => {
          setTooltipOpen(false);
        }}
      >
        {button}
      </TooltipTrigger>
      <TooltipContent side="right">{tooltip}</TooltipContent>
    </Tooltip>
  );
}

type SidebarMenuSubProps = {
  label: string;
  icon: React.ReactNode;
  isActive?: boolean;
  children: React.ReactNode;
};

function SidebarSubDropdown(props: SidebarMenuSubProps) {
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu modal={false} open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <SidebarMenuButton
          data-sidebar="submenu"
          tooltip={props.label}
          className={cn(
            'relative aria-expanded:bg-muted',
            props.isActive && 'bg-accent text-primary',
          )}
        >
          {props.icon}
          <span>{props.label}</span>
          <ChevronRightIcon aria-hidden="true" className="absolute end-0 size-2.5" />
        </SidebarMenuButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        data-sidebar="submenu"
        className="space-y-0.5"
        side="right"
        align="start"
        sideOffset={10}
        onClick={(event) => {
          // Client-side links prevent the click that normally dismisses the Radix menu.
          if (
            event.defaultPrevented &&
            event.target instanceof Element &&
            event.target.closest('a[href]')
          ) {
            setOpen(false);
          }
        }}
      >
        <DropdownMenuLabel>{props.label}</DropdownMenuLabel>
        {props.children}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function SidebarMenuSub(props: SidebarMenuSubProps & SidebarStateProps) {
  const { isMobile, open } = useSidebar();
  if (!isMobile && !open) {
    return <SidebarSubDropdown {...props} />;
  }

  return (
    <Collapsible.Root
      data-sidebar="submenu"
      defaultOpen={props.defaultOpen ?? props.isActive}
      open={props.open}
      onOpenChange={props.onOpenChange}
    >
      <Collapsible.Trigger
        data-slot="sidebar-menu-button"
        className={cn(
          menuButtonStyles,
          'group/sub',
          props.isActive && 'text-primary aria-[expanded=false]:bg-accent',
        )}
      >
        {props.icon}
        <span>{props.label}</span>
        <ChevronRightIcon
          aria-hidden="true"
          className="ms-auto size-3.5 text-muted-foreground transition-transform group-aria-expanded/sub:rotate-90"
        />
      </Collapsible.Trigger>
      <Collapsible.Content asChild data-slot="sidebar-menu-sub">
        <ul aria-label={props.label} className="ms-4.5 grid gap-0.5 border-s border-border ps-1.5">
          {props.children}
        </ul>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

export function SidebarMenuSubItem(props: SidebarDestinationProps) {
  const { isMobile, open } = useSidebar();
  if (isMobile || open) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton
          {...props}
          className={cn('min-h-7.5 py-1 text-caption', props.className)}
        />
      </SidebarMenuItem>
    );
  }

  const { asChild, isActive, className, ...buttonProps } = props;
  const Component = asChild ? Slot.Root : 'button';
  return (
    <DropdownMenuItem
      asChild
      disabled={props.disabled}
      className={cn(
        'min-h-8 w-full py-1 text-start text-caption font-medium no-underline aria-[current=page]:bg-accent aria-[current=page]:font-semibold aria-[current=page]:text-primary pointer-coarse:min-h-11',
        !isActive && 'data-highlighted:bg-muted',
        className,
      )}
    >
      <Component
        type={asChild ? undefined : 'button'}
        aria-current={isActive ? 'page' : undefined}
        {...buttonProps}
      />
    </DropdownMenuItem>
  );
}
