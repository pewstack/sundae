import { AppNavigation } from '@sundae/design-system/components/app-switcher';
import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { DropdownMenuItem } from '@sundae/design-system/components/dropdown-menu';
import { SidebarMenu } from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import { SundaeWordmark } from '@sundae/design-system/components/wordmark';
import {
  WorkspaceShell,
  WorkspaceSidebar,
  WorkspaceSidebarIllustration,
} from '@sundae/design-system/components/workspace';
import {
  WorkspaceAccount,
  WorkspaceNotifications,
  WorkspaceOrganizationMenu,
  WorkspaceSearch,
} from '@sundae/design-system/components/workspace-header';
import { WorkspaceMenuItem, WorkspacePins } from '@sundae/design-system/components/workspace-menu';
import hillside from '@sundae/first-light/hillside.svg';
import songs from '@sundae/first-light/songs.svg';
import {
  CalendarCheck2Icon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  LayoutTemplateIcon,
  MapPinIcon,
  Music2Icon,
  Settings2Icon,
  UsersRoundIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FictionalNotice } from './FictionalNotice';
import { team } from './Patterns';
import { plannedApps, serviceApp } from './WorkspaceApps';

const destinations = {
  service_plans: CalendarRangeIcon,
  schedule: CalendarCheck2Icon,
  teams: UsersRoundIcon,
  templates: LayoutTemplateIcon,
  locations: MapPinIcon,
  service: CalendarDaysIcon,
  christmas: CalendarDaysIcon,
  worship_team: UsersRoundIcon,
  settings: Settings2Icon,
  app_songs: Music2Icon,
  people: UsersRoundIcon,
};

const pages = {
  services: ['service_plans', 'schedule', 'teams', 'templates', 'locations'],
  songs: ['app_songs'],
  people: ['people'],
} as const;
const pinnable = ['service', 'christmas', 'worship_team'] as const;
const landingPages = { services: 'service', songs: 'app_songs', people: 'people' } as const;

export type PlannerPage = keyof typeof destinations;
type NavigationProps = { page: PlannerPage; onNavigate: (page: PlannerPage) => void };

function Brand(props: Pick<NavigationProps, 'onNavigate'>) {
  const t = useTranslations('Stories');
  return (
    <>
      <SundaeWordmark
        src="./brand/sundae.svg"
        label={t('sidebar_brand')}
        className="w-22 min-w-0 text-wordmark dark:text-on-dark"
      />
      <WorkspaceOrganizationMenu name={t('organization')}>
        <DropdownMenuItem
          onSelect={() => {
            props.onNavigate('settings');
          }}
        >
          {t('settings')}
        </DropdownMenuItem>
      </WorkspaceOrganizationMenu>
    </>
  );
}

function Utilities(props: Pick<NavigationProps, 'onNavigate'>) {
  const t = useTranslations('Stories');
  const [unread, setUnread] = useState(true);
  const [leader] = team;
  const searchable = [...pages.services, ...pinnable, 'app_songs', 'people', 'settings'] as const;
  return (
    <>
      <WorkspaceSearch
        label={t('search_workspace')}
        description={t('search_description')}
        placeholder={t('search_placeholder')}
        emptyLabel={t('no_destinations')}
        groups={[
          {
            id: 'pages',
            name: t('search_pages'),
            items: searchable.map((id) => ({
              id,
              name: t(id),
              onSelect: () => {
                props.onNavigate(id);
              },
            })),
          },
        ]}
      />
      <WorkspaceNotifications
        label={t('alerts')}
        unread={unread}
        onOpenChange={() => {
          setUnread(false);
        }}
      >
        {t('need_reply')}
      </WorkspaceNotifications>
      <WorkspaceAccount
        label={leader.name}
        avatar={
          <Avatar>
            <AvatarImage src={leader.art} alt="" />
          </Avatar>
        }
      >
        <div>
          <strong>{leader.name}</strong>
          <p>
            {t(leader.role)} · {t('organization')}
          </p>
        </div>
        <FictionalNotice />
      </WorkspaceAccount>
    </>
  );
}

function Destination(props: NavigationProps & { id: PlannerPage }) {
  const t = useTranslations('Stories');
  const Icon = destinations[props.id];
  return (
    <WorkspaceMenuItem
      isActive={props.page === props.id}
      tooltip={t(props.id)}
      onClick={() => {
        props.onNavigate(props.id);
      }}
    >
      <Icon aria-hidden="true" />
      <span>{t(props.id)}</span>
    </WorkspaceMenuItem>
  );
}

function PlannerSidebar(props: NavigationProps & { app: (typeof plannedApps)[number] }) {
  const translate = useTranslations();
  const t = useTranslations('Stories');
  const [pins, setPins] = useState<readonly PlannerPage[]>(pinnable);
  const Icon = destinations[landingPages[props.app.id]];
  return (
    <WorkspaceSidebar
      label={t('sidebar_navigation')}
      closeLabel={t('sidebar_close')}
      toggleLabel={t('sidebar_toggle')}
      title={translate(props.app.nameTransKey)}
      icon={<Icon />}
      illustration={
        props.app.id === 'songs' ? <WorkspaceSidebarIllustration src={songs} /> : hillside
      }
    >
      <SidebarMenu>
        {pages[props.app.id].map((id) => (
          <Destination key={id} page={props.page} onNavigate={props.onNavigate} id={id} />
        ))}
      </SidebarMenu>
      <WorkspacePins
        label={t('pinned')}
        editLabel={t('edit_pins')}
        options={pinnable.map((id) => ({ id, name: t(id) }))}
        pins={pins}
        onChange={setPins}
      >
        {pins.map((id) => (
          <Destination key={id} page={props.page} onNavigate={props.onNavigate} id={id} />
        ))}
      </WorkspacePins>
      <SidebarMenu className="mt-auto">
        <Destination {...props} id="settings" />
      </SidebarMenu>
    </WorkspaceSidebar>
  );
}

export function PlannerShell(
  props: NavigationProps & { children: React.ReactNode; footer?: React.ReactNode },
) {
  const t = useTranslations();
  const active = plannedApps.find((app) => landingPages[app.id] === props.page) ?? serviceApp;
  return (
    <Surface data-palette={active.appearance.palette}>
      <WorkspaceShell
        toggleLabel={t('Stories.sidebar_toggle')}
        brand={<Brand onNavigate={props.onNavigate} />}
        footer={props.footer}
        navigation={
          <AppNavigation
            label={t('Stories.all_apps')}
            activeApp={active.id}
            apps={plannedApps.map((app) => {
              const Icon = destinations[landingPages[app.id]];
              return {
                id: app.id,
                name: t(app.nameTransKey),
                icon: <Icon />,
                palette: app.appearance.palette,
              };
            })}
            shortcuts={['services', 'songs', 'people']}
            onAppChange={(id) => {
              props.onNavigate(landingPages[id]);
            }}
          />
        }
        utilities={<Utilities onNavigate={props.onNavigate} />}
        sidebar={<PlannerSidebar app={active} page={props.page} onNavigate={props.onNavigate} />}
      >
        {props.children}
      </WorkspaceShell>
    </Surface>
  );
}
