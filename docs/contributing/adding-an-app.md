# Adding a product app

A product app is an optional `@sundae/app-<name>` package. Use `src/apps/counter` as a working example. The steps below add a hypothetical People app.

## App schema

Export one `AppDefinition` from `src/Definition.ts` through `./definition`. Keep it portable across clients with translation keys and identifiers. Use `as const satisfies AppDefinition` to preserve literal keys for `next-intl`.

```ts
import type { AppDefinition } from '@sundae/core/apps';

export const peopleApp = {
  id: 'people',
  nameKey: 'People.name',
  descriptionKey: 'People.description',
  appearance: { icon: 'users', accent: 'emerald' },
  home: { path: '/people' },
} as const satisfies AppDefinition;
```

| Field | When to declare it | Purpose |
| --- | --- | --- |
| `id` | Always | Stable, unique ID for configuration and dependencies |
| `nameKey`, `descriptionKey` | Always | Fully qualified keys in the app's translations |
| `home` | Dedicated page | Path relative to the locale root and optional [menu sections](./design-guidelines.md#shared-navigation) |
| `extensionPoints` | Accepts links from other apps | Names the menus this app opens to other apps, such as `services.navigation` |
| `contributes` | Required without a home | Lists what this app adds to another app, such as a song picker or a [Volunteers link](#navigation-contributions) |
| `appearance` | Optional | [Icon name and accent token](./design-guidelines.md#app-identity) |
| `depends_on` | Needs another app to run | App IDs that must also be enabled |
| `permissions` | Role-based actions | Actions this app owns, each with a stable `key` and translation keys for `title` and `descr` |

A **standalone app** like Counter declares a `home`. An **extension** omits `home` and must contribute at least one feature. A **hybrid** declares both. When updating an existing app, move its top-level `path` to `home.path`.

## Dependencies and integrations

Each entry in `contributes` names what the app provides (`id`) and where it belongs (`target`). For example, Scheduling adds a Volunteers link to the Services menu. Services opens the menu through `extensionPoints` and Scheduling targets `services.navigation`.

A contribution creates no dependency. Use `depends_on` only when the app cannot run without the other app. The registry checks those IDs at build time.

### Optional integration

The [planned song picker](../roadmap.md#phase-4-service-plans-and-sets) lets Services request a feature by ID. An entry with just `id` and `target` describes a feature and creates no link.

```ts
export const songsApp = {
  id: 'songs',
  nameKey: 'Songs.name',
  descriptionKey: 'Songs.description',
  appearance: { icon: 'music', accent: 'violet' },
  home: { path: '/songs' },
  permissions: [
    {
      key: 'songs.view',
      title: 'Songs.permissions.view_songs',
      descr: 'Songs.permissions.view_songs_description',
    },
  ],
  contributes: [{ target: 'services.plan.songPicker', id: 'songs.libraryPicker' }],
} as const satisfies AppDefinition;
```

Either app works alone. Disabling Songs hides charts and the picker. Services still accepts typed titles and retains the plan's order, keys and chart revision references.

### Navigation contributions

The receiving app opts in with `<app-id>.navigation`. For example, Services could open its menu to other apps and declare its own sections first.

```ts
export const servicesApp = {
  id: 'services',
  nameKey: 'Services.name',
  descriptionKey: 'Services.description',
  appearance: { icon: 'calendar', accent: 'blue' },
  home: {
    path: '/services',
    sections: [
      { id: 'plans', labelKey: 'Services.plans', path: '/services' },
      { id: 'templates', labelKey: 'Services.templates', path: '/services/templates' },
    ],
  },
  extensionPoints: ['services.navigation'],
} as const satisfies AppDefinition;
```

Scheduling adds Schedule and Volunteers without a top-level entry. Here `depends_on` makes Services a hard dependency.

```ts
export const schedulingApp = {
  id: 'scheduling',
  nameKey: 'Scheduling.name',
  descriptionKey: 'Scheduling.description',
  depends_on: ['services'],
  permissions: [
    {
      key: 'scheduling.manage',
      title: 'Scheduling.permissions.manage',
      descr: 'Scheduling.permissions.manage_description',
    },
  ],
  contributes: [
    {
      type: 'navigation',
      target: 'services.navigation',
      id: 'scheduling.schedule',
      labelKey: 'Scheduling.schedule',
      icon: 'calendar',
      path: '/services/schedule',
    },
    {
      type: 'navigation',
      target: 'services.navigation',
      id: 'scheduling.volunteers',
      labelKey: 'Scheduling.volunteers',
      icon: 'users',
      path: '/services/volunteers',
      permission: 'scheduling.manage',
    },
  ],
} as const satisfies AppDefinition;
```

The registry starts with `home.sections`, falling back to the home link when empty. It appends links from enabled apps in installation order, preserving each app's declaration order. Undeclared navigation targets are ignored. Duplicate IDs or paths within a menu fail the build. Trailing slashes are ignored, so `/services` and `/services/` are the same destination.

### Rendering and access

Declaring a permission grants no access. Each link's `permission` must match a unique `permissions[].key` in the app that provides it. Scheduling owns `scheduling.manage` even though Volunteers appears in Services.

Resolve the menu in the host's route layout with `apps.navigationFor({ appId, canAccessApp, hasPermission })`. The shell renders it through `AppNavigation` using the host's accent and the contributor's translations.

- `canAccessApp(id)` checks the host and each contributor independently. A disabled or inaccessible host returns `null`.
- `hasPermission(ownerId, permission)` checks restricted links against their owner. Without a grant, Volunteers stays hidden. Recompute access when the active church changes.
- Mount each destination in the shell and enforce both apps' availability and permissions on its page and API. Menu visibility alone grants no access.

Counter exposes `counter.navigation` in its public route layout. Its menu stays hidden until a second destination is available. Church-specific access rules are planned for [Phase 2](../roadmap.md#phase-2-organization-settings).

## Creating an app

### 1. Create the package

Model `src/apps/people` on `src/apps/counter`. Name the package `@sundae/app-people` and use the `peopleApp` definition above. Depend on `@sundae/core` as `workspace:*` and export only the entry points you need.

| Export         | Depends on                  | Portable to React Native |
| -------------- | --------------------------- | ------------------------ |
| `./definition` | `@sundae/core/apps`         | yes                      |
| `./locales`    | nothing                     | yes                      |
| `./ui`         | React, Next.js, `next-intl` | no                       |
| `./api`        | Next.js                     | no                       |

Extend `../../../tsconfig.base.json` and keep `dom` and `jsx` only for web UI. The app owns its validations and UI. It receives `db` and `logger` through `AppRuntime` and never imports from `src/web/` or reads `process.env`.

### 2. Add tables

Drizzle discovers tables in `src/db/Schema.ts`. Query them with `db.select()` since the core connection only registers platform tables. Generate and apply migrations after schema changes.

```shell
mise run db:generate
mise run db:migrate
```

### 3. Add translations

Define `People.name`, `People.description`, section labels and permission titles and descriptions in each configured locale under `src/locales/`. Export `Messages` and `loadMessages` from `src/locales/index.ts` as Counter does.

### 4. Wire it into the web client

1. Add `"@sundae/app-people": "workspace:*"` to `src/web/package.json` and run `bun install`.
2. Register People in `src/web/src/libs/Apps.ts` with `installed: [...publicApps, peopleApp]`. Reserve `publicApps` for public pages and extensions. Only enabled public apps with a home enter the marketing menu and sitemap.
3. Add `'@sundae/app-people'` to `transpilePackages` in `src/web/next.config.ts`.
4. Spread `await loadPeopleMessages(locale)` into `messages` in `src/web/src/libs/I18n.ts` and intersect `Messages` in `src/web/src/types/I18n.ts`.
5. Add thin routes under `src/web/src/app` that guard on `apps.isEnabled(peopleApp.id)` (`notFound()` for pages, a 404 for API routes) and render the package's exports. See the counter page and `src/web/src/app/api/counter/route.ts`.
6. Guard the app's [shared navigation](./design-guidelines.md#shared-navigation) the same way. For app sections, follow the Counter layout in `src/web/src/app/[locale]/(marketing)/counter/layout.tsx` with the appropriate access checks.

### 5. Register it in `mise.toml`

- `check:types`: add `tsc -p src/apps/people --pretty`.
- `check:i18n`: add `i18n-check -l src/apps/people/src/locales -s en -u src/apps/people/src -f next-intl`.

### 6. Switch it on

```ts
// sundae.config.ts
apps: ['counter', 'people'],
```

Rebuild after changing `sundae.config.ts`. Duplicate installed IDs, unknown enabled IDs and missing required dependencies fail the build.

## Testing

Keep app unit tests (`*.test.ts`) beside the code and core tests in `src/packages/core/tests/`. Web integration (`*.integ.ts`) and end-to-end (`*.e2e.ts`) tests go in `src/web/tests/`.

Test the app alone with its required dependencies, with optional integrations, and disabled. Verify localized links and direct page and API access in each case.

Before opening a pull request, run `mise run lint`, `check:types`, `check:deps`, `check:i18n`, `test` and `build-local`.
