import { AppNavigation } from '@sundae/design-system/components/app-switcher';
import { Avatar, AvatarImage } from '@sundae/design-system/components/avatar';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@sundae/design-system/components/dropdown-menu';
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
} from '@sundae/design-system/components/popover';
import { SearchField } from '@sundae/design-system/components/search-field';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarGroupLabel,
} from '@sundae/design-system/components/sidebar';
import { SundaeWordmark } from '@sundae/design-system/components/wordmark';
import { WorkspaceShell, WorkspaceSidebar } from '@sundae/design-system/components/workspace';
import hillside from '@sundae/first-light/hillside.svg';
import {
  BellIcon,
  CalendarCheck2Icon,
  CalendarDaysIcon,
  CalendarRangeIcon,
  ChevronDownIcon,
  LayoutTemplateIcon,
  MapPinIcon,
  Music2Icon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  Settings2Icon,
  UsersRoundIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { FictionalNotice } from './FictionalNotice';
import { team } from './Patterns';
import { useNavigationColors } from './Workspace';
import { appPalette, plannedApps, serviceApp } from './WorkspaceApps';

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
        className="w-24 min-w-0 text-wordmark 2xl:w-30 dark:text-on-dark"
      />
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            className="hidden min-h-11 min-w-0 cursor-pointer items-center gap-1.5 text-label font-medium before:me-2 before:h-[1.25em] before:w-px before:bg-primary/25 hover:text-primary sm:flex"
          >
            <span className="truncate">{t('organization')}</span>
            <ChevronDownIcon className="size-4 shrink-0" aria-hidden="true" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuItem
            onSelect={() => {
              props.onNavigate('settings');
            }}
          >
            {t('settings')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  );
}

function Utilities(props: Pick<NavigationProps, 'onNavigate'>) {
  const t = useTranslations('Stories');
  const [unread, setUnread] = useState(true);
  const [query, setQuery] = useState('');
  const [leader] = team;
  const matches = [...pages.services, ...pinnable, 'app_songs', 'people', 'settings'] as const;
  const results = matches.filter((id) => t(id).toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <>
      <Popover
        onOpenChange={() => {
          setQuery('');
        }}
      >
        <PopoverTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('search_workspace')}
            className="text-secondary-foreground"
          >
            <SearchIcon aria-hidden="true" className="size-5 stroke-[1.8] 2xl:size-6" />
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end" className="gap-1">
          <SearchField label={t('search_workspace')} value={query} onChange={setQuery} />
          {results.map((id) => (
            <PopoverClose asChild key={id}>
              <Button
                variant="ghost"
                className="justify-start"
                onClick={() => {
                  props.onNavigate(id);
                }}
              >
                {t(id)}
              </Button>
            </PopoverClose>
          ))}
          {!results.length && <p>{t('no_destinations')}</p>}
        </PopoverContent>
      </Popover>
      <Popover
        onOpenChange={() => {
          setUnread(false);
        }}
      >
        <PopoverTrigger asChild>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t('alerts')}
            className="relative text-secondary-foreground"
          >
            <BellIcon aria-hidden="true" className="size-5 stroke-[1.8] 2xl:size-6" />
            {unread && (
              <span className="absolute end-2 top-2 size-2 rounded-full bg-cherry ring-2 ring-workspace" />
            )}
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end">{t('need_reply')}</PopoverContent>
      </Popover>
      <Popover>
        <PopoverTrigger asChild>
          <Button size="icon" variant="ghost" className="rounded-full" aria-label={leader.name}>
            <Avatar className="size-8 border-2 border-sheet ring-1 ring-border 2xl:size-10">
              <AvatarImage src={leader.art} alt="" />
            </Avatar>
          </Button>
        </PopoverTrigger>
        <PopoverContent align="end">
          <div>
            <strong>{leader.name}</strong>
            <p>
              {t(leader.role)} · {t('organization')}
            </p>
          </div>
          <FictionalNotice />
        </PopoverContent>
      </Popover>
    </>
  );
}

function Destination(props: NavigationProps & { id: PlannerPage }) {
  const t = useTranslations('Stories');
  const Icon = destinations[props.id];
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        isActive={props.page === props.id}
        tooltip={t(props.id)}
        className="rounded-md text-secondary-foreground 2xl:min-h-10 2xl:gap-3 2xl:group-data-[state=expanded]/workspace:ps-3.5"
        onClick={() => {
          props.onNavigate(props.id);
        }}
      >
        <Icon aria-hidden="true" className="size-[1.1em] opacity-80" />
        <span>{t(props.id)}</span>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

function PinnedPages(
  props: NavigationProps & {
    pins: readonly PlannerPage[];
    onChange: (pins: readonly PlannerPage[]) => void;
  },
) {
  const t = useTranslations('Stories');
  return (
    <div>
      <div className="mx-2 mb-1 flex items-center justify-between border-t border-border pt-2 group-data-[state=collapsed]/workspace:justify-center 2xl:mx-3 2xl:pt-4">
        <SidebarGroupLabel className="flex items-center gap-2.5 px-0 text-label font-semibold text-heading">
          <PinIcon aria-hidden="true" className="size-[1.05em]" />
          {t('pinned')}
        </SidebarGroupLabel>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              size="icon"
              variant="ghost"
              aria-label={t('edit_pins')}
              className="-mx-1.5 size-8"
            >
              <PlusIcon aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent>
            {pinnable.map((id) => (
              <DropdownMenuCheckboxItem
                key={id}
                checked={props.pins.includes(id)}
                onCheckedChange={(checked) => {
                  props.onChange(
                    checked ? [...props.pins, id] : props.pins.filter((pin) => pin !== id),
                  );
                }}
              >
                {t(id)}
              </DropdownMenuCheckboxItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      <SidebarMenu aria-label={t('pinned')}>
        {props.pins.map((id) => (
          <Destination key={id} page={props.page} onNavigate={props.onNavigate} id={id} />
        ))}
      </SidebarMenu>
    </div>
  );
}

function PlannerSidebar(props: NavigationProps & { app: (typeof plannedApps)[number] }) {
  const translate = useTranslations();
  const t = useTranslations('Stories');
  const [pins, setPins] = useState<readonly PlannerPage[]>(pinnable);
  const colors = useNavigationColors(props.app.appearance);
  const Icon = destinations[landingPages[props.app.id]];
  return (
    <WorkspaceSidebar
      label={t('sidebar_navigation')}
      closeLabel={t('sidebar_close')}
      toggleLabel={t('sidebar_toggle')}
      title={translate(props.app.nameTransKey)}
      icon={<Icon />}
      style={colors}
      illustration={hillside}
    >
      <SidebarMenu>
        {pages[props.app.id].map((id) => (
          <Destination key={id} page={props.page} onNavigate={props.onNavigate} id={id} />
        ))}
      </SidebarMenu>
      <PinnedPages page={props.page} onNavigate={props.onNavigate} pins={pins} onChange={setPins} />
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
              primaryColor: appPalette(app.appearance.accent).color,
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
  );
}
