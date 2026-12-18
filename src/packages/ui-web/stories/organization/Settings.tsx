import hillside from '@sundae/first-light/hillside.svg';
import organizationSettings from '@sundae/first-light/organization-settings.svg';
import { Button } from '@sundae/ui-web/components/button';
import { Field } from '@sundae/ui-web/components/field';
import { Input } from '@sundae/ui-web/components/input';
import { NativeSelect, NativeSelectOption } from '@sundae/ui-web/components/native-select';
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
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from '@sundae/ui-web/components/sidebar';
import { Status } from '@sundae/ui-web/components/status';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@sundae/ui-web/components/tabs';
import { SundaeCup, SundaeWordmark } from '@sundae/ui-web/components/wordmark';
import {
  ArrowLeftIcon,
  CodeXmlIcon,
  ContactRoundIcon,
  LayoutGridIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UsersRoundIcon,
} from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { workspaceCatalog } from '../WorkspaceApps';
import { Invitations } from './Invitations';
import { groups, useMembers } from './members';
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
      { id: 'teams', icon: UsersRoundIcon },
      { id: 'permissions', icon: ShieldCheckIcon },
    ],
  },
] as const;

type Section = (typeof sections)[number]['items'][number]['id'];

function Navigation(props: { section: Section; onSelect: (section: Section) => void }) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const { open, isMobile } = useSidebar();
  const expanded = open || isMobile;
  return (
    <Sidebar
      aria-label={common('settings_title')}
      closeLabel={common('sidebar_close')}
      className="md:rounded-s-xl"
    >
      <SidebarHeader className={expanded ? undefined : 'px-2'}>
        {expanded ? (
          <SundaeWordmark
            src="./brand/sundae.svg"
            label={common('sidebar_brand')}
            className="w-30"
          />
        ) : (
          <SundaeCup src="./brand/sundae.svg" />
        )}
      </SidebarHeader>
      <SidebarContent>
        {sections.map((group) => (
          <SidebarGroup key={group.title}>
            <SidebarGroupLabel>{t(group.title)}</SidebarGroupLabel>
            <SidebarMenu aria-label={t(group.title)}>
              {group.items.map(({ id, icon: Icon }) => (
                <SidebarMenuItem key={id}>
                  <SidebarMenuButton
                    tooltip={t(id)}
                    isActive={props.section === id}
                    onClick={() => {
                      props.onSelect(id);
                    }}
                  >
                    <Icon aria-hidden="true" />
                    <span>{t(id)}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      {expanded && (
        <div
          aria-hidden="true"
          style={{ backgroundImage: `url("${organizationSettings}")` }}
          className="aspect-[256/148] max-h-[20dvh] shrink-0 bg-cover bg-bottom"
        />
      )}
    </Sidebar>
  );
}

export function OrganizationForm(props: { create?: boolean }) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
  const [saved, setSaved] = useState(false);
  return (
    <form
      className="grid max-w-lg gap-5"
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
        <fieldset className="grid gap-4 border-t border-border pt-4">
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

function Apps() {
  const translate = useTranslations();
  const t = useTranslations('Organization');
  return (
    <div>
      <p className="mb-4 text-subtle-foreground">{t('apps_description')}</p>
      <ul className="divide-y divide-border">
        {workspaceCatalog.apps.map((app) => (
          <li key={app.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div>
              <span className="text-label">{translate(app.nameTransKey)}</span>
              <p className="text-caption text-subtle-foreground">
                {translate(app.descriptionTransKey)}
              </p>
            </div>
            <Status variant="success">{t('available')}</Status>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function OrganizationSettings(props: { initial: Section | 'details' | 'invitations' }) {
  const t = useTranslations('Organization');
  const common = useTranslations('Stories');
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
    <SidebarProvider className="min-h-[36rem] md:rounded-xl md:border md:border-border">
      <Navigation
        section={section}
        onSelect={(next) => {
          if (next === 'developer') {
            data.setSelected(0);
          }
          setPage(next);
        }}
      />
      <SidebarInset>
        <header className="flex min-h-14 items-center gap-2 border-b border-border md:px-4">
          <SidebarTrigger aria-label={common('sidebar_toggle')} />
          <span className="text-label">{common('organization')}</span>
        </header>
        <div className="@container grid grid-cols-1 gap-5 py-5 md:p-6">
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
          {page === 'teams' && (
            <ul className="divide-y divide-border">
              {groups.map(({ id, icon: Icon }) => (
                <li key={id} className="flex flex-wrap items-center gap-3 py-3">
                  <Icon aria-hidden="true" className="size-5 text-primary" />
                  <span className="grow text-heading-4">{details(id)}</span>
                  {data.members
                    .filter((person) => !person.removed && person.groups.includes(id))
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
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
