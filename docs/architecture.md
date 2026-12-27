# Architecture

Sundae is a pnpm workspaces monorepo. It separates the clients people browse to from the apps a deployment runs:

```
sundae.config.ts     # what this deployment is: product name, locales, optional apps
drizzle.config.ts    # one schema glob over every app package
migrations/          # one migration history for the whole deployment
src/
  web/               # client: Next.js (React, browser)
  mobile/            # client: React Native (Expo) — placeholder, not scaffolded
  apps/
    users/           # platform app: @sundae/app-users
    organizations/   # platform app: @sundae/app-organizations
    churches/        # platform app: @sundae/app-churches
    counter/         # product app:  @sundae/app-counter
    songs/           # product app:  @sundae/app-songs
    planner/         # product app:  @sundae/app-planner
  libs/              # framework: app registry, db, logger and storage factories, navigation and config contracts
  design-system/     # First Light theme, web components and Storybook examples
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

Four layers sit behind that tree. The outermost one owns the environment it runs in, and each layer below it owns less of it:

| Layer | Path | Owns |
| --- | --- | --- |
| Deployment configuration | `sundae.config.ts` | Product name, locales and the settings a deployment chooses, read at build time |
| Clients | `src/web/`, `src/mobile/` | Routes, server actions, shell chrome and translations, environment variables and auth wiring |
| Libs | `src/libs/` | App registry, database, logger and object storage factories, the navigation contract, the configuration contract. **No tables, no domain logic** |
| Apps | `src/apps/<name>/` | Their own tables, stores, validations, translations and UI; never import from a client |

For web UI, see the [component guide](/contributing/components) and the [First Light Storybook](https://pewstack.github.io/sundae/design-system/).

## Libs

`src/libs` holds the framework any client can reuse: the app registry, the database, logger and object storage factories, the navigation contract and the `SundaeConfig` contract. It is imported through subpaths such as `@sundae/libs/registry`, and it owns no tables and no domain logic, so nothing in it knows what a church or a user is.

The React it holds is contracts only — `@sundae/libs/navigation` is a provider and a hook that render their children and paint nothing. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile, and so does a stray `<div>`: libs cannot grow a component.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the libs factories, which never read `process.env`.

## Apps

Every domain is an app package, and they all take the same shape:

```
src/apps/<name>/
  src/AppDefinition.ts       # → ./definition
  src/db/schema/<Table>.ts   # one file per table
  src/db/queries/            # → ./queries
  src/db/index.ts            # → ./db (schema only)
  src/contracts/             # → ./contracts
  src/validations/           # → ./validations
  src/locales/{en,fr,sv,ru}.json # → ./locales
  src/ui/                    # → ./ui (portable: providers, hooks, metadata)
  src/ui/web/                # → ./ui/web (the DOM renderer)
  src/api/                   # → ./api
```

[Adding a product app](./contributing/adding-an-app.md) walks through the pattern.

| Contract | Responsibility |
| --- | --- |
| [`AppDefinition`](./contributing/adding-an-app.md#app-schema) | The app declares its identity, permissions and dependencies. |
| `SundaeConfig` | The deployment offers installed apps to its churches in `sundae.config.ts`. |
| `AppCatalog` | Libs checks IDs, dependencies and permissions once, over the apps a deployment offers. |
| `church_app` | Each church records which offered apps it runs; `resolveEnabledApps` drops any whose dependency is off. |
| `AppRuntime` | The host supplies `db`, `logger` and `storage` to the app. |
| `PageMetadata` | The app describes a page's head; the host decides what to do with it. |

### Platform apps

Users, Organizations and Churches carry the platform itself, so their definitions set `required`. A required app is offered whether or not `sundae.config.ts` names it, always runs for every church, cannot be switched off, and records no `church_app` row. Church settings therefore stay a list of the apps a church actually chooses.

The web shell owns routes in `src/web/src/app` and groups them into menus in [`AppMenus.ts`](./contributing/adding-an-app.md#routes-and-navigation). It separates three scopes rather than folding them into one tab row: the **church workspace** (the active church's product apps, reached through the church switcher), **settings** (personal account plus the organization — Preferences, Churches, Users, Permissions — reached only from the avatar menu, with no church switcher or app tabs of its own), and **church settings** (one church's apps, roles and members, reached from Settings → Churches or, for the active church, a shortcut in the avatar menu). Organizations owns Preferences and the Users membership list. Churches owns the church directory and the per-church settings page. The Users package owns personal accounts.

Offering and enabling are [two separate gates](./contributing/adding-an-app.md#enabling-an-app-for-a-church). Public pages carry no church, so they check `appCatalog.offers(...)` alone; anything behind a church resolves `getEnabledApps()` for the active one.

### What a client lends an app

An app package never imports a router, an auth library, a transport or a server action. Each app names what it needs in `src/contracts/`, and the client passes what only it can supply:

| Need | How it arrives |
| --- | --- |
| Database, logger and object storage | `AppRuntime`, built in `src/web/src/libs/AppRuntime.ts` |
| Localized links and redirects | `NavigationProvider` from `@sundae/libs/navigation`, mounted once by `ShellNavigation` |
| Sign-in, sign-up and sign-out | `UsersAuthProvider` from `@sundae/app-users/ui`, mounted once by `ShellAuth` |
| Reactive auth state | Props from a client host, as in `OrganizationDashboardHost` |
| Server actions | Props from the server page, as on the churches dashboard and the counter |
| Page titles | A client's translator, passed to the app's metadata builder, which returns a `PageMetadata` |

A contract is also where a transport goes. `CounterForm` once called `fetch('/api/counter')` — a relative URL only a browser on the same origin can resolve. It now takes a `CounterActions` and leaves the trip to the client, which drives it with a server action while `./api` still exposes the same write over HTTP.

### What an app may import

An app depends on neither `next` nor `next-intl`: it translates through [`use-intl`](https://next-intl.dev/docs/environments/core-library), next-intl's framework-agnostic core, which the web client's existing provider already serves. `src/apps/**` is linted against both, so the rule holds rather than merely being written down.

The painting lives one level down, in `src/ui/web/`: DOM elements, Tailwind classes and `@sundae/design-system`, which is shadcn and Radix and therefore web-only. An app ships a portable core plus one renderer per platform, and the renderer names its platform in the export path. `src/ui/` itself stays portable — providers, hooks and metadata builders — and `src/apps/**` is linted against importing the design system anywhere but `src/ui/web/`.

A second client adds `src/ui/native/` beside it rather than bending the web one. Collapsing the two into a single universal renderer is the Tamagui question, and it is worth asking once there are two renderers to compare.

## Tenancy

An organization groups the churches it runs, and a church owns its members, apps and data. Nothing is limited to one of each: a user belongs to as many organizations as they are invited to, and to as many churches within one organization as they are given.

| Table | Owner | Holds |
| --- | --- | --- |
| `user`, `session`, `account`, `verification` | `@sundae/app-users` | Better Auth's core schema and the user's last workspace selection |
| `organization`, `organization_member`, `organization_invitation` | `@sundae/app-organizations` | Better Auth's organization plugin, under clearer table names |
| `organization_role` | `@sundae/app-organizations` | Custom roles a tenant defines, and the grant its default `member` carries |
| `church` | `@sundae/app-churches` | A church within an organization, with its own slug and time zone |
| `church_member` | `@sundae/app-churches` | Membership and role in one church; belonging to the organization grants nothing |
| `church_role` | `@sundae/app-churches` | Custom roles one church defines, in the same grant shape |
| `church_app` | `@sundae/app-churches` | Which optional apps that church runs, with the audit trail of who switched them on |

The church switcher lists accessible churches across organizations. The Churches page lists only churches the user can open in the current organization. With one accessible church, the header shows its name as text. An organization-level link keeps its original scope and offers a button to open the church. With one organization, Preferences offers a direct creation button in place of the organization switcher.

The URL selects the scope. Acme’s settings live at `/acme`, and its directory is `/acme/churches`, `/acme/users`, `/acme/permissions` — never under a church. North's workspace lives at `/acme/north/…`, one segment per product app it runs; a church with no app of its own redirects to its settings page instead. North's own settings page, reachable without switching to it, is `/acme/churches/{churchId}`. Personal settings live at `/account` across all workspaces.

The entrance at `/` sends signed-out visitors to `/sign-in`. Signed-in users without an organization start at `/onboarding`. They can follow an invitation or create an organization, then add a first church and choose its apps in church settings. They can also defer church setup and open the organization's settings. The onboarding page derives the current step from membership and church access, so refreshing after creation keeps the organization. Returning users go straight to their workspace or the organization chooser at `/organization`. Locale prefixes still come first, as in `/fr/acme/north`.

Organization and church URLs are generated from names. A numeric suffix avoids occupied addresses and reserved organization routes. Church slugs that match organization sections get a `~` prefix, so `/acme/~users` opens the church named `Users` and `/acme/users` opens the directory.

Better Auth identifies the user. The server resolves slugs against their current memberships, checks church access within that organization and passes explicit identifiers to permission checks and writes. The church settings page can target a different church in the same organization without changing the selection. Server actions verify the target again when saving.

An explicit switch or creation saves `last_organization_id` and `last_church_id` together on the user. Choosing an organization alone clears the saved church. Direct links, prefetches and automatic choices leave the preference unchanged. The app verifies access before resolving saved IDs to current slugs.

For a user with one organization, `/` opens the saved church if it is still accessible. Otherwise it opens the only accessible church, shows the Churches page for a choice of several, or opens the organization home if there are none. Access includes churches granted through an administrative role. With several organizations, the app restores the saved workspace or shows the organization chooser if the saved organization is unavailable.

### Roles and permissions

Every permission is declared as code. An app lists the resources it owns in `src/permissions/`, each namespaced to the app and separating `read` from `write`, and the catalog folds them into the one vocabulary a deployment can grant. Declaring a resource is all it takes to make it grantable, and to put it in front of whoever edits a role.

Two levels hold roles, and the roles are deliberately few:

| Level | Built in | Configurable |
| --- | --- | --- |
| Organization | `owner`, `admin`, `member` | `member`, plus any custom role |
| Church | `admin`, `member` | `member`, plus any custom role |

An owner and an admin hold everything declared, derived rather than stored, so neither falls behind a newly declared resource. Everything below them is a grant: a set of resources and the actions allowed on each, evaluated by plain containment in `allows`. One shape and one rule carry both levels, which is why one editor serves either.

Organization `owner` and `admin` resolve as church `admin` in every church their organization runs, so nobody can be locked out of a church their tenant owns. No other organization role reaches downward; a church is entered through `church_member`.

A church grant is narrowed to the apps that church runs, so a permission for an app it switched off decides nothing while the stored grant survives switching it back on.

## Configuration

`sundae.config.ts` describes the product; environment variables describe the machine it runs on.

```ts
export const sundaeConfig: SundaeConfig = {
  name: 'Sundae',
  i18n: { locales: ['en', 'fr', 'sv', 'ru'], defaultLocale: 'en' },
  settings: { allowSignup: true, apps: ['counter', 'songs', 'planner'] },
};
```

It is read at **build time**, so changing it takes a rebuild. Clients import it as `@sundae/config`; its shape is `SundaeConfig` from `@sundae/libs/config`. `settings` holds what a deployment allows: `apps` lists the optional apps only — platform apps are always offered — and `allowSignup` decides whether a visitor may create their own account.

The web server builds its catalog in `instrumentation.ts`, so it refuses to boot when `settings.apps` names an app no installed package provides.

`allowSignup: false` closes self-service registration in three places at once: the sign-in page drops its sign-up button, the proxy sends `/sign-up` back to `/sign-in`, and the `guardSignUp` hook in `src/web/src/libs/Auth.ts` refuses the Better Auth endpoint.

An invitation is the exception, since accepting one needs an account. An invitation link carries its identifier through the authentication pages: `/accept-invitation/<id>` sends a visitor without a session to `/sign-up?invitation=<id>` when the invited address has no account yet and to `/sign-in?invitation=<id>` when it has one, whatever the setting says. The invited address decides, not the deployment, so a first-time guest never lands on a password prompt it cannot answer, and the sign-up endpoint admits the request when that invitation is still open and was sent to the address being registered. Everything else stays closed, and the invited address is the only one the form will create.

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`), plus `S3_STORAGE_ENDPOINT`, `S3_STORAGE_ACCESS_KEY_ID` and `S3_STORAGE_SECRET_ACCESS_KEY` when `STORAGE_DRIVER` is `s3`.

## Database

`DATABASE_POOL_MAX` optionally limits the number of database connections per web server process. In development, connections to localhost or a loopback address default to `1`. Playwright sets the same limit explicitly. PGlite shares one PostgreSQL session across clients, so the pool queues concurrent queries. If you run PostgreSQL on localhost, set `DATABASE_POOL_MAX` to override this default.

Every table belongs to an app package, one file per table under `src/apps/<name>/src/db/schema/`. The repository-level `drizzle.config.ts` globs them all and writes one migration history in `migrations/`: edit a schema file, then run `mise run db:generate` and `mise run db:migrate`.

No schema is bound to the connection, so the relational query API (`db.query.<table>`) is unavailable everywhere. Stores pass the tables they own to `db.select()` and the rest of the query builder.

## Object storage

Files live outside the database, behind the `ObjectStorage` contract in `@sundae/libs/storage`. It names three operations — `put`, `get` and `remove` — and nothing else, so an app that stores a logo or an attachment never learns which service holds it.

Two drivers satisfy it. `createS3Storage` speaks plain S3, so the same code runs against the SeaweedFS container the development stack starts, a MinIO instance, AWS S3 or Cloudflare R2. `createFileStorage` keeps the objects in a directory instead, which is what the test suites and a host-run `mise run dev:pglite` use, and what a small single-node deployment can use to drop the storage service altogether. `STORAGE_DRIVER` chooses, `FILE_STORAGE_DIRECTORY` configures the second, and `S3_STORAGE_ENDPOINT`, `S3_STORAGE_REGION`, `S3_STORAGE_BUCKET`, `S3_STORAGE_ACCESS_KEY_ID` and `S3_STORAGE_SECRET_ACCESS_KEY` configure the first — required only when the driver is `s3`. `S3_STORAGE_FORCE_PATH_STYLE` stays on for gateways, which address a bucket as a URL path, and goes off for AWS and R2, which address it as a subdomain.

As with the database, libs never reads those variables: `src/web/src/libs/Storage.ts` validates them through `Env` and hands the client to apps as `AppRuntime.storage`.

### Choosing a backend

The contract is deliberately the S3 API's smallest useful subset, which is what makes the choice below a deployment's rather than the code's. Prices are list prices checked in December 2026 and move; treat the ranking, not the figures, as the finding.

| | Where it runs | Storage | Egress | What it costs you besides money |
| --- | --- | --- | --- | --- |
| **SeaweedFS** | A container beside the app | Your disk | Your bandwidth | One more process to run, back up and upgrade. Small binary, no JVM, S3 gateway built in. |
| **MinIO** | A container beside the app | Your disk | Your bandwidth | Same, with a larger operational surface and a console. AGPL, like Sundae. |
| **Cloudflare R2** | Cloudflare | $0.015/GB-month, rising to $0.0185 in 2027 | **Free** | An account and a second vendor. No versioning, Object Lock or object tags. |
| **AWS S3** | AWS | $0.023/GB-month | $0.09/GB after the first 100 GB a month | An account and a second vendor. Versioning, Object Lock, replication, IAM. |
| **`file` driver** | The app's own filesystem | Your disk | Your bandwidth | Nothing to run, but one machine only: two web containers would not see each other's uploads. |

**The recommendation is SeaweedFS for the bundled stack, R2 for a hosted one.** Sundae is self-hosted first, and a reference deployment that asks for no cloud account at all is worth more than a few cents a month. SeaweedFS over MinIO because the stack already needs PostgreSQL and a web container: the third process should be the small one. For a hosted deployment, R2's free egress decides it — churches serve the same logos, song charts and attachments to the same congregation week after week, so reads dwarf writes, and egress is the line item that grows. At 1 TB stored and 5 TB served a month, R2 is roughly $15 against S3's roughly $473, almost all of it transfer. S3 earns its price only where versioning, Object Lock or existing AWS infrastructure matter, none of which Sundae asks for.

The `file` driver is not a fourth option so much as the floor: it exists so the tests, a host-run build and a single-machine deployment need no storage service, and it stops being viable the moment the app runs on more than one machine.

Because every driver is reached through the same three operations, a deployment moves between them by copying the bucket and changing `STORAGE_DRIVER` and the `S3_STORAGE_*` values. Nothing in an app package changes.

### What a key looks like

Every object is filed under what owns it, outermost first, and the convention is the whole of it:

```
org/<organizationId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/planner-media/<fileId>
```

`buildObjectKey` and `parseObjectKey` in `@sundae/libs/storage/keys` are the only way keys are written and read. That subpath carries no driver, so a browser bundle can import it; `@sundae/libs/storage` reaches for the filesystem and is server-only.

A bucket policy can grant a tenant access to `org/<id>/*` alone. The application uses the ownership chain to identify the tenant and the resource segment to choose the access rules. It refuses unknown ownership chains.

A logo’s file name is a digest of the contents. Saving the same picture twice reuses one object, a replacement never lands on the key the old one held, and the object can be cached indefinitely because it can never change.

### Who may read an object

Planner uses a fresh ID for every file version. The storage route sends `planner-media` reads to `servePlannerMedia`, which checks the ownership chain, session, current membership and permissions on every request. For plan readers, the exact version must be attached to the current service type, plan or order item. Position restrictions also require a pending or accepted request, current eligibility and a matching service time. Keeping the URL grants no extra access. Full reads and single byte ranges use private, no-store responses. The file and S3 drivers support streamed uploads and bounded reads.

For logos, `canReadObject` in `src/web/src/libs/StorageAccess.ts` answers in two halves.

The ownership chain comes first and is the same for every object: the reader must be a member of the organization the key names, and must be able to reach the church when the chain names one. That half needs no knowledge of what the object is.

The `resource` segment then decides the object itself, through the `resourceRules` map in the same file. `logo` returns `true` — a logo is shown to everyone who can reach the organization or church wearing it. Anything private adds its own rule and is handed the reader (`userId`, `organizationId` and `churchId`) along with the parsed key, so it can read a permission, a role grant or a row of its own. **A resource with no rule is refused**, so a new kind of object opts in rather than inheriting the most generous answer in the file.

### Reading an object back

`/api/storage/<key>` serves objects, and `imageSource` in `src/web/src/libs/StoragePaths.ts` turns a stored key into that path. Reads go through the application rather than straight at the bucket: a self-hosted deployment keeps its storage off the public network, and a signed link would hand out access that outlives the session it came from — which is why `ObjectStorage` offers no way to mint one. A key that may not be read and a key that holds nothing both answer `404`, so the route never reveals what exists.

Keys are never accepted from a browser. The settings forms send the picture itself, and the action builds the key from what it is saving, so an upload can only land inside its own prefix. An unchanged logo does arrive as the key it already has; `storeLogo` in `src/web/src/libs/LogoStorage.ts` rebuilds that key from its file name and compares, which proves the owner chain, the resource and the name all belong to what is being saved. The object a save replaces is dropped once the row no longer points at it, and a newly written one is dropped again if the save itself fails.
