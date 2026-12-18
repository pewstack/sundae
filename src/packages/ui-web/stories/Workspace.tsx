import { AppSwitcher } from '@sundae/ui-web/components/app-switcher';
import { Avatar, AvatarImage } from '@sundae/ui-web/components/avatar';
import { Badge } from '@sundae/ui-web/components/badge';
import { Separator } from '@sundae/ui-web/components/separator';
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
} from '@sundae/ui-web/components/sidebar';
import { SundaeCup, SundaeWordmark } from '@sundae/ui-web/components/wordmark';
import {
  CalendarDaysIcon,
  ClipboardCheckIcon,
  ContactRoundIcon,
  MusicIcon,
  SettingsIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { ServiceForm } from './Controls';
import { Directory } from './Directory';
import { OrderOfService, ServingTeam, SongList, team } from './Patterns';
import { appMenus, workspaceNavigation } from './WorkspaceApps';

const icons = {
  calendar: CalendarDaysIcon,
  'clipboard-check': ClipboardCheckIcon,
  music: MusicIcon,
  users: ContactRoundIcon,
};

const accents = {
  blue: { primaryColor: 'var(--color-app-services)', className: 'text-app-services' },
  emerald: { primaryColor: 'var(--color-app-people)', className: 'text-app-people' },
  orange: { primaryColor: 'var(--color-app-songs)', className: 'text-app-songs' },
  pink: { primaryColor: 'var(--color-app-checkins)', className: 'text-app-checkins' },
};

type Navigation = ReturnType<typeof workspaceNavigation>;

function NavigationItem(props: {
  item: Navigation['groups'][number]['items'][number];
  path: string;
  onNavigate: (path: string) => void;
}) {
  const t = useTranslations();
  const entry = props.item;
  const [first] = entry.pages;
  if (!first) {
    return null;
  }

  const active = entry.pages.some((page) => page.path === props.path);
  const { appearance } = entry.host;
  const settings = first.icon === 'settings';
  const Icon = settings ? SettingsIcon : icons[appearance.icon];
  const color = settings ? 'text-subtle-foreground' : accents[appearance.accent].className;
  const icon = (
    <Icon
      aria-hidden="true"
      className={active ? undefined : `${color} dark:text-muted-foreground`}
    />
  );

  if ('label' in entry && entry.pages.length > 1) {
    return (
      <SidebarMenuSub label={t(entry.label)} icon={icon} isActive={active}>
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
    );
  }
  const label = t('label' in entry ? entry.label : first.labelTransKey);
  return (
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
  );
}

function WorkspaceApps(props: {
  apps: Navigation['apps'];
  activeApp: string;
  onNavigate: (path: string) => void;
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
            className="h-6.5 w-auto"
          />
        }
        compactBrand={<SundaeCup src="./brand/sundae.svg" />}
        activeApp={props.apps.find((app) => app.id === props.activeApp)?.id}
        onAppChange={(id) => {
          props.onNavigate(appMenus[id].path);
        }}
        apps={props.apps.map((app) => {
          const Icon = icons[app.appearance.icon];
          return {
            id: app.id,
            name: t(app.nameTransKey),
            primaryColor: accents[app.appearance.accent].primaryColor,
            icon: <Icon />,
          };
        })}
      />
    </SidebarHeader>
  );
}

function Profile() {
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
      className="min-h-0 md:h-[clamp(20rem,100dvh-4rem,42rem)] md:rounded-xl md:border md:border-border"
    >
      <Sidebar
        aria-label={t('sidebar_navigation')}
        closeLabel={t('sidebar_close')}
        collapsible={props.collapsible}
        className="md:rounded-s-xl"
      >
        <WorkspaceApps apps={navigation.apps} activeApp={current.appId} onNavigate={setPath} />
        <SidebarContent>
          {navigation.groups.map((section) => (
            <SidebarGroup key={section.label}>
              <SidebarGroupLabel>{t(section.label)}</SidebarGroupLabel>
              <SidebarMenu aria-label={t(section.label)}>
                {section.items.map((item) =>
                  item.pages[0] ? (
                    <SidebarMenuItem key={item.pages[0].path}>
                      <NavigationItem item={item} path={current.path} onNavigate={setPath} />
                    </SidebarMenuItem>
                  ) : null,
                )}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </SidebarContent>
        <Profile />
      </Sidebar>
      <SidebarInset className="flex flex-col">
        <header className="flex min-h-14 items-center gap-2 border-b border-border md:px-4">
          <SidebarTrigger aria-label={t('sidebar_toggle')} />
          <Separator
            orientation="vertical"
            className="mx-1 h-4 data-[orientation=vertical]:self-center"
          />
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
            <h1 className="text-heading-4 text-heading">
              {service ? t('service') : t('organization')}
            </h1>
            {service && <Badge variant="published">{t('published')}</Badge>}
          </div>
        </header>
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
