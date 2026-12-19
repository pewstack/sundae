import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Badge } from '@sundae/design-system/components/badge';
import { Separator } from '@sundae/design-system/components/separator';
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@sundae/design-system/components/sidebar';
import { useSurfaceTheme } from '@sundae/design-system/components/surface';
import { SundaeCup, SundaeWordmark } from '@sundae/design-system/components/wordmark';
import { SettingsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ServiceForm } from './Controls';
import { Directory } from './Directory';
import { OrderOfService, ServingTeam, SongList, team } from './Patterns';
import type { organization } from './WorkspaceApps';
import { appMenus, appPalette, icons, workspaceNavigation } from './WorkspaceApps';

type Navigation = ReturnType<typeof workspaceNavigation>;
type WorkspaceApp = Navigation['apps'][number] | typeof organization;

export function useNavigationColors(appearance: WorkspaceApp['appearance']) {
  const stage = useSurfaceTheme() === 'stage';
  const palette = appPalette(appearance.accent);
  const colors: React.CSSProperties & Record<'--primary' | '--accent', string> = {
    '--primary': stage ? palette.stage : palette.color,
    '--accent': stage
      ? `color-mix(in srgb, ${palette.color} 20%, var(--color-stage))`
      : palette.soft,
  };
  return colors;
}

function NavigationItem(props: {
  item: Navigation['groups'][number]['items'][number];
  path: string;
  onNavigate: (path: string) => void;
}) {
  const t = useTranslations();
  const entry = props.item;
  const { appearance } = entry.host;
  const colors = useNavigationColors(appearance);
  const [first] = entry.pages;
  if (!first) {
    return null;
  }

  const active = entry.pages.some((page) => page.path === props.path);
  const Icon = first.icon === 'settings' ? SettingsIcon : icons[appearance.icon];
  const icon = <Icon aria-hidden="true" className="text-primary" />;

  const label = t('label' in entry ? entry.label : first.labelTransKey);
  return (
    <SidebarMenuItem style={colors}>
      {entry.pages.length > 1 ? (
        <SidebarMenuSub label={label} icon={icon} isActive={active}>
          {entry.pages.map((page) => (
            <SidebarMenuSubItem
              key={page.id}
              style={colors}
              isActive={props.path === page.path}
              onClick={() => {
                props.onNavigate(page.path);
              }}
            >
              {t(page.labelTransKey)}
            </SidebarMenuSubItem>
          ))}
        </SidebarMenuSub>
      ) : (
        <SidebarMenuButton
          isActive={active}
          tooltip={label}
          onClick={() => {
            props.onNavigate(first.path);
          }}
        >
          {icon}
          <span>{label}</span>
        </SidebarMenuButton>
      )}
    </SidebarMenuItem>
  );
}

export function WorkspaceSwitcher<Id extends string>(props: {
  apps: readonly (Pick<WorkspaceApp, 'nameTransKey' | 'appearance'> & { id: Id })[];
  activeApp: string;
  onAppChange?: (id: Id) => void;
}) {
  const t = useTranslations();
  return (
    <SidebarHeader inert={!props.onAppChange} className="px-1">
      <AppSwitcher
        label={t('Stories.switch_apps')}
        brand={
          <SundaeWordmark
            src="./brand/sundae.svg"
            label={t('Stories.sidebar_brand')}
            className="h-6.5 w-auto"
          />
        }
        compactBrand={<SundaeCup src="./brand/sundae.svg" />}
        activeApp={props.apps.find((app) => app.id === props.activeApp)?.id}
        onAppChange={(id) => {
          props.onAppChange?.(id);
        }}
        apps={props.apps.map((app) => {
          const Icon = icons[app.appearance.icon];
          return {
            id: app.id,
            name: t(app.nameTransKey),
            primaryColor: appPalette(app.appearance.accent).color,
            icon: <Icon />,
          };
        })}
      />
    </SidebarHeader>
  );
}

export function WorkspaceToolbar(props: { children: React.ReactNode; disabled?: boolean }) {
  const t = useTranslations('Stories');
  return (
    <header className="flex min-h-14 items-center gap-2 border-b border-border md:px-4">
      <SidebarTrigger aria-label={t('sidebar_toggle')} disabled={props.disabled} />
      <Separator
        orientation="vertical"
        className="mx-1 h-4 data-[orientation=vertical]:self-center"
      />
      {props.children}
    </header>
  );
}

export function WorkspaceProfile() {
  const { isMobile, open } = useSidebar();
  const t = useTranslations('Stories');
  const [leader] = team;
  return (
    <SidebarFooter className="flex items-center justify-center gap-2.5">
      <Avatar className="size-8">
        <AvatarImage src={leader.art} alt="" />
      </Avatar>
      <div className={isMobile || open ? 'grid flex-1' : 'sr-only'}>
        <span className="text-caption font-medium">{leader.name}</span>
        <span className="text-caption-bold font-normal text-muted-foreground">
          {t(leader.role)}
        </span>
      </div>
    </SidebarFooter>
  );
}

export function Workspace(props: {
  defaultOpen: boolean;
  collapsible: 'icon' | 'offcanvas';
  checkInsEnabled?: boolean;
  canEditServices?: boolean;
}) {
  const [path, setPath] = useState<string>(appMenus.services.path);
  const t = useTranslations('Stories');
  const navigation = workspaceNavigation(props);
  const current =
    navigation.pages.find((page) => page.path === path) ?? appMenus.services.sections[0];
  const service = current.appId === 'services' || current.appId === 'songs';
  return (
    <SidebarProvider
      defaultOpen={props.defaultOpen}
      className="min-h-0 md:h-[clamp(20rem,100dvh-4rem,45rem)] md:rounded-xl md:border md:border-border"
    >
      <Sidebar
        aria-label={t('sidebar_navigation')}
        closeLabel={t('sidebar_close')}
        collapsible={props.collapsible}
        className="md:rounded-s-xl"
      >
        <WorkspaceSwitcher
          apps={navigation.apps}
          activeApp={current.appId}
          onAppChange={(id) => {
            setPath(appMenus[id].path);
          }}
        />
        <SidebarContent>
          {navigation.groups.map((section) => (
            <SidebarGroup key={section.label}>
              <SidebarGroupLabel>{t(section.label)}</SidebarGroupLabel>
              <SidebarMenu aria-label={t(section.label)}>
                {section.items.map((item) =>
                  item.pages[0] ? (
                    <NavigationItem
                      key={item.pages[0].path}
                      item={item}
                      path={current.path}
                      onNavigate={setPath}
                    />
                  ) : null,
                )}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <WorkspaceProfile />
      </Sidebar>
      <SidebarInset className="flex flex-col">
        <WorkspaceToolbar>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <h1 className="text-heading-4 text-heading">
              {service ? t('service') : t('organization')}
            </h1>
            {service && <Badge variant="published">{t('published')}</Badge>}
          </div>
        </WorkspaceToolbar>
        <div key={current.path} className="py-5 md:overflow-y-auto md:p-8">
          {current.id === 'directory' && <Directory />}
          {current.id === 'checkins' && <Directory mode="check-in" />}
          {current.id === 'order' && <OrderOfService />}
          {current.id === 'team' && <ServingTeam />}
          {current.id === 'songs' && <SongList />}
          {current.id === 'settings' && <ServiceForm />}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
