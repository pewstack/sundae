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

const sections = [
  {
    label: 'organization',
    items: [
      {
        label: 'people',
        icon: ContactRoundIcon,
        color: 'text-app-people',
        pages: ['directory', 'check_ins'],
      },
    ],
  },
  {
    label: 'service',
    items: [
      {
        label: 'planning',
        icon: CalendarDaysIcon,
        color: 'text-app-services',
        pages: ['order', 'team'],
      },
      { label: 'songs', icon: MusicIcon, color: 'text-app-songs' },
      {
        label: 'settings',
        icon: SettingsIcon,
        color: 'text-subtle-foreground',
      },
    ],
  },
] as const;

type Destination = 'directory' | 'check_ins' | 'order' | 'team' | 'songs' | 'settings';

function NavigationItem(props: {
  item: (typeof sections)[number]['items'][number];
  active: Destination;
  onNavigate: (page: Destination) => void;
}) {
  const t = useTranslations('Stories');
  const entry = props.item;
  const active =
    'pages' in entry
      ? entry.pages.some((page) => page === props.active)
      : props.active === entry.label;
  const icon = (
    <entry.icon
      aria-hidden="true"
      className={active ? undefined : `${entry.color} dark:text-muted-foreground`}
    />
  );

  if ('pages' in entry) {
    return (
      <SidebarMenuSub label={t(entry.label)} icon={icon} isActive={active}>
        {entry.pages.map((page) => (
          <SidebarMenuSubItem
            key={page}
            isActive={props.active === page}
            onClick={() => {
              props.onNavigate(page);
            }}
          >
            {t(page)}
          </SidebarMenuSubItem>
        ))}
      </SidebarMenuSub>
    );
  }
  return (
    <SidebarMenuButton
      isActive={active}
      tooltip={t(entry.label)}
      onClick={() => {
        props.onNavigate(entry.label);
      }}
    >
      {icon}
      <span>{t(entry.label)}</span>
    </SidebarMenuButton>
  );
}

function WorkspaceApps(props: { active: Destination; onNavigate: (page: Destination) => void }) {
  const t = useTranslations('Stories');
  const active = props.active === 'team' || props.active === 'settings' ? 'order' : props.active;

  return (
    <SidebarHeader className="px-1">
      <AppSwitcher
        label={t('switch_apps')}
        brand={
          <SundaeWordmark
            src="./brand/sundae.svg"
            label={t('sidebar_brand')}
            className="h-6.5 w-auto"
          />
        }
        compactBrand={<SundaeCup src="./brand/sundae.svg" />}
        activeApp={active}
        onAppChange={props.onNavigate}
        apps={[
          {
            id: 'order',
            name: t('services'),
            primaryColor: 'var(--color-app-services)',
            icon: <CalendarDaysIcon />,
          },
          {
            id: 'directory',
            name: t('people'),
            primaryColor: 'var(--color-app-people)',
            icon: <ContactRoundIcon />,
          },
          {
            id: 'songs',
            name: t('app_songs'),
            primaryColor: 'var(--color-app-songs)',
            icon: <MusicIcon />,
          },
          {
            id: 'check_ins',
            name: t('check_ins'),
            primaryColor: 'var(--color-app-checkins)',
            icon: <ClipboardCheckIcon />,
          },
        ]}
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

export function Workspace(props: { defaultOpen: boolean; collapsible: 'icon' | 'offcanvas' }) {
  const [active, setActive] = useState<Destination>('order');
  const t = useTranslations('Stories');
  const service = active !== 'directory' && active !== 'check_ins';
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
        <WorkspaceApps active={active} onNavigate={setActive} />
        <SidebarContent>
          {sections.map((section) => (
            <SidebarGroup key={section.label}>
              <SidebarGroupLabel>{t(section.label)}</SidebarGroupLabel>
              <SidebarMenu aria-label={t(section.label)}>
                {section.items.map((item) => (
                  <SidebarMenuItem key={item.label}>
                    <NavigationItem item={item} active={active} onNavigate={setActive} />
                  </SidebarMenuItem>
                ))}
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
        <div key={active} className="py-5 md:overflow-y-auto md:p-8">
          {active === 'directory' && <Directory />}
          {active === 'check_ins' && <Directory mode="check-in" />}
          {active === 'order' && <OrderOfService />}
          {active === 'team' && <ServingTeam />}
          {active === 'songs' && <SongList />}
          {active === 'settings' && <ServiceForm />}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
