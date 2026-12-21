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
        'flex-col bg-workspace px-1.5 pb-1.5 text-body-sm md:h-dvh print:block print:h-auto print:bg-transparent print:p-0',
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
        className="flex min-h-0 flex-1 overflow-clip rounded-lg bg-sheet print:block print:overflow-visible"
      >
        {props.sidebar}
        <SidebarInset className="@container flex min-h-0 flex-col px-3 sm:px-4 print:block print:px-0">
          {props.children}
          {props.footer && <footer className="py-2">{props.footer}</footer>}
        </SidebarInset>
      </div>
    </SidebarProvider>
  );
}

export function WorkspaceIllustration(props: { src: string; className?: string }) {
  // Mask the tint with the same artwork to preserve the transparent sky.
  const image = `url("${props.src}")`;
  return (
    <div
      aria-hidden="true"
      data-slot="workspace-illustration"
      className={cn(
        'aspect-[256/148] shrink-0 bg-cover bg-bottom mask-cover mask-bottom',
        props.className,
      )}
      style={{ backgroundImage: image, maskImage: image }}
    />
  );
}

export function WorkspaceSidebarIllustration(props: { src: string }) {
  // The SVG's opacity layers shade the active app's primary color.
  return (
    <div
      aria-hidden="true"
      data-slot="sidebar-illustration"
      className="aspect-[256/120] shrink-0 bg-primary mask-cover mask-bottom opacity-45 dark:opacity-30 [@media(height<30rem)]:hidden"
      style={{ maskImage: `url("${props.src}")` }}
    />
  );
}

export function WorkspaceSidebar(props: {
  label: string;
  closeLabel: string;
  toggleLabel: string;
  title: string;
  icon: React.ReactNode;
  illustration?: string | React.ReactElement;
  mobileContext?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { open, isMobile } = useSidebar();
  const expanded = open || isMobile;
  return (
    <Sidebar
      aria-label={props.label}
      closeLabel={props.closeLabel}
      className="group/workspace bg-sidebar dark:bg-sidebar"
    >
      {isMobile && props.mobileContext}
      <SidebarHeader className={expanded ? 'ps-3.5 pe-1.5' : 'justify-center px-0'}>
        {expanded && (
          <>
            <span
              aria-hidden="true"
              className="me-2 rounded-sm bg-accent p-1 text-primary [&>svg]:size-4"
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
        {!isMobile && <SidebarTrigger aria-label={props.toggleLabel} />}
      </SidebarHeader>
      <SidebarContent className="pt-0">{props.children}</SidebarContent>
      {expanded &&
        (typeof props.illustration === 'string' ? (
          <WorkspaceIllustration src={props.illustration} className="max-h-[17dvh]" />
        ) : (
          props.illustration
        ))}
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
        'flex flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border py-2.5',
        className,
      )}
    >
      {heading && (
        <div className="flex max-w-full min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 @4xl:flex-none">
          <h1 className="text-heading-1 wrap-anywhere">{heading}</h1>
          {badge}
        </div>
      )}
      {metadata && (
        <div className="order-last flex w-full flex-wrap gap-x-3 gap-y-1 text-body-sm text-subtle-foreground @4xl:order-none @4xl:w-auto @4xl:border-s @4xl:border-border @4xl:ps-4 [&_svg]:size-[1em] [&_svg]:text-primary">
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
        'grid grid-cols-1 items-start gap-5 pt-2 @2xl:grid-cols-[1.12fr_1fr]',
        props.className,
      )}
    />
  );
}
