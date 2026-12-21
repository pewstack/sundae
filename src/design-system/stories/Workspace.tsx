import { AppSwitcher } from '@sundae/design-system/components/app-switcher';
import { Button } from '@sundae/design-system/components/button';
import { Progress } from '@sundae/design-system/components/progress';
import {
  Sidebar,
  SidebarContent,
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
} from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import { SundaeCup, SundaeWordmark } from '@sundae/design-system/components/wordmark';
import { SettingsIcon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { DirectorySearch, Publication } from './Controls';
import { team } from './Team';
import { appMenus, icons, workspaceNavigation } from './WorkspaceApps';

type Navigation = ReturnType<typeof workspaceNavigation>;

function NavigationItem(props: {
  item: Navigation['groups'][number]['items'][number];
  path: string;
  onNavigate: (path: string) => void;
}) {
  const t = useTranslations();
  const entry = props.item;
  const { appearance } = entry.host;
  const [first] = entry.pages;
  if (!first) {
    return null;
  }

  const active = entry.pages.some((page) => page.path === props.path);
  const Icon = first.icon === 'settings' ? SettingsIcon : icons[appearance.icon];
  const icon = <Icon aria-hidden="true" className="text-primary" />;

  const label = t('label' in entry ? entry.label : first.labelTransKey);
  return (
    <SidebarMenuItem>
      {entry.pages.length > 1 ? (
        <SidebarMenuSub label={label} icon={icon} isActive={active}>
          {entry.pages.map((page) => (
            <SidebarMenuSubItem
              key={page.id}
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

function WorkspaceSwitcher(props: {
  apps: Navigation['apps'];
  activeApp?: Navigation['apps'][number]['id'];
  onAppChange: (id: Navigation['apps'][number]['id']) => void;
}) {
  const t = useTranslations();
  return (
    <SidebarHeader className="px-1">
      <AppSwitcher
        label={t('Stories.switch_apps')}
        brand={
          <SundaeWordmark
            src="./brand/sundae.svg"
            label={t('Stories.sidebar_brand')}
            className="h-6 w-auto"
          />
        }
        compactBrand={<SundaeCup src="./brand/sundae.svg" />}
        activeApp={props.activeApp}
        onAppChange={props.onAppChange}
        apps={props.apps.map((app) => {
          const Icon = icons[app.appearance.icon];
          return {
            id: app.id,
            name: t(app.nameTransKey),
            palette: app.appearance.accent,
            icon: <Icon />,
          };
        })}
      />
    </SidebarHeader>
  );
}

function TeamFilter() {
  const t = useTranslations('Stories');
  const [acceptedOnly, setAcceptedOnly] = useState(false);
  const responses = acceptedOnly ? team.filter((member) => member.status === 'accepted') : team;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        aria-pressed={acceptedOnly}
        onClick={() => {
          setAcceptedOnly(!acceptedOnly);
        }}
      >
        {t('filter')}
      </Button>
      <output>
        {t(acceptedOnly ? 'accepted' : 'all')} ({responses.length})
      </output>
    </div>
  );
}

export function Workspace(props: {
  defaultOpen: boolean;
  collapsible: 'icon' | 'offcanvas';
  checkInsEnabled?: boolean;
  canEditServices?: boolean;
}) {
  const [path, setPath] = useState<string>(appMenus.services.path);
  const t = useTranslations();
  const navigation = workspaceNavigation(props);
  const current =
    navigation.pages.find((page) => page.path === path) ?? appMenus.services.sections[0];
  const active = navigation.apps.find((app) => app.id === current.appId);
  return (
    <Surface data-palette={active?.appearance.accent}>
      <SidebarProvider
        defaultOpen={props.defaultOpen}
        className="min-h-0 md:h-80 md:rounded-xl md:border md:border-border"
      >
        <Sidebar
          aria-label={t('Stories.sidebar_navigation')}
          closeLabel={t('Stories.sidebar_close')}
          collapsible={props.collapsible}
          className="md:rounded-s-xl"
        >
          <WorkspaceSwitcher
            apps={navigation.apps}
            activeApp={active?.id}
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
        </Sidebar>
        <SidebarInset>
          <header className="flex min-h-12 items-center gap-2 border-b border-border md:px-4">
            <SidebarTrigger aria-label={t('Stories.sidebar_toggle')} />
            <h1 className="text-heading-4 text-heading">{t(current.labelTransKey)}</h1>
          </header>
          <div className="max-w-sm py-4 text-label md:px-4">
            {current.id === 'order' && t('Stories.section_time', { start: '10:00', minutes: 60 })}
            {current.id === 'team' && <TeamFilter />}
            {current.id === 'settings' && <Publication />}
            {current.id === 'songs' && t('Stories.no_songs')}
            {current.id === 'directory' && <DirectorySearch />}
            {current.id === 'checkins' && (
              <div className="flex items-center gap-2">
                <Progress variant="ring" aria-label={t('Stories.checked_in')} value={3} max={5} />
                {t('Stories.progress_count', { count: 3, total: 5 })}
              </div>
            )}
          </div>
        </SidebarInset>
      </SidebarProvider>
    </Surface>
  );
}
