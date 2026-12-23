'use client';

import { organizationsApp } from '@sundae/app-organizations/definition';
import { usersApp } from '@sundae/app-users/definition';
import { useUsersAuth } from '@sundae/app-users/ui';
import { SignOutButton, UserAvatar } from '@sundae/app-users/ui/web';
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
import { SidebarMenu } from '@sundae/design-system/components/sidebar';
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
import { WorkspaceMenuItem, WorkspacePins } from '@sundae/design-system/components/workspace-menu';
import hillside from '@sundae/first-light/hillside.svg';
import organizationSettings from '@sundae/first-light/organization-settings.svg';
import songs from '@sundae/first-light/songs.svg';
import { ChurchIcon, LogOutIcon, Settings2Icon } from 'lucide-react';
import { useTranslations } from 'next-intl';
import type { DashboardMenu } from '@/libs/DashboardMenu';
import type { Destination, WorkspaceApp } from '@/libs/DashboardNavigation';
import { activeDestination, dashboardView } from '@/libs/DashboardNavigation';
import { requestNavigation } from '@/libs/GuardedNavigation';
import { Link, usePathname, useRouter } from '@/libs/I18nNavigation';
import { ChurchSwitch, useChurchSwitch } from './ChurchSwitch';
import { LocaleSwitcher } from './LocaleSwitcher';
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

function DashboardAccount(props: { user: DashboardUser; accountPath: string }) {
  const t = useTranslations('DashboardLayout');
  const language = useTranslations('LocaleSwitcher');
  const router = useRouter();
  return (
    <WorkspaceAccount label={t('account_menu')} avatar={<UserAvatar user={props.user} />}>
      <div>
        <strong>{props.user.name}</strong>
        <p className="text-subtle-foreground">{props.user.email}</p>
      </div>
      <PopoverClose asChild>
        <Button
          variant="ghost"
          className="justify-start px-2"
          onClick={() => {
            requestNavigation(() => {
              router.push(props.accountPath);
            });
          }}
        >
          <Settings2Icon aria-hidden="true" />
          {t('user_profile_link')}
        </Button>
      </PopoverClose>
      <div className="flex items-center justify-between gap-2 px-2">
        {language('change_language')}
        <LocaleSwitcher />
      </div>
      <SignOutButton className="flex min-h-control cursor-pointer items-center gap-2 border-t border-border px-2 text-label text-subtle-foreground hover:text-primary">
        <LogOutIcon aria-hidden="true" className="size-4" />
        {t('sign_out')}
      </SignOutButton>
    </WorkspaceAccount>
  );
}

function DashboardSearch(props: {
  menu: DashboardMenu;
  initialQuery?: string;
  onNavigate: (path: string, query: string) => void;
}) {
  const t = useTranslations('DashboardLayout');
  const changeChurch = useChurchSwitch();
  const auth = useUsersAuth();
  const router = useRouter();
  const { apps, accountPath, destinations, churchGroups, activeChurchId } = props.menu;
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
          onSelect: async () => {
            await auth.signOut();
            router.push('/');
            router.refresh();
          },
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

function DashboardSidebar(props: {
  menu: DashboardMenu;
  app: WorkspaceApp;
  pathname: string;
  userId: string;
}) {
  const t = useTranslations('DashboardLayout');
  const { pins, updatePins } = useDashboardPins({
    userId: props.userId,
    churchId: props.menu.activeChurchId,
    appId: props.app.id,
  });
  const { sections } = props.app;
  const activeSection = activeDestination(sections, props.pathname);
  const options = sections.map((item) => ({ id: item.pinId, name: item.name }));

  function destination(item: Destination) {
    return (
      <WorkspaceMenuItem
        key={item.path}
        asChild
        isActive={item === activeSection}
        tooltip={item.name}
      >
        <Link href={item.path}>
          <AppIcon name={item.icon} />
          <span>{item.name}</span>
        </Link>
      </WorkspaceMenuItem>
    );
  }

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
      {sections.length > 1 && (
        <SidebarMenu aria-label={props.app.name}>{sections.map(destination)}</SidebarMenu>
      )}
      {sections.length > 1 && (
        <WorkspacePins
          label={t('pinned')}
          editLabel={t('edit_pins')}
          options={options}
          pins={pins}
          onChange={updatePins}
        >
          {sections.filter((item) => pins.includes(item.pinId)).map(destination)}
        </WorkspacePins>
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
  const { history } = props;
  const { apps, accountPath } = props.menu;
  const { app, shortcuts } = dashboardView(apps, pathname);
  const palette = pathname === accountPath ? usersApp.appearance.accent : app.accent;

  return (
    <Surface data-palette={palette}>
      <ChurchSwitch root={props.menu.root} appId={app.id === apps[0].id ? undefined : app.id}>
        <WorkspaceShell
          toggleLabel={t('sidebar_toggle')}
          brand={
            <>
              <Wordmark className="w-22 min-w-0" />
              <ChurchMenu menu={props.menu} className="sm:hidden lg:flex" />
            </>
          }
          compactContext={
            <>
              <ChurchMenu menu={props.menu} className="flex before:hidden" />
              <span className="max-w-1/2 truncate text-label font-semibold text-heading">
                {app.name}
              </span>
            </>
          }
          navigation={
            <AppNavigation
              label={t('all_apps')}
              activeApp={app.id}
              apps={apps.map((item) => ({
                id: item.id,
                name: item.name,
                icon: <AppIcon name={item.icon} />,
                palette: item.accent,
              }))}
              shortcuts={shortcuts.map((item) => item.id)}
              onAppChange={(id) => {
                const next = apps.find((item) => item.id === id);
                if (next) {
                  requestNavigation(() => {
                    router.push(next.path);
                  });
                }
              }}
            />
          }
          utilities={
            <>
              <DashboardSearch
                key={history.route}
                menu={props.menu}
                initialQuery={history.query}
                onNavigate={(path, query) => {
                  requestNavigation(() => {
                    history.saveSearch(query);
                    router.push(path);
                  });
                }}
              />
              <DashboardNotifications invitations={props.invitations} />
              <DashboardAccount user={props.user} accountPath={accountPath} />
            </>
          }
          sidebar={
            <DashboardSidebar
              key={app.id}
              userId={props.user.id}
              menu={props.menu}
              app={app}
              pathname={pathname}
            />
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
