import { AppIcon } from '@sundae/design-system/components/app-icon';
import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import { SundaeCup, SundaeWordmark } from '@sundae/design-system/components/wordmark';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { organizationSections, useAppMenu } from './WorkspaceApps';

export function WorkspaceSwitcher(props: ReturnType<typeof useAppMenu>) {
  const t = useTranslations('Stories');
  return (
    <SidebarHeader className="w-full px-1">
      <AppSwitcher
        label={t('switch_apps')}
        brand={
          <SundaeWordmark
            src="./brand/sundae.svg"
            label={t('sidebar_brand')}
            className="h-6 w-auto"
          />
        }
        compactBrand={<SundaeCup src="./brand/sundae.svg" />}
        activeApp={props.active?.id}
        onAppChange={props.onAppChange}
        apps={props.apps.map((app) => ({
          id: app.id,
          name: t(app.name),
          palette: app.accent,
          icon: <AppIcon name={app.icon} />,
        }))}
      />
    </SidebarHeader>
  );
}

export function Workspace(props: {
  defaultOpen: boolean;
  collapsible: 'icon' | 'offcanvas';
  counterEnabled?: boolean;
  canViewUsers?: boolean;
}) {
  const t = useTranslations('Stories');
  const menu = useAppMenu(props);
  const [section, setSection] = useState<(typeof organizationSections)[number]>('general');
  const sections = organizationSections.filter(
    (name) => name !== 'app_users' || props.canViewUsers !== false,
  );
  const current = menu.active?.id === 'organizations' ? section : menu.active?.name;

  function destination(app: (typeof menu.apps)[number]) {
    const active = app.id === menu.active?.id;
    const icon = <AppIcon name={app.icon} />;
    const label = t(app.name);

    if (app.id === 'organizations') {
      return (
        <SidebarMenuSub label={label} icon={icon} isActive={active}>
          {sections.map((name) => (
            <SidebarMenuSubItem
              key={name}
              isActive={current === name}
              onClick={() => {
                menu.onAppChange(app.id);
                setSection(name);
              }}
            >
              {t(name)}
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      );
    }

    return (
      <SidebarMenuButton
        isActive={active}
        tooltip={label}
        onClick={() => {
          menu.onAppChange(app.id);
        }}
      >
        {icon}
        <span>{label}</span>
      </SidebarMenuButton>
    );
  }

  return (
    <Surface data-palette={menu.active?.accent}>
      <SidebarProvider
        defaultOpen={props.defaultOpen}
        className="min-h-0 md:h-80 md:rounded-xl md:border md:border-border"
      >
        <Sidebar
          aria-label={t('sidebar_navigation')}
          closeLabel={t('sidebar_close')}
          collapsible={props.collapsible}
          className="md:rounded-s-xl"
        >
          <WorkspaceSwitcher {...menu} />
          <SidebarContent>
            <SidebarMenu>
              {menu.apps.map((app) => (
                <SidebarMenuItem key={app.id}>{destination(app)}</SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarContent>
        </Sidebar>
        <SidebarInset>
          <header className="flex min-h-12 items-center gap-2 border-b border-border md:px-4">
            <SidebarTrigger aria-label={t('sidebar_toggle')} />
            <h1 className="text-heading-4 text-heading">{current && t(current)}</h1>
          </header>
        </SidebarInset>
      </SidebarProvider>
    </Surface>
  );
}
