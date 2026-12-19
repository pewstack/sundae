# Architecture

Sundae is a Bun workspaces monorepo. It separates the clients people browse to from the apps a deployment runs:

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
  libs/              # framework: app registry, db and logger factories, navigation and config contracts
  design-system/     # First Light theme, web components and Storybook examples
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

Four layers sit behind that tree. The outermost one owns the environment it runs in, and each layer below it owns less of it:

| Layer | Path | Owns |
| --- | --- | --- |
| Deployment configuration | `sundae.config.ts` | Product name, locales and the optional apps a deployment offers, read at build time |
| Clients | `src/web/`, `src/mobile/` | Routes, server actions, shell chrome and translations, environment variables and auth wiring |
| Libs | `src/libs/` | App registry, database and logger factories, the navigation contract, the configuration contract. **No tables, no domain logic** |
| Apps | `src/apps/<name>/` | Their own tables, stores, validations, translations and UI; never import from a client |

For web UI, see the [component guide](/contributing/components) and the [First Light Storybook](https://pewstack.github.io/sundae/design-system/).

## Libs

`src/libs` holds the framework any client can reuse: the app registry, the database and logger factories, the navigation contract and the `SundaeConfig` contract. It is imported through subpaths such as `@sundae/libs/registry`, and it owns no tables and no domain logic, so nothing in it knows what a church or a user is.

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
  src/locales/{en,fr}.json   # → ./locales
  src/ui/                    # → ./ui (portable: providers, hooks, metadata)
  src/ui/web/                # → ./ui/web (the DOM renderer)
  src/api/                   # → ./api
  src/mcp/                   # → ./mcp (tools for connected AI tools)
```

[Adding a product app](./contributing/adding-an-app.md) walks through the pattern.

| Contract | Responsibility |
| --- | --- |
| [`AppDefinition`](./contributing/adding-an-app.md#app-schema) | The app declares its identity, permissions and dependencies. |
| `SundaeConfig` | The deployment offers installed apps to its churches in `sundae.config.ts`. |
| `AppCatalog` | Libs checks IDs, dependencies and permissions once, over the apps a deployment offers. |
| `church_app` | Each church records which offered apps it runs; `resolveEnabledApps` drops any whose dependency is off. |
| `AppRuntime` | The host supplies `db` and `logger` to the app. |
| `PageMetadata` | The app describes a page's head; the host decides what to do with it. |

### Platform apps

Users, Organizations and Churches carry the platform itself, so their definitions set `required`. A required app is offered whether or not `sundae.config.ts` names it, always runs for every church, cannot be switched off, and records no `church_app` row. Church settings therefore stay a list of the apps a church actually chooses.

The web shell owns routes and navigation in `src/web/src/app`, declaring where each app mounts in [`AppMenus.ts`](./contributing/adding-an-app.md#routes-and-navigation), where a section may point at another app's page.

Offering and enabling are [two separate gates](./contributing/adding-an-app.md#enabling-an-app-for-a-church). Public pages carry no church, so they check `appCatalog.offers(...)` alone; anything behind a church resolves `getEnabledApps()` for the active one.

### What a client lends an app

An app package never imports a router, an auth library, a transport or a server action. Each app names what it needs in `src/contracts/`, and the client passes what only it can supply:

| Need | How it arrives |
| --- | --- |
| Database and logger | `AppRuntime`, built in `src/web/src/libs/AppRuntime.ts` |
| Localized links and redirects | `NavigationProvider` from `@sundae/libs/navigation`, mounted once by `ShellNavigation` |
| Sign-in, sign-up and sign-out | `UsersAuthProvider` from `@sundae/app-users/ui`, mounted once by `ShellAuth` |
| Reactive auth state | Props from a client host, as in `OrganizationDashboardHost` |
| Server actions | Props from the server page, as on the churches dashboard and the counter |
| Page titles | A client's translator, passed to the app's metadata builder, which returns a `PageMetadata` |

A contract is also where a transport goes. `CounterForm` once called `fetch('/api/counter')` — a relative URL only a browser on the same origin can resolve. It now takes a `CounterActions` and leaves the trip to the client, which drives it with a server action while `./api` still exposes the same write over HTTP.

### The MCP connector

An external AI tool reads church data over [Model Context Protocol](https://modelcontextprotocol.io), and the same split holds: an app declares capabilities, a client serves them.

| Piece | Home | Why |
| --- | --- | --- |
| `McpTool`, `defineMcpTool`, `resolveMcpTools`, `authorizeMcpTool` | `@sundae/libs/mcp` | A contract every app and every host shares, with no DOM, transport or domain logic |
| Tool declarations | each app's `./mcp` | A tool reads one domain's data, so it belongs to that domain |
| `mcp.connector` permission and the connected-clients setting | `@sundae/app-mcp` | Connecting an outside model to a church is its own domain, with its own grant and its own settings UI |
| JSON-RPC transport, token verification, server construction | the client (`src/web/src/libs/McpServer.ts`) | Only a client owns transport and authentication |

A tool's `run` returns plain data and takes an `AppRuntime`; it never learns that MCP exists, exactly as `CounterForm` never learns which transport carries an increment. The host turns the result into MCP content.

Authorization reuses the permission model rather than adding a second one. A tool names the resource and action it needs, the same pair a role is granted, and `authorizeMcpTool` refuses unless three things hold: the role grants `mcp.connector` read in that church, the church runs the tool's app, and the role grants the tool's own resource. Nothing is carried between calls — the token names a user, every tool names a church, and access is resolved again each time.

Tokens come from Better Auth acting as an OAuth 2.1 provider (`@better-auth/mcp`), so a connected tool holds no password and an administrator can cut it off from **Organization**. Because the auth instance is mounted at `/api/auth` while the RFC 9728 and RFC 8414 discovery documents belong at the origin root, two thin routes under `src/web/src/app/.well-known/` hand those requests to it unchanged.

### What an app may import

An app depends on neither `next` nor `next-intl`: it translates through [`use-intl`](https://next-intl.dev/docs/environments/core-library), next-intl's framework-agnostic core, which the web client's existing provider already serves. `src/apps/**` is linted against both, so the rule holds rather than merely being written down.

The painting lives one level down, in `src/ui/web/`: DOM elements, Tailwind classes and `@sundae/design-system`, which is shadcn and Radix and therefore web-only. An app ships a portable core plus one renderer per platform, and the renderer names its platform in the export path. `src/ui/` itself stays portable — providers, hooks and metadata builders — and `src/apps/**` is linted against importing the design system anywhere but `src/ui/web/`.

A second client adds `src/ui/native/` beside it rather than bending the web one. Collapsing the two into a single universal renderer is the Tamagui question, and it is worth asking once there are two renderers to compare.

## Tenancy

An organization groups the churches it runs, and a church owns its members, apps and data. Nothing is limited to one of each: a user belongs to as many organizations as they are invited to, and to as many churches within one organization as they are given.

| Table | Owner | Holds |
| --- | --- | --- |
| `user`, `session`, `account`, `verification` | `@sundae/app-users` | Better Auth's core schema, plus `active_church_id` on the session |
| `organization`, `organization_member`, `organization_invitation` | `@sundae/app-organizations` | Better Auth's organization plugin, under clearer table names |
| `organization_role` | `@sundae/app-organizations` | Custom roles a tenant defines, and the grant its default `member` carries |
| `church` | `@sundae/app-churches` | A church within an organization, with its own slug and time zone |
| `church_member` | `@sundae/app-churches` | Membership and role in one church; belonging to the organization grants nothing |
| `church_role` | `@sundae/app-churches` | Custom roles one church defines, in the same grant shape |
| `church_app` | `@sundae/app-churches` | Which optional apps that church runs, with the audit trail of who switched them on |

The session holds only `active_church_id`: membership and role are re-read on each request, so revoked access applies to an open tab.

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
  i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
  apps: ['counter'],
};
```

It is read at **build time**, so changing it takes a rebuild. Clients import it as `@sundae/config`; its shape is `SundaeConfig` from `@sundae/libs/config`. `apps` lists the optional apps only — platform apps are always offered.

The web server builds its catalog in `instrumentation.ts`, so it refuses to boot when `apps` names an app no installed package provides.

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`).

## Database

Every table belongs to an app package, one file per table under `src/apps/<name>/src/db/schema/`. The repository-level `drizzle.config.ts` globs them all and writes one migration history in `migrations/`: edit a schema file, then run `mise run db:generate` and `mise run db:migrate`.

No schema is bound to the connection, so the relational query API (`db.query.<table>`) is unavailable everywhere. Stores pass the tables they own to `db.select()` and the rest of the query builder.
