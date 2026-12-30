# Adding a product app

An app is a `@sundae/app-<name>` package. Every domain is one, including the platform apps the product cannot run without. Use `src/apps/counter` as a working example of an optional app, or `src/apps/churches` for one with its own stores and UI. The steps below add a hypothetical People app.

## App schema

Export one `AppDefinition` from `src/AppDefinition.ts` through `./definition`, with `as const satisfies AppDefinition` so `next-intl` keeps the literal keys.

```ts
import type { AppDefinition } from '@sundae/libs/registry';

export const peopleApp = {
  id: 'people',
  nameTransKey: 'People.name',
  descriptionTransKey: 'People.description',
  appearance: { icon: 'users', accent: 'orange' },
} as const satisfies AppDefinition;
```

| Field | When to declare it | Purpose |
| --- | --- | --- |
| `id` | Always | Stable, unique ID for configuration and dependencies |
| `nameTransKey`, `descriptionTransKey` | Always | Fully qualified keys in the app's translations |
| `appearance` | Optional | [Icon name and palette](./design-guidelines.md#app-identity) |
| `required` | Platform apps only | Always offered, always running, never switchable per church |
| `enabledByDefault` | Optional apps only | Set to `false` for an app a church must explicitly enable |
| `depends_on` | Needs another app to run | App IDs that must also be enabled |
| `permissions` | Anything a role may be refused | Resources this app owns, declared in `src/permissions/` |

A field ending in `TransKey` holds a translation key; everything else, `id` and `permissions[].key` included, is a stable identifier that never reaches a translation catalogue.

The definition says what the app is and what it can do, never where it lives. Paths and menus belong to the client, so one package serves both web and mobile.

## Dependencies

Use `depends_on` when an app cannot run without another. The catalog checks those IDs at build time, so a deployment cannot offer an app without what it needs, and again per church at runtime: [switching the dependency off](#enabling-an-app-for-a-church) stops this app too.

```ts
export const schedulingApp = {
  id: 'scheduling',
  nameTransKey: 'Scheduling.name',
  descriptionTransKey: 'Scheduling.description',
  depends_on: ['services'],
  permissions: schedulingPermissions,
} as const satisfies AppDefinition;
```

## Permissions

Declare what a role may be refused in one file, `src/permissions/index.ts`, exported as `./permissions` and named from the definition. Each resource is namespaced to the app that owns it and separates reading from writing, so a grant means one thing only.

```ts
export const schedulingPermissions = [
  {
    key: 'scheduling.assignments',
    actions: ['read', 'write'],
    titleTransKey: 'Scheduling.permissions.assignments',
    descrTransKey: 'Scheduling.permissions.assignments_description',
  },
] as const satisfies readonly AppPermission<string>[];
```

The catalog rejects a duplicate key, a key another app could own and a resource offering no action. Declaring a resource is all it takes: it joins the access control the client builds, and it appears in the role editor for both organizations and churches. A resource whose app a church does not run grants nothing there.

Owners and administrators hold every declared resource, derived rather than stored, so a new one needs no migration of existing roles. A resource is also what a navigation section's `permission` references, where it implies `read`.

Add the `titleTransKey` and `descrTransKey` to the ignore list for this app in `mise.toml`'s `check:i18n`: the keys are named in the definition rather than called through `t(...)`, so the checker cannot see them.

## MCP tools

An app can offer its data to a member's own AI tool. Declare the tools in `src/mcp/`, exported as `./mcp`, and build each one with `defineMcpTool` from `@sundae/libs/mcp`.

```ts
import { defineMcpTool } from '@sundae/libs/mcp';
import * as z from 'zod';
import { listPeople } from '../db/queries/PeopleStore';

export const peopleMcpTools = [
  defineMcpTool({
    name: 'people.list',
    descrTransKey: 'People.tools.list',
    input: z.object({ churchId: z.string() }),
    requires: { resource: 'people.records', action: 'read' },
    run: async (input, context) => await listPeople({ db: context.runtime.db, churchId: input.churchId }),
  }),
] ;
```

| Field | Purpose |
| --- | --- |
| `name` | Namespaced to the owning app, like a permission key |
| `descrTransKey` | What the model is told the tool does, from the app's own catalogue |
| `input` | A schema including `churchId`; the handler receives it already parsed |
| `requires` | The resource and action the host checks before `run` is called |
| `run` | Plain data in, plain data out — an app never learns that MCP exists |

The build fails when a tool is named outside its app, declared twice, or asks for a resource the app never declared. Reading and writing are separate tools, so a role granted only `read` can be refused the write without a second permission model: Counter ships `counter.read_value` and `counter.increment_value` over the one `counter.value` resource.

Three gates decide each call, and all of them have to pass: the member holds `mcp.connector` read in the church they named, that church runs this app, and their role grants the tool's own resource. A church that has the AI connector switched off therefore reaches no tool at all.

Mount the tools in the client, as routes are mounted: add the app to `mcpToolRegistry` in `src/web/src/libs/McpTools.ts`. An app absent there ships no tools, however many it declares. Add each `descrTransKey` to the app's `-i` ignore list in `mise.toml`'s `check:i18n`, for the same reason as a permission title: the key is named in a declaration rather than called through `t(...)`.

## Routes and navigation

The client decides where each app is mounted. In the web client that is `src/web/src/libs/AppMenus.ts`, keyed by the app hosting the menu.

```ts
export const appMenus = {
  services: {
    path: '/services',
    sections: [
      { id: 'plans', appId: 'services', labelTransKey: 'Services.plans', path: '/services' },
      {
        id: 'templates',
        appId: 'services',
        labelTransKey: 'Services.templates',
        path: '/services/templates',
      },
      {
        id: 'volunteers',
        appId: 'scheduling',
        labelTransKey: 'Scheduling.volunteers',
        path: '/services/volunteers',
        icon: 'users',
        permission: 'scheduling.manage',
      },
    ],
  },
} as const satisfies Record<string, AppMenuManifest<string>>;
```

A section's `appId` names the app that owns the destination, which is how one menu lists another app's page. Volunteers sits in the Services menu but belongs to Scheduling, so it appears only while Scheduling is enabled and reachable, and disappears without it while Services keeps its own sections.

A menu without `sections` falls back to a single link at `path`, labelled and iconed from the app's definition.

### Rendering and access

Resolve the menu in the app's route layout with `navigationFor({ appId, canAccessApp, hasPermission })`. The shell renders it through `AppNavigation` using the host app's palette and each section owner's translations.

- `canAccessApp(id)` checks the host and each section's owner independently. An inaccessible host returns `null`.
- `hasPermission(ownerId, permission)` checks restricted sections against their owner, not the host, and hides them without a grant. Recompute access when the active church changes.
- Mount each destination in the shell and enforce every involved app's availability and permissions on its own page and API: menu visibility grants no access.

The build fails when a menu names an app no package provides, a section references a permission its owner never declared, or two destinations in one menu share an ID or path. Trailing slashes are ignored, so `/services` and `/services/` are the same destination.

Counter mounts a single destination, so the shell hides its menu until a second section is declared. Per-church permissions are [Phase 2](../roadmap.md#phase-2-organization-settings).

## Creating an app

### 1. Create the package

Model `src/apps/people` on `src/apps/counter`. Name the package `@sundae/app-people` and use the `peopleApp` definition above. Depend on `@sundae/libs` as `workspace:*` and export only the entry points you need.

| Export          | Depends on                                  | Portable to React Native |
| --------------- | ------------------------------------------- | ------------------------ |
| `./definition`  | `@sundae/libs/registry`                     | yes                      |
| `./db`          | `drizzle-orm`                               | yes                      |
| `./queries`     | `@sundae/libs/db`                           | yes                      |
| `./contracts`   | nothing                                     | yes                      |
| `./permissions` | `@sundae/libs/registry`                     | yes                      |
| `./validations` | `zod`                                       | yes                      |
| `./locales`     | nothing                                     | yes                      |
| `./ui`          | React, `use-intl`, `@sundae/libs/registry`  | yes                      |
| `./ui/web`      | `@sundae/design-system`, the DOM            | no — it is the renderer  |
| `./api`         | the web `Request`/`Response` pair           | yes, as an HTTP handler  |
| `./mcp`         | `@sundae/libs/mcp`, `zod`                   | yes                      |

Extend `../../../tsconfig.base.json`, keeping `dom` and `jsx` for web UI only. The app receives `db`, `logger` and `storage` through `AppRuntime`, and never imports from `src/web/` or reads `process.env`.

No app package depends on `next` or `next-intl`, and `src/apps/**` is linted against both. The same lint confines `@sundae/design-system` and `react-dom` to `src/ui/web/`, so the one web-bound export names its platform instead of hiding inside a portable one. Put providers, hooks and metadata builders in `src/ui/`; put anything that paints in `src/ui/web/`. An app with no portable UI ships only `./ui/web`, as `churches` does.

### 2. Add tables

Put one table per file under `src/db/schema/` and re-export them from `src/db/index.ts`. The repository-level `drizzle.config.ts` globs `src/apps/*/src/db/schema/*.ts`, so a new file is picked up without configuration. Name the export `<thing>Table`.

Reference another app's table by importing it from that package's `./db`, as `church` does with `organization`. No schema is bound to the connection, so query with `db.select()` rather than `db.query.<table>`. Migrate after each schema change.

```shell
mise run db:generate
mise run db:migrate
```

### 3. Add translations

Define `People.name`, `People.description`, section labels and permission titles and descriptions in each configured locale under `src/locales/`. Export `Messages` and `loadMessages` from `src/locales/index.ts` as Counter does.

### 4. Wire it into the web client

1. Add `"@sundae/app-people": "workspace:*"` to `src/web/package.json` and run `pnpm install`.
2. Add People to `installedApps` in `src/web/src/libs/Apps.ts`. Reserve `publicApps` for apps with pages outside the dashboard; only those enter the marketing menu and sitemap.
3. Add `'@sundae/app-people'` to `transpilePackages` in `src/web/next.config.ts`.
4. Spread `await loadPeopleMessages(locale)` into `messages` in `src/web/src/libs/I18n.ts` and intersect `Messages` in `src/web/src/types/I18n.ts`.
5. Add thin routes under `src/web/src/app` that guard on `appCatalog.offers(peopleApp.id)` (`notFound()` for pages, a 404 for API routes) and render the package's exports. See the counter page and `src/web/src/app/api/counter/route.ts`.
6. Mount the app in `src/web/src/libs/AppMenus.ts` with a `path` and, when it has several destinations, its [sections](#routes-and-navigation). Every path declared there needs a matching route from the previous step.
7. For [shared navigation](./design-guidelines.md#shared-navigation), mount signed-in pages under the dashboard layout and enforce access on each route. For a public app, follow `src/web/src/app/[locale]/(marketing)/counter/layout.tsx`.

[DashboardMenu](https://github.com/pewstack/sundae/blob/main/src/web/src/libs/DashboardMenu.ts) supplies one translated menu to the header, sidebar, phone drawer, search and pins.

- The header lists Organization followed by permitted product apps, and the [app switcher](https://pewstack.github.io/sundae/design-system/?path=/docs/components-navigation-app-switcher--docs) follows catalog order.
- Organization hosts General, Churches and Users. The Users section manages organization membership, so its owner is `organizations` and its permission is `organizations.members`, which both the menu and the route check for the active organization. Before setup, the page only links to the organization chooser.
- The sidebar shows the selected app’s sections and pins.
- Public apps stay in the marketing menu.

Mount church pages under `src/web/src/app/[locale]/(auth)/(dashboard)/[organizationSlug]/[churchSlug]/`. Keep menu paths independent of slugs, for example `/people`. The shell adds the workspace prefix with `workspacePath` to produce links such as `/acme/north/people`. Call `getWorkspace(await props.params)` in each page and bind its verified IDs to actions. Recheck permissions for those IDs on every write.

When adding a public route, reserve its first path segment in `src/web/src/libs/DashboardPaths.ts` so it stays public and cannot be claimed as an organization slug.

The shell calls `getDashboardApps(church)` for the church in the URL. For an app that declares permissions, the user needs a read grant on at least one of its resources. Each restricted section also needs its own read grant. If the landing section is hidden, the first accessible section becomes the landing page. An app with no visible destinations stays out of the menu. Keep the route and API checks in place.

Set `appearance.accent` to a palette name such as `blue`, `rose` or `green`. The client applies it to the whole workspace, including overlays. Missing or unknown accents use pine. To add a palette, define its `--palette-base` under the matching `[data-palette]` selector in `src/design-system/src/theme.css`. Check contrast in day and Stage modes. Register new icons in `src/design-system/src/components/app-icon.tsx`.

Keep search and filters in the URL, and give links and fields stable destinations, names or IDs so Back can restore focus. Mark a form or editor with `data-unsaved="true"` while it holds a draft. The shell asks before switching churches and clears the previous church's page state on confirmation.

For web UI, follow the [component setup](/contributing/components#import-a-component) and check the [responsive workspace layout](https://pewstack.github.io/sundae/design-system/?path=/story/foundations-first-light--layout). Keep the app’s copy and data in its own package.

#### Storing a private file

An app that uploads something — an attachment, an export, a photo — reaches storage through `AppRuntime.storage` and never writes a key by hand. [Object storage](../architecture/storage.md) covers the key convention and the access rules; these are the five steps to follow, with `logo` as the worked example of each:

1. **Name the key.** Add `src/storage/PeopleStorage.ts`, exported as `./storage`, and build keys there with `buildObjectKey` from `@sundae/libs/storage/keys`: `buildObjectKey({ owners: [{ type: organizationOwnerType, id }, { type: churchOwnerType, id }], resource: 'attachment', name })`. Name the file after a digest of its contents, as `readImageDataUrl` does. See `src/apps/churches/src/storage/ChurchStorage.ts`.
2. **Take the bytes, not the key.** The browser sends the file; a server action in the client builds the key from the church it is saving and calls `storage.put`. If a form round-trips an unchanged file, rebuild its key from the file name and compare before trusting it, as `storeLogo` in `src/web/src/libs/LogoStorage.ts` does.
3. **Record it.** Save the key in your own table. The object and the row are two writes, so drop a newly written object if the row fails to save, and drop the one you replaced once the row no longer points at it.
4. **Say who may read it.** Add the resource to `resourceRules` in `src/web/src/libs/StorageAccess.ts`. Your rule is handed `{ userId, organizationId, churchId }` and the parsed key: read your permission with `allows`, or look up a grant of your own. **A resource with no rule is refused**, so this step is not optional.
5. **Serve it.** Link to `imageSource(key)` from `src/web/src/libs/StoragePaths.ts`, which resolves to `/api/storage/<key>`. Do not add a download route of your own.

Keep uploads out of the database and out of the repository: a file in a column cannot be cached, and a file in the repository ships to every deployment.

#### History and focus

The Songs library search accepts private lyrics. Send the text to the authenticated Songs action in the request body and keep it in memory per history entry for the current user and church. Never put it in URLs, browser history state, logs or telemetry. Keep the key, archive filter, tab, sort order and page in the URL so links can reproduce them.

### 5. Register it in `mise.toml`

- `check:types`: add `tsc -p src/apps/people --pretty`.
- `check:i18n`: add `i18n-check -l src/apps/people/src/locales -s en -u src/apps/people/src -f next-intl`. Ignore with `-i` any key the checker cannot see: `People.name` and `People.description` are named in the `AppDefinition` rather than called through `t(...)`, and a page title resolved through an `AppTranslator` carries no namespace the checker can follow back to a catalogue.

### 6. Add it to `docker-compose.yml`

The `web` service masks every package's `node_modules` with a container-owned volume, so Linux-built native binaries never meet the host's. Add `node-modules-people:/app/src/apps/people/node_modules` to the `web` service's `volumes` and `node-modules-people:` to the top-level `volumes:` list. A package missing here gets the host's `node_modules` bind-mounted in, which breaks native dependencies and loses the build cache.

### 7. Offer it to churches

```ts
// sundae.config.ts
settings: { allowSignup: true, apps: ['counter', 'people'] },
```

Rebuild after changing `sundae.config.ts`; duplicate installed IDs, unknown identifiers and missing dependencies fail the build.

Listing an app here only lets a church run it. An existing church does not pick it up: its settings show the app as available and switched off.

### 8. Seed sample data

`scripts/seed/AppSeedCoverage.test.ts` fails the build for any package that declares no `./seed` export, so every app either seeds something or says it doesn't need to.

Add `src/seed/index.ts`, export a `Seeder<TOutput>` named `seeder` (see `@sundae/libs/registry`), and add `"./seed": "./src/seed/index.ts"` to the package's `exports`. Insert rows under fixed IDs with `onConflictDoNothing` so running the seed again never creates duplicates.

Read another app's seed output with `requireSeed<ThatSeed>(ids, 'thatApp')`, which throws rather than guess if that seeder has not run yet. Register yours in the `seeders` array in `scripts/seed.ts` after anything you read this way. `runSeeders` skips a seeder whose app the catalog does not offer, so `run` only has to check what other apps produced, not whether its own app is active.

An app with nothing to seed exports `seeder: null` from the same `./seed` path instead; the coverage check accepts either.

## Enabling an app for a church

Two gates decide whether an app runs, and both have to pass:

| Gate | Where it lives | Who changes it |
| --- | --- | --- |
| Offered | `settings.apps` in `sundae.config.ts`, read at build time | Whoever operates the deployment |
| Enabled | A `church_app` row per church, read on each request | A church owner or admin, under **Churches** |

The registry keeps the two apart. `createAppCatalog` validates what the deployment offers once at boot; `resolveEnabledApps` narrows a church's choice on each request, dropping an app whose dependency is off rather than leaving it half-running. `getChurchApps(churchId)` in `src/web/src/libs/ChurchApps.ts` combines them for the requested church, cached per request.

A new church starts with the deployment's apps switched on unless an optional app sets `enabledByDefault: false`. An administrator can enable that app under **Churches**. The default only affects church creation. Membership and role come from `church_member` and are re-read on every request, so losing access to a church takes effect in an open tab.

An app whose definition sets `required` skips both gates: it is offered without being listed, runs for every church, writes no `church_app` row, and `setChurchApp` refuses to switch it. Mark only the platform apps this way.

## Testing

Keep unit tests (`*.test.ts`) beside the code they cover, in every package. Web integration (`*.integ.ts`) and end-to-end (`*.e2e.ts`) tests go in `src/web/tests/`.

Test the app alone, with its required dependencies, and disabled. Check localized links and direct page and API access in each case, and that switching it off in one church leaves another untouched, as `src/web/tests/e2e/Church.e2e.ts` does.

Before opening a pull request, run `mise run lint`, `check:types`, `check:deps`, `check:i18n`, `test` and `build-local`.
