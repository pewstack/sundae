import type { AppDefinition, AppMenuManifest } from '@sundae/libs/registry';
import {
  createAppCatalog,
  createNavigationResolver,
  resolveEnabledApps,
} from '@sundae/libs/registry';
import {
  CalendarDaysIcon,
  ClipboardCheckIcon,
  ContactRoundIcon,
  MusicIcon,
  SettingsIcon,
} from 'lucide-react';
import type messages from './locales/en.json';

type StoryKey = `Stories.${keyof typeof messages.Stories}`;

const definitions = {
  services: {
    id: 'services',
    nameTransKey: 'Stories.services',
    descriptionTransKey: 'Stories.services_description',
    appearance: { icon: 'calendar', palette: 'green' },
    permissions: [
      {
        key: 'services.edit',
        actions: ['read', 'write'],
        titleTransKey: 'Stories.edit',
        descrTransKey: 'Stories.edit_service_description',
      },
    ],
  },
  people: {
    id: 'people',
    nameTransKey: 'Stories.people',
    descriptionTransKey: 'Stories.people_description',
    appearance: { icon: 'users', palette: 'orange' },
  },
  songs: {
    id: 'songs',
    nameTransKey: 'Stories.app_songs',
    descriptionTransKey: 'Stories.songs_description',
    appearance: { icon: 'music', palette: 'rose' },
  },
  checkins: {
    id: 'checkins',
    nameTransKey: 'Stories.check_ins',
    descriptionTransKey: 'Stories.check_ins_description',
    appearance: { icon: 'clipboard-check', palette: 'violet' },
    depends_on: ['people'],
  },
} as const satisfies Record<string, AppDefinition<StoryKey>>;

// Settings belongs to the platform. Check-ins only demonstrates cross-app navigation.
export const organization = {
  id: 'organization',
  nameTransKey: 'Stories.settings_title',
  appearance: { icon: 'settings', palette: 'blue' },
} as const;

export const serviceApp = definitions.services;
export const plannedApps = [definitions.songs, serviceApp, definitions.people];
export const workspacePalettes = [organization, ...plannedApps];
const apps = Object.values(definitions);

export const icons = {
  calendar: CalendarDaysIcon,
  'clipboard-check': ClipboardCheckIcon,
  music: MusicIcon,
  settings: SettingsIcon,
  users: ContactRoundIcon,
};

type AppId = (typeof apps)[number]['id'];
const checkInsPath = '/check-ins';

export const appMenus = {
  services: {
    path: '/services',
    sections: [
      { id: 'order', appId: 'services', labelTransKey: 'Stories.order', path: '/services' },
      { id: 'team', appId: 'services', labelTransKey: 'Stories.team', path: '/services/team' },
      {
        id: 'settings',
        appId: 'services',
        labelTransKey: 'Stories.settings',
        path: '/services/settings',
        icon: 'settings',
        permission: 'services.edit',
      },
    ],
  },
  people: {
    path: '/people',
    sections: [
      { id: 'directory', appId: 'people', labelTransKey: 'Stories.directory', path: '/people' },
      { id: 'checkins', appId: 'checkins', labelTransKey: 'Stories.check_ins', path: checkInsPath },
    ],
  },
  songs: {
    path: '/songs',
    sections: [{ id: 'songs', appId: 'songs', labelTransKey: 'Stories.songs', path: '/songs' }],
  },
  checkins: { path: checkInsPath },
} as const satisfies Record<AppId, AppMenuManifest<StoryKey>>;

const workspaceCatalog = createAppCatalog({ installed: apps });
const navigationFor = createNavigationResolver({ apps, menus: appMenus });

export function workspaceNavigation(options: {
  checkInsEnabled?: boolean;
  canEditServices?: boolean;
}) {
  const enabledIds = apps
    .filter((app) => app.id !== 'checkins' || options.checkInsEnabled !== false)
    .map((app) => app.id);
  const enabled = resolveEnabledApps({ catalog: workspaceCatalog, enabledIds });
  const canAccessApp = (id: string) => enabled.some((app) => app.id === id);
  const sectionsFor = (appId: AppId) =>
    navigationFor({
      appId,
      canAccessApp,
      hasPermission: (owner, key) =>
        owner === 'services' && key === 'services.edit' && options.canEditServices !== false,
    })?.sections ?? [];

  const services = sectionsFor('services');
  const groups = [
    {
      label: 'organization',
      items: [
        {
          host: definitions.people,
          label: definitions.people.nameTransKey,
          pages: sectionsFor('people'),
        },
      ],
    },
    {
      label: 'service',
      items: [
        {
          host: definitions.services,
          label: 'Stories.planning',
          pages: services.filter((section) => section.id !== 'settings'),
        },
        { host: definitions.songs, pages: sectionsFor('songs') },
        {
          host: definitions.services,
          pages: services.filter((section) => section.id === 'settings'),
        },
      ],
    },
  ] as const;

  const pages = groups.flatMap((group) => group.items.flatMap((item) => item.pages));
  return { apps: apps.filter((app) => canAccessApp(app.id)), groups, pages };
}
