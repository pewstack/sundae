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
import { WorkspaceHeader } from './workspace-header';

export function WorkspaceShell(
  props: React.ComponentProps<typeof WorkspaceHeader> & {
    sidebar: React.ReactNode;
    children: React.ReactNode;
    footer?: React.ReactNode;
    defaultOpen?: boolean;
    className?: string;
  },
) {
  return (
    <SidebarProvider
      defaultOpen={props.defaultOpen}
      className={cn(
        'workspace flex-col bg-workspace px-1.5 pb-1.5 md:h-dvh md:px-2 md:pb-2 2xl:px-2.5 2xl:pb-2.5 print:block print:h-auto print:bg-transparent print:p-0',
        props.className,
      )}
    >
      <WorkspaceHeader
        toggleLabel={props.toggleLabel}
        brand={props.brand}
        navigation={props.navigation}
        utilities={props.utilities}
        compactContext={props.compactContext}
      />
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
  mobileContext?: React.ReactNode;
  style?: React.CSSProperties;
  children: React.ReactNode;
}) {
  const { open, isMobile } = useSidebar();
  const expanded = open || isMobile;
  return (
    <Sidebar
      aria-label={props.label}
      closeLabel={props.closeLabel}
      className="group/workspace bg-sidebar 2xl:w-[clamp(15rem,13.125vw,16.375rem)] dark:bg-sidebar"
      style={props.style}
    >
      {isMobile && props.mobileContext}
      <SidebarHeader
        className={expanded ? 'ps-4 pe-2 2xl:min-h-18 2xl:ps-5' : 'justify-center px-0'}
      >
        {expanded && (
          <>
            <span
              aria-hidden="true"
              className="me-2.5 rounded-md bg-accent p-1.5 text-primary 2xl:p-2 [&>svg]:size-4 2xl:[&>svg]:size-5"
            >
              {props.icon}
            </span>
            <span
              className="min-w-0 flex-1 truncate text-heading-3 text-heading"
              title={props.title}
            >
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

export function WorkspacePageHeader(
  props: React.ComponentProps<'header'> & {
    heading?: string;
    badge?: React.ReactNode;
    metadata?: React.ReactNode;
    actions?: React.ReactNode;
  },
) {
  const { heading, badge, metadata, actions, children, className, ...header } = props;

  return (
    <header
      {...header}
      data-slot="workspace-page-header"
      className={cn(
        'flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border py-3 2xl:gap-x-8 @3xl:py-[clamp(0.625rem,4dvh-1.25rem,1.5rem)]',
        className,
      )}
    >
      {heading && (
        <div className="flex max-w-full min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-1 @4xl:flex-none">
          <h1 className="text-heading-1 wrap-anywhere">{heading}</h1>
          {badge}
        </div>
      )}
      {metadata && (
        <div className="order-last flex w-full flex-wrap gap-x-5 gap-y-1 text-body-sm text-subtle-foreground 2xl:gap-x-6 @4xl:order-none @4xl:w-auto @4xl:border-s @4xl:border-border @4xl:ps-5 @6xl:ps-6 [&_svg]:size-[1em] [&_svg]:text-primary">
          {metadata}
        </div>
      )}
      {children}
      {actions && <div className="ms-auto print:hidden">{actions}</div>}
    </header>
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
