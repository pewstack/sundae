import { Button } from '@sundae/design-system/components/button';
import { Field } from '@sundae/design-system/components/field';
import { Input } from '@sundae/design-system/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/design-system/components/native-select';
import { SettingsPage } from '@sundae/design-system/components/settings-page';
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  useSidebar,
} from '@sundae/design-system/components/sidebar';
import { Status } from '@sundae/design-system/components/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/design-system/components/tabs';
import hillside from '@sundae/first-light/hillside.svg';
import organizationSettings from '@sundae/first-light/organization-settings.svg';
import {
  ArrowLeftIcon,
  ChurchIcon,
  CodeXmlIcon,
  ContactRoundIcon,
  LayoutGridIcon,
  SettingsIcon,
  ShieldCheckIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import {
  useNavigationColors,
  WorkspaceProfile,
  WorkspaceSwitcher,
  WorkspaceToolbar,
} from '../Workspace';
import { appPalette, icons, organization, plannedApps, workspacePalettes } from '../WorkspaceApps';
import { Invitations } from './Invitations';
import { churches, useMembers } from './members';
import { Roles } from './Roles';
import { UserDetails } from './UserDetails';
import { ApiKey, MemberPortrait } from './UserDetailsControls';
import { Users } from './Users';

const sections = [
  {
    title: 'organization',
    items: [
      { id: 'general', icon: SettingsIcon },
      { id: 'apps', icon: LayoutGridIcon },
      { id: 'developer', icon: CodeXmlIcon },
    ],
  },
  {
    title: 'access',
    items: [
      { id: 'users', icon: ContactRoundIcon },
      { id: 'churches', icon: ChurchIcon },
      { id: 'permissions', icon: ShieldCheckIcon },
    ],
  },
] as const;

type Section = (typeof sections)[number]['items'][number]['id'];

function Navigation(props: { section: Section; onSelect?: (section: Section) => void }) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const { open, isMobile } = useSidebar();
  const colors = useNavigationColors(organization.appearance);
  return (
    <Sidebar
      aria-label={common('settings_title')}
      closeLabel={common('sidebar_close')}
      className="md:rounded-s-xl"
    >
      <WorkspaceSwitcher apps={workspacePalettes} activeApp={organization.id} />
      <SidebarContent style={colors}>
        {sections.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{t(group.title)}</SidebarGroupLabel>
            <SidebarMenu aria-label={t(group.title)}>
              {group.items.map(({ id, icon: Icon }) => {
                const label = (
                  <>
                    <Icon aria-hidden="true" className="text-primary" />
                    <span>{t(id)}</span>
                  </>
                );
                return (
                  <SidebarMenuItem key={id}>
                    {props.onSelect ? (
                      <SidebarMenuButton
                        tooltip={t(id)}
                        isActive={props.section === id}
                        onClick={() => {
                          props.onSelect?.(id);
                        }}
                      >
                        {label}
                      </SidebarMenuButton>
                    ) : (
                      <SidebarMenuButton asChild isActive={props.section === id}>
                        <span className="pointer-events-none">{label}</span>
                      </SidebarMenuButton>
                    )}
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {(open || isMobile) && (
        <div
          aria-hidden="true"
          style={{ backgroundImage: `url("${organizationSettings}")` }}
          className="aspect-[256/148] max-h-[20dvh] shrink-0 bg-cover bg-bottom"
        />
      )}
      <WorkspaceProfile />
    </Sidebar>
  );
}

export function OrganizationForm(props: { create?: boolean }) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="grid max-w-lg gap-3"
      onChange={() => {
        setSaved(false);
      }}
      onSubmit={(event) => {
        event.preventDefault();
        setSaved(true);
      }}
    >
      {props.create && (
        <>
          <div
            aria-hidden="true"
            style={{ backgroundImage: `url("${hillside}")` }}
            className="aspect-[256/94] rounded-lg bg-cover bg-bottom"
          />
          <h1 className="text-heading-1 text-heading">{t('create_heading')}</h1>
        </>
      )}
      <p className="text-subtle-foreground">
        {props.create ? t('create_description') : t('general_description')}
      </p>
      <Field label={common('organization_name')}>
        <Input required defaultValue={props.create ? '' : common('organization')} />
      </Field>
      <Field label={t('slug_label')}>
        <Input required defaultValue={props.create ? '' : 'grace-chapel'} />
      </Field>
      {!props.create && (
        <fieldset className="grid gap-3 border-t border-border pt-3">
          <legend className="text-heading-3 text-heading">{t('regional')}</legend>
          <Field label={t('time_zone')}>
            <NativeSelect>
              {['America/New_York', 'Europe/Paris', 'UTC'].map((zone) => (
                <NativeSelectOption key={zone}>{zone}</NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field label={t('week_start')}>
            <NativeSelect>
              <NativeSelectOption>{t('sunday')}</NativeSelectOption>
              <NativeSelectOption>{t('monday')}</NativeSelectOption>
            </NativeSelect>
          </Field>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">{props.create ? t('create_button') : t('save')}</Button>
        {saved && (
          <output>
            <Status variant="success">{common('saved')}</Status>
          </output>
        )}
      </div>
    </form>
  );
}

function SettingsLayout(props: {
  section: Section;
  onSelect?: (section: Section) => void;
  children: React.ReactNode;
}) {
  const common = useTranslations('Stories');
  const colors = useNavigationColors(organization.appearance);
  return (
    <SidebarProvider
      open={props.onSelect ? undefined : true}
      className="min-h-[36rem] md:rounded-xl md:border md:border-border"
    >
      <Navigation section={props.section} onSelect={props.onSelect} />
      <SidebarInset>
        <WorkspaceToolbar disabled={!props.onSelect}>
          <div className="py-2">
            <span className="text-heading-4 text-heading">{common('organization')}</span>
            <p style={colors} className="text-caption-bold text-primary md:hidden">
              {common('settings_title')}
            </p>
          </div>
        </WorkspaceToolbar>
        <div className="md:px-4">
          <SettingsPage>{props.children}</SettingsPage>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}

function Apps() {
  const translate = useTranslations();
  const t = useTranslations('Organization');
  return (
    <div>
      <p className="mb-4 text-subtle-foreground">{t('apps_description')}</p>
      <ul className="divide-y divide-border">
        {plannedApps.map((app) => {
          const Icon = icons[app.appearance.icon];
          const palette = appPalette(app.appearance.accent);
          return (
            <li key={app.id} className="flex items-start gap-2.5 py-2">
              <Icon
                aria-hidden="true"
                className="size-8 shrink-0 rounded-md p-1.5"
                style={{ color: palette.color, backgroundColor: palette.soft }}
              />
              <div className="flex flex-1 flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-label">{translate(app.nameTransKey)}</span>
                  <p className="text-caption text-subtle-foreground">
                    {translate(app.descriptionTransKey)}
                  </p>
                </div>
                <Status variant="success">{t('available')}</Status>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export function OrganizationWorkspace() {
  const t = useTranslations('Organization');
  return (
    <SettingsLayout section="apps">
      <h1 className="text-heading-1 text-heading">{t('apps')}</h1>
      <Apps />
    </SettingsLayout>
  );
}

export function OrganizationSettings(props: { initial: Section | 'details' | 'invitations' }) {
  const t = useTranslations('Organization');
  const details = useTranslations('UserDetails');
  const data = useMembers();
  const [page, setPage] = useState(props.initial);
  const selectedRow = useRef<HTMLButtonElement | null>(null);
  const section = page === 'details' || page === 'invitations' ? 'users' : page;

  function select(index: number) {
    data.setSelected(index);
    setPage('details');
  }

  return (
    <SettingsLayout
      section={section}
      onSelect={(next) => {
        if (next === 'developer') {
          data.setSelected(0);
        }
        setPage(next);
      }}
    >
      {page === 'details' ? (
        <>
          <Button
            variant="link"
            className="justify-self-start"
            onClick={() => {
              setPage('users');
              requestAnimationFrame(() => {
                selectedRow.current?.focus();
              });
            }}
          >
            <ArrowLeftIcon aria-hidden="true" />
            {t('back_to_users')}
          </Button>
          <UserDetails {...data} />
        </>
      ) : (
        <h1 className="text-heading-1 text-heading">{t(section)}</h1>
      )}
      {page === 'general' && <OrganizationForm />}
      {page === 'apps' && <Apps />}
      {page === 'developer' && (
        <>
          <p className="text-subtle-foreground">{t('developer_description')}</p>
          <h2 className="text-heading-3">{details('keys')}</h2>
          <ApiKey {...data} />
        </>
      )}
      {page === 'permissions' && <Roles />}
      {section === 'users' && (
        <Tabs
          hidden={page === 'details'}
          value={page === 'invitations' ? 'invitations' : 'users'}
          onValueChange={(value) => {
            setPage(value === 'users' ? 'users' : 'invitations');
          }}
        >
          <TabsList aria-label={t('users')}>
            <TabsTrigger value="users">{t('all_users')}</TabsTrigger>
            <TabsTrigger value="invitations">{t('invitations')}</TabsTrigger>
          </TabsList>
          <TabsContent forceMount value="users" className="data-[state=inactive]:hidden">
            <Users
              members={data.members}
              onSelect={(index, button) => {
                selectedRow.current = button;
                select(index);
              }}
            />
          </TabsContent>
          <TabsContent forceMount value="invitations" className="data-[state=inactive]:hidden">
            <Invitations />
          </TabsContent>
        </Tabs>
      )}
      {page === 'churches' && (
        <ul className="divide-y divide-border">
          {churches.map(({ id, icon: Icon }) => (
            <li key={id} className="flex flex-wrap items-center gap-2.5 py-2">
              <Icon aria-hidden="true" className="size-5 text-primary" />
              <span className="grow text-heading-4">{details(id)}</span>
              {data.members
                .filter((person) => !person.removed && person.churches.includes(id))
                .map((person) => (
                  <Button
                    key={person.index}
                    size="icon"
                    variant="ghost"
                    aria-label={person.name}
                    onClick={() => {
                      select(person.index);
                    }}
                  >
                    <MemberPortrait member={person} />
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </SettingsLayout>
  );
}
