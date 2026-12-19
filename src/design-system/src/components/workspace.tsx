'use client';

import { cn } from '@sundae/design-system/lib/utils';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from './sidebar';

function MobileTrigger(props: { label: string }) {
  const { isMobile } = useSidebar();
  return isMobile ? <SidebarTrigger aria-label={props.label} /> : null;
}

export function WorkspaceShell(props: {
  toggleLabel: string;
  brand: React.ReactNode;
  navigation: React.ReactNode;
  utilities: React.ReactNode;
  sidebar: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  defaultOpen?: boolean;
  className?: string;
}) {
  return (
    <SidebarProvider
      defaultOpen={props.defaultOpen}
      className={cn(
        'workspace flex-col bg-workspace px-1.5 pb-1.5 md:h-dvh md:px-2 md:pb-2 2xl:px-2.5 2xl:pb-2.5 print:block print:h-auto print:bg-transparent print:p-0',
        props.className,
      )}
    >
      <header
        data-slot="workspace-header"
        className="flex min-h-14 shrink-0 items-center gap-1 px-1 text-secondary-foreground sm:gap-3 sm:px-3 lg:grid lg:grid-cols-[1fr_auto_1fr] 2xl:min-h-[clamp(3.5rem,3.45vw,4.3125rem)] 2xl:px-4 print:hidden"
      >
        <div className="flex min-w-0 flex-1 items-center gap-3 2xl:gap-4">
          <MobileTrigger label={props.toggleLabel} />
          {props.brand}
        </div>
        {props.navigation}
        <div className="flex items-center justify-end gap-1 2xl:gap-2">{props.utilities}</div>
      </header>
      <div
        data-slot="workspace-body"
        className="flex min-h-0 flex-1 overflow-clip rounded-lg bg-sheet 2xl:rounded-xl print:block print:overflow-visible"
      >
        {props.sidebar}
        <SidebarInset className="@container flex min-h-0 flex-col px-3 sm:px-5 lg:px-6 2xl:px-[clamp(1.5rem,1.5vw,1.875rem)] print:block print:px-0">
          {props.children}
          {props.footer && (
            <footer className="pt-2 pb-3 md:pb-[clamp(0.75rem,3dvh-0.625rem,1.5rem)]">
              {props.footer}
            </footer>
          )}
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

export function WorkspaceSidebar(props: {
  label: string;
  closeLabel: string;
  toggleLabel: string;
  title: string;
  icon: React.ReactNode;
  illustration?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const { open, isMobile } = useSidebar();
  const expanded = open || isMobile;
  return (
    <Sidebar
      aria-label={props.label}
      closeLabel={props.closeLabel}
      className="group/workspace bg-sidebar md:w-[clamp(13rem,13.125vw,16.375rem)] dark:bg-sidebar"
      style={props.style}
    >
      <SidebarHeader
        className={expanded ? 'gap-2.5 ps-4 pe-2 2xl:min-h-18 2xl:ps-5' : 'justify-center px-0'}
      >
        {expanded && (
          <>
            <span
              aria-hidden="true"
              className="rounded-md bg-accent p-1.5 text-primary 2xl:p-2 [&>svg]:size-4 2xl:[&>svg]:size-5"
            >
              {props.icon}
            </span>
            <span className="flex-1 text-heading-3 wrap-anywhere text-heading 2xl:text-[1.4rem]">
              {props.title}
            </span>
          </>
        )}
        {!isMobile && (
          <SidebarTrigger
            aria-label={props.toggleLabel}
            className="2xl:size-10 2xl:[&_svg]:size-5"
          />
        )}
      </SidebarHeader>
      <SidebarContent className="pt-0 2xl:gap-4.5 2xl:group-data-[state=expanded]/workspace:px-2.5">
        {props.children}
      </SidebarContent>
      {expanded && props.illustration && (
        <div
          aria-hidden="true"
          className="aspect-[256/148] max-h-[17dvh] shrink-0 bg-cover bg-bottom"
          style={{ backgroundImage: `url("${props.illustration}")` }}
        />
      )}
    </Sidebar>
  );
}

export function WorkspaceContent(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="workspace-content"
      className={cn('-mx-1 flex-1 overflow-y-auto px-1 print:overflow-visible', props.className)}
    />
  );
}

export function WorkspacePageHeader(props: React.ComponentProps<'header'>) {
  return (
    <header
      {...props}
      data-slot="workspace-page-header"
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border py-3 2xl:gap-x-8 @3xl:py-[clamp(0.625rem,4dvh-1.25rem,1.5rem)]',
        props.className,
      )}
    />
  );
}

export function WorkspaceColumns(props: React.ComponentProps<'div'>) {
  return (
    <div
      {...props}
      data-slot="workspace-columns"
      className={cn(
        'grid grid-cols-1 items-start gap-y-6 pt-3 md:pt-[clamp(0.5rem,3dvh-1rem,1.25rem)] @2xl:grid-cols-[1.12fr_1fr] @2xl:gap-x-[clamp(1.5rem,2.2vw,2.75rem)]',
        props.className,
      )}
    />
  );
}
