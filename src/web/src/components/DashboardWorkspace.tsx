'use client';

import { organizationsApp } from '@sundae/app-organizations/definition';
import { usersApp } from '@sundae/app-users/definition';
import { useUsersAuth } from '@sundae/app-users/ui';
import { UserAvatar } from '@sundae/app-users/ui/web';
import { AppIcon } from '@sundae/design-system/components/app-icon';
import { AppNavigation } from '@sundae/design-system/components/app-switcher';
import { Button } from '@sundae/design-system/components/button';
import {
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
} from '@sundae/design-system/components/dropdown-menu';
import { PopoverClose } from '@sundae/design-system/components/popover';
import {
  SidebarGroup,
  SidebarGroupLabel,
  SidebarMenu,
} from '@sundae/design-system/components/sidebar';
import { Surface } from '@sundae/design-system/components/surface';
import {
  WorkspaceContent,
  WorkspaceShell,
  WorkspaceSidebar,
  WorkspaceSidebarIllustration,
} from '@sundae/design-system/components/workspace';
import {
  WorkspaceAccount,
  WorkspaceNotifications,
  WorkspaceOrganizationMenu,
  WorkspaceOrganizationName,
  WorkspaceSearch,
} from '@sundae/design-system/components/workspace-header';
import {
  WorkspaceMenuItem,
  WorkspaceMenuPalette,
  WorkspacePins,
} from '@sundae/design-system/components/workspace-menu';
import hillside from '@sundae/first-light/hillside.svg';
import organizationSettings from '@sundae/first-light/organization-settings.svg';
import songs from '@sundae/first-light/songs.svg';
import { BuildingIcon, ChurchIcon, LogOutIcon, Settings2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DashboardMenu } from '@/libs/DashboardMenu';
import type { Destination, WorkspaceApp, WorkspaceSection } from '@/libs/DashboardNavigation';
import { activeDestination, dashboardView, settingsSections } from '@/libs/DashboardNavigation';
import { requestNavigation } from '@/libs/GuardedNavigation';
import { Link, usePathname, useRouter } from '@/libs/I18nNavigation';
import { ChurchSwitch, useChurchSwitch } from './ChurchSwitch';
import { LocaleSwitcher } from './LocaleSwitcher';
import { OrganizationSwitch } from './OrganizationSwitch';
import { DashboardVisits, useDashboardHistory } from './useDashboardHistory';
import { useDashboardPins } from './useDashboardPins';
import { Wordmark } from './Wordmark';

type DashboardUser = { id: string; name: string; email: string; image?: string | null };
type Invitation = { id: string; organizationName: string };

const sidebarIllustrations: Record<string, React.ReactElement> = {
  [organizationsApp.id]: <WorkspaceSidebarIllustration src={organizationSettings.src} />,
  songs: <WorkspaceSidebarIllustration src={songs.src} />,
};

function ChurchMenu(props: { menu: DashboardMenu; className: string }) {
  const t = useTranslations('DashboardLayout');
  const changeChurch = useChurchSwitch();
  const { activeChurchId, activeChurchName, churchGroups, organizationId } = props.menu;
  if (!churchGroups.length) {
    return null;
  }

  const onlyGroup = churchGroups.length === 1 ? churchGroups[0] : undefined;
  const sameOrganization = !organizationId || onlyGroup?.id === organizationId;
  const only =
    sameOrganization && onlyGroup?.churches.length === 1 ? onlyGroup.churches[0] : undefined;
  if (only) {
    return (
      <WorkspaceOrganizationName
        className={props.className}
        name={activeChurchName ?? t('open_church', { name: only.name })}
        onOpen={
          activeChurchId
            ? undefined
            : async () => {
                await changeChurch(only.id);
              }
        }
      />
    );
  }

  const name = activeChurchName ?? t('choose_church');

  return (
    <WorkspaceOrganizationMenu
      name={name}
      label={t('church_menu', { name })}
      className={props.className}
    >
      <DropdownMenuRadioGroup
        aria-label={t('choose_church')}
        value={activeChurchId ?? ''}
        onValueChange={async (id) => {
          if (id !== activeChurchId) {
            await changeChurch(id);
          }
        }}
      >
        {churchGroups.map((group) => (
          <DropdownMenuGroup key={group.id} aria-label={group.name} className="max-w-72">
            <DropdownMenuLabel>{group.name}</DropdownMenuLabel>
            {group.churches.map((church) => (
              <DropdownMenuRadioItem key={church.id} value={church.id}>
                <ChurchIcon aria-hidden="true" />
                {church.name}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuGroup>
        ))}
      </DropdownMenuRadioGroup>
    </WorkspaceOrganizationMenu>
  );
}

function DashboardAccount(props: {
  user: DashboardUser;
  menu: DashboardMenu;
  onSignOut: () => void;
}) {
  const t = useTranslations('DashboardLayout');
  const language = useTranslations('LocaleSwitcher');
  const router = useRouter();
  const { accountPath, churchSettingsPath, settings, organizationRoot, organizationId } =
    props.menu;

  function entry(path: string, icon: React.ReactNode, label: string) {
    return (
      <PopoverClose asChild>
        <Button
          variant="ghost"
          className="justify-start px-2"
          onClick={() => {
            requestNavigation(() => {
              router.push(path);
            });
          }}
        >
          {icon}
          {label}
        </Button>
      </PopoverClose>
    );
  }

  return (
    <WorkspaceAccount label={t('account_menu')} avatar={<UserAvatar user={props.user} />}>
      <div>
        <strong>{props.user.name}</strong>
        <p className="text-subtle-foreground">{props.user.email}</p>
      </div>
      {entry(accountPath, <Settings2Icon aria-hidden="true" />, t('user_profile_link'))}
      {churchSettingsPath &&
        entry(churchSettingsPath, <ChurchIcon aria-hidden="true" />, t('church_settings'))}
      {organizationRoot &&
        entry(settings.path, <BuildingIcon aria-hidden="true" />, t('organization_settings'))}
      {organizationRoot && (
        <div className="flex items-center justify-between gap-2 px-2 text-button-md">
          {t('switch_organization_label')}
          <OrganizationSwitch organizationId={organizationId} />
        </div>
      )}
      <div className="flex items-center justify-between gap-2 px-2 text-button-md">
        {language('change_language')}
        <LocaleSwitcher />
      </div>
      <PopoverClose
        className="flex min-h-control cursor-pointer items-center gap-2 border-t border-border px-2 text-label text-subtle-foreground hover:text-primary"
        onClick={props.onSignOut}
      >
        <LogOutIcon aria-hidden="true" className="size-4" />
        {t('sign_out')}
      </PopoverClose>
    </WorkspaceAccount>
  );
}

function DashboardSearch(props: {
  menu: DashboardMenu;
  initialQuery?: string;
  onNavigate: (path: string, query: string) => void;
  onSignOut: () => void;
}) {
  const t = useTranslations('DashboardLayout');
  const changeChurch = useChurchSwitch();
  const { apps, accountPath, settings, destinations, churchGroups, activeChurchId } = props.menu;
  const ambiguous = churchGroups.length > 1;

  const groups = [
    {
      id: 'apps',
      name: t('search_apps'),
      items: apps.map((item) => ({
        id: item.id,
        name: item.name,
        icon: <AppIcon name={item.icon} />,
        onSelect: (query: string) => {
          props.onNavigate(item.path, query);
        },
      })),
    },
    {
      id: 'pages',
      name: t('search_pages'),
      items: destinations.map((item) => ({
        id: item.id,
        name: item.name,
        icon: <AppIcon name={item.icon} />,
        onSelect: (query: string) => {
          props.onNavigate(item.id, query);
        },
      })),
    },
    {
      id: 'churches',
      name: t('search_churches'),
      items: churchGroups.flatMap((group) =>
        group.churches
          .filter((church) => church.id !== activeChurchId)
          .map((church) => ({
            id: church.id,
            name: ambiguous
              ? t('church_in_organization', { church: church.name, organization: group.name })
              : church.name,
            icon: <ChurchIcon aria-hidden="true" />,
            onSelect: async () => {
              await changeChurch(church.id);
            },
          })),
      ),
    },
    {
      id: 'settings',
      name: t('search_settings'),
      // The account page is its own entry below, next to the other account actions.
      items: settingsSections(settings)
        .filter((item) => item.path !== accountPath)
        .map((item) => ({
          id: item.path,
          name: item.name,
          icon: <AppIcon name={item.icon} />,
          onSelect: (query: string) => {
            props.onNavigate(item.path, query);
          },
        })),
    },
    {
      id: 'account',
      name: t('search_account'),
      items: [
        {
          id: accountPath,
          name: t('account_link'),
          icon: <Settings2Icon aria-hidden="true" />,
          onSelect: (query: string) => {
            props.onNavigate(accountPath, query);
          },
        },
        {
          id: 'sign-out',
          name: t('sign_out'),
          icon: <LogOutIcon aria-hidden="true" />,
          onSelect: props.onSignOut,
        },
      ],
    },
  ];

  return (
    <WorkspaceSearch
      label={t('search_workspace')}
      description={t('search_description')}
      placeholder={t('search_placeholder')}
      emptyLabel={t('no_destinations')}
      initialQuery={props.initialQuery}
      groups={groups.filter((group) => group.items.length)}
    />
  );
}

function DashboardNotifications(props: { invitations: Invitation[] }) {
  const t = useTranslations('DashboardLayout');
  const count = props.invitations.length;
  return (
    <WorkspaceNotifications
      label={count ? t('pending_notifications', { count }) : t('notifications')}
      unread={count > 0}
    >
      <strong>{t('notifications')}</strong>
      {props.invitations.map((invitation) => (
        <Link
          key={invitation.id}
          className="inline-link"
          href={`/accept-invitation/${invitation.id}`}
        >
          {t('invitation', { organization: invitation.organizationName })}
        </Link>
      ))}
      {!count && <p>{t('no_notifications')}</p>}
    </WorkspaceNotifications>
  );
}

function menuItem(item: Destination, active?: Destination, palette?: string) {
  return (
    <WorkspaceMenuItem
      key={item.path}
      asChild
      isActive={item === active}
      tooltip={item.name}
      data-app-palette={palette}
    >
      <Link href={item.path}>
        <AppIcon name={item.icon} />
        <span>{item.name}</span>
      </Link>
    </WorkspaceMenuItem>
  );
}

// Pins address a section by its manifest path, so they survive a slug change.
function usePinnedSections(options: {
  userId: string;
  churchId: string | null;
  appId: string;
  sections: readonly WorkspaceSection[];
}) {
  const t = useTranslations('DashboardLayout');
  const { pins, updatePins } = useDashboardPins(options);
  return {
    menu: {
      label: t('pinned'),
      editLabel: t('edit_pins'),
      options: options.sections.map((item) => ({ id: item.pinId, name: item.name })),
      pins,
      onChange: updatePins,
    },
    selected: options.sections.filter((item) => pins.includes(item.pinId)),
  };
}

function WorkspaceSidebarApp(props: {
  menu: DashboardMenu;
  app: WorkspaceApp;
  pathname: string;
  userId: string;
}) {
  const t = useTranslations('DashboardLayout');
  const { sections } = props.app;
  const visible = sections.filter((item) => item.sidebarGroup !== null);
  const groups = Map.groupBy(visible, (item) => item.sidebarGroup);
  const active = activeDestination(visible, props.pathname);
  const pinned = usePinnedSections({
    userId: props.userId,
    churchId: props.menu.activeChurchId,
    appId: props.app.id,
    sections,
  });

  return (
    <WorkspaceSidebar
      title={props.app.name}
      label={t('sidebar_navigation')}
      closeLabel={t('sidebar_close')}
      toggleLabel={t('sidebar_toggle')}
      icon={<AppIcon name={props.app.icon} />}
      mobileContext={
        <ChurchMenu menu={props.menu} className="mx-4 flex border-b border-border before:hidden" />
      }
      illustration={sidebarIllustrations[props.app.id] ?? hillside.src}
    >
      {sections.length > 1 &&
        Array.from(groups, ([group, items]) => {
          const links = (
            <SidebarMenu key={group ?? props.app.id} aria-label={group ?? props.app.name}>
              {items.map((item) => menuItem(item, active))}
            </SidebarMenu>
          );
          return group ? (
            <SidebarGroup
              key={group}
              className="not-first:border-t not-first:border-border not-first:pt-2"
            >
              <SidebarGroupLabel>{group}</SidebarGroupLabel>
              {links}
            </SidebarGroup>
          ) : (
            links
          );
        })}
      {sections.length > 1 && (
        <WorkspacePins {...pinned.menu}>
          {pinned.selected.map((item) =>
            menuItem(item, activeDestination(sections, props.pathname)),
          )}
        </WorkspacePins>
      )}
    </WorkspaceSidebar>
  );
}

// A church's own settings page is a standalone record view, not a place to
// browse the rest of settings from: it manages one church, picked from the
// list rather than from the active workspace, so it drops the organization's
// groups and pins in favor of that one church's own sections.
function isChurchDetailPath(menu: DashboardMenu, pathname: string) {
  return pathname !== menu.churchesPath && pathname.startsWith(`${menu.churchesPath}/`);
}

// A church with no apps enabled lands on its own root with nothing to show
// there: it still belongs to that one church, not the organization browsing it.
function isActiveChurchPath(menu: DashboardMenu, pathname: string) {
  return Boolean(
    menu.churchRoot && (pathname === menu.churchRoot || pathname.startsWith(`${menu.churchRoot}/`)),
  );
}

function churchIdFromPath(menu: DashboardMenu, pathname: string) {
  const [churchId] = pathname.slice(menu.churchesPath.length + 1).split('/');
  return churchId;
}

function sidebarChurchId(options: {
  menu: DashboardMenu;
  pathname: string;
  management: boolean;
  activeChurch: boolean;
}) {
  if (options.management) {
    return churchIdFromPath(options.menu, options.pathname);
  }
  if (options.activeChurch) {
    return options.menu.activeChurchId;
  }
  return null;
}

function churchNameFromId(menu: DashboardMenu, churchId: string) {
  return menu.churchGroups
    .find((group) => group.id === menu.organizationId)
    ?.churches.find((item) => item.id === churchId)?.name;
}

// `organizationName` is unset only when the viewer has no organization yet,
// which never happens on an organization-area settings page.
function organizationScopeName(options: {
  organizationName: string | null;
  organization: ReturnType<typeof useTranslations<'Organization'>>;
}) {
  return options.organizationName ?? options.organization('name');
}

function churchDetailSections(options: {
  menu: DashboardMenu;
  churchId: string;
  churches: ReturnType<typeof useTranslations<'Churches'>>;
  organization: ReturnType<typeof useTranslations<'Organization'>>;
}) {
  const { churchId } = options;
  const path = `${options.menu.churchesPath}/${churchId}`;
  const sections: WorkspaceSection[] = [
    {
      pinId: `${path}/preferences`,
      path: `${path}/preferences`,
      name: options.organization('general'),
      icon: 'settings',
    },
    { pinId: path, path, name: options.churches('apps_heading'), icon: 'grid' },
    {
      pinId: `${path}/users`,
      path: `${path}/users`,
      name: options.organization('users'),
      icon: 'users',
    },
    {
      pinId: `${path}/permissions`,
      path: `${path}/permissions`,
      name: options.organization('roles_heading'),
      icon: 'shield',
    },
  ];
  return { label: options.churches('name'), sections };
}

// The account page is a personal destination outside the organization: it
// should only offer the account group, not the organization's own sections.
function isAccountPath(menu: DashboardMenu, pathname: string) {
  return pathname === menu.accountPath;
}

function SettingsSidebar(props: { menu: DashboardMenu; pathname: string; userId: string }) {
  const t = useTranslations('DashboardLayout');
  const churches = useTranslations('Churches');
  const organization = useTranslations('Organization');
  const { settings } = props.menu;
  const sections = settingsSections(settings);
  const active = activeDestination(sections, props.pathname);
  const palettes = new Map(
    settings.groups.flatMap((group) =>
      group.sections.map((item) => [item.pinId, group.accent] as const),
    ),
  );
  // Settings span every church, so their pins are not scoped to one.
  const pinned = usePinnedSections({
    userId: props.userId,
    churchId: null,
    appId: settings.id,
    sections,
  });
  const management = isChurchDetailPath(props.menu, props.pathname);
  const account = isAccountPath(props.menu, props.pathname);
  const activeChurch = !management && !account && isActiveChurchPath(props.menu, props.pathname);
  const detail = management || activeChurch;
  // The account group and the organization's own groups never share a page:
  // each is reached through its own entry point (the avatar menu or the
  // workspace switcher), so showing the other here would just be a detour.
  const groups = settings.groups.filter((group) =>
    account ? group.id === usersApp.id : group.id !== usersApp.id,
  );
  const churchId = sidebarChurchId({
    menu: props.menu,
    pathname: props.pathname,
    management,
    activeChurch,
  });
  const churchName = churchId ? churchNameFromId(props.menu, churchId) : undefined;
  const churchGroup =
    detail && churchId
      ? churchDetailSections({ menu: props.menu, churchId, churches, organization })
      : null;
  const churchActive = activeDestination(churchGroup?.sections ?? [], props.pathname);
  // The sidebar names the record it manages, not just "Settings": a church's
  // own settings and the organization's own settings never share a page, so
  // naming the one in view tells them apart.
  const scopeName =
    churchName ??
    (account
      ? null
      : organizationScopeName({ organizationName: props.menu.organizationName, organization }));
  const title = scopeName ? t('settings_title_for', { name: scopeName }) : settings.name;

  return (
    <WorkspaceSidebar
      title={title}
      label={t('sidebar_navigation')}
      closeLabel={t('sidebar_close')}
      toggleLabel={t('sidebar_toggle')}
      icon={<Settings2Icon aria-hidden="true" />}
      illustration={sidebarIllustrations[settings.id] ?? hillside.src}
    >
      {detail && churchGroup && (
        <SidebarGroup>
          {churchName && <SidebarGroupLabel>{churchName}</SidebarGroupLabel>}
          <SidebarMenu aria-label={churchGroup.label}>
            {churchGroup.sections.map((item) => menuItem(item, churchActive))}
          </SidebarMenu>
        </SidebarGroup>
      )}
      {!detail && (
        <WorkspaceMenuPalette>
          {groups.map((group) => (
            <SidebarGroup key={group.id}>
              <SidebarGroupLabel>{group.name}</SidebarGroupLabel>
              <SidebarMenu aria-label={group.name}>
                {group.sections.map((item) => menuItem(item, active, group.accent))}
              </SidebarMenu>
            </SidebarGroup>
          ))}
        </WorkspaceMenuPalette>
      )}
      {!detail && (
        <WorkspaceMenuPalette>
          <WorkspacePins {...pinned.menu}>
            {pinned.selected.map((item) => menuItem(item, active, palettes.get(item.pinId)))}
          </WorkspacePins>
        </WorkspaceMenuPalette>
      )}
    </WorkspaceSidebar>
  );
}

type DashboardWorkspaceProps = {
  user: DashboardUser;
  menu: DashboardMenu;
  invitations: Invitation[];
  children: React.ReactNode;
};

function Workspace(
  props: DashboardWorkspaceProps & { history: ReturnType<typeof useDashboardHistory> },
) {
  const t = useTranslations('DashboardLayout');
  const pathname = usePathname();
  const router = useRouter();
  const auth = useUsersAuth();
  const { history } = props;
  const { apps, settings, accountPath, churchRoot, organizationRoot } = props.menu;
  const view = dashboardView({ apps, pathname });
  const area = view.mode === 'settings' ? settings : view.app;
  const homePath = churchRoot ?? organizationRoot;

  function requestSignOut() {
    requestNavigation(async () => {
      await auth.signOut();
      router.push('/');
      router.refresh();
    });
  }

  // The church/organization switcher stays the same everywhere, workspace or settings.
  const scope = (className: string) => <ChurchMenu menu={props.menu} className={className} />;

  return (
    <Surface data-palette={pathname === accountPath ? usersApp.appearance.accent : area.accent}>
      <ChurchSwitch
        organizationRoot={props.menu.organizationRoot}
        appId={view.mode === 'workspace' ? view.app.id : undefined}
      >
        <WorkspaceShell
          toggleLabel={t('sidebar_toggle')}
          brand={
            <>
              {homePath ? (
                <Link
                  href={homePath}
                  aria-label={t('workspace_home')}
                  className="flex min-h-control min-w-0 items-center sm:shrink-0"
                >
                  <Wordmark className="w-22 min-w-0" />
                </Link>
              ) : (
                <Wordmark className="w-22 min-w-0" />
              )}
              {scope('sm:hidden lg:flex')}
            </>
          }
          compactContext={
            <>
              {scope('flex before:hidden')}
              <span className="max-w-1/2 truncate text-label font-semibold text-heading">
                {area.name}
              </span>
            </>
          }
          navigation={
            view.mode === 'workspace' ? (
              <AppNavigation
                label={t('all_apps')}
                activeApp={view.app.id}
                apps={apps.map((item) => ({
                  id: item.id,
                  name: item.name,
                  icon: <AppIcon name={item.icon} />,
                  palette: item.accent,
                }))}
                shortcuts={view.shortcuts.map((item) => item.id)}
                onAppChange={(id) => {
                  const next = apps.find((item) => item.id === id);
                  if (next) {
                    requestNavigation(() => {
                      router.push(next.path);
                    });
                  }
                }}
              />
            ) : undefined
          }
          utilities={
            <>
              <DashboardSearch
                key={history.route}
                menu={props.menu}
                initialQuery={history.query}
                onSignOut={requestSignOut}
                onNavigate={(path, query) => {
                  requestNavigation(() => {
                    history.saveSearch(query);
                    router.push(path);
                  });
                }}
              />
              <DashboardNotifications invitations={props.invitations} />
              <DashboardAccount user={props.user} menu={props.menu} onSignOut={requestSignOut} />
            </>
          }
          sidebar={
            view.mode === 'settings' ? (
              <SettingsSidebar
                key={settings.id}
                userId={props.user.id}
                menu={props.menu}
                pathname={pathname}
              />
            ) : (
              <WorkspaceSidebarApp
                key={view.app.id}
                userId={props.user.id}
                menu={props.menu}
                app={view.app}
                pathname={pathname}
              />
            )
          }
        >
          <WorkspaceContent {...history.content}>{props.children}</WorkspaceContent>
        </WorkspaceShell>
      </ChurchSwitch>
    </Surface>
  );
}

export function DashboardWorkspace(props: DashboardWorkspaceProps) {
  const history = useDashboardHistory();
  return (
    <DashboardVisits value={history.visits}>
      <Workspace {...props} history={history} />
    </DashboardVisits>
  );
}
