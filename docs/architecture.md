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
  libs/              # framework: app registry, db, logger, email and storage factories, navigation and config contracts
  design-system/     # First Light theme, web components and Storybook examples
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

Four layers sit behind that tree, each owning less of its environment than the one above:

| Layer | Path | Owns |
| --- | --- | --- |
| Deployment configuration | `sundae.config.ts` | Product name, locales and the settings a deployment chooses, read at build time |
| Clients | `src/web/`, `src/mobile/` | Routes, server actions, shell chrome and translations, environment variables and auth wiring |
| Libs | `src/libs/` | App registry, database, logger, email and object storage factories, the navigation contract, the configuration contract. **No tables, no domain logic** |
| Apps | `src/apps/<name>/` | Their own tables, stores, validations, translations and UI; never import from a client |

Three subjects have pages of their own:

- [Tenancy](./architecture/tenancy.md) — organizations, churches, URLs, roles and permissions.
- [Object storage](./architecture/storage.md) — the `ObjectStorage` contract, key conventions and read access.
- [Choosing a storage backend](./architecture/choosing-a-backend.md) — what to run behind that contract.

For web UI, see the [component guide](/contributing/components) and the [First Light Storybook](https://pewstack.github.io/sundae/design-system/).

## Libs

`src/libs` is the framework any client can reuse: the app registry, the database, logger, email and object storage factories, the navigation contract and the `SundaeConfig` contract. Clients import it through subpaths such as `@sundae/libs/registry`. It owns no tables and no domain logic, so nothing in it knows what a church or a user is.

The React it holds is contracts only. `@sundae/libs/navigation` is a provider and a hook that render their children and paint nothing. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile, and so does a stray `<div>`.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the libs factories, which never read `process.env`.

The server-only `@sundae/libs/email` factories send one plain-text message at a time. The web client selects a [delivery driver](./self-hosting.md#email) and sender address in `src/web/src/libs/Email.ts`. Callers supply the localized subject, body, recipient and idempotency key. A successful send means the provider accepted the message. It can still bounce.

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
  src/mcp/                   # → ./mcp (tools for connected AI tools)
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

The web shell owns routes in `src/web/src/app` and groups them into menus in [`AppMenus.ts`](./contributing/adding-an-app.md#routes-and-navigation). It keeps three scopes apart rather than folding them into one tab row:

- **Church workspace** — the active church's product apps, reached through the church switcher.
- **Settings** — personal account plus the organization (Preferences, Churches, Users, Permissions), reached only from the avatar menu, with no church switcher or app tabs of its own.
- **Church settings** — one church's apps, roles and members, reached from Settings → Churches, or from the avatar menu for the active church.

Organizations owns Preferences and the Users membership list. Churches owns the church directory and the per-church settings page. Users owns personal accounts.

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

Transport belongs in a contract too. `CounterForm` takes a `CounterActions` instead of calling `fetch('/api/counter')` — a relative URL only a browser on the same origin can resolve. The client makes the trip with a server action, while `./api` still exposes the same write over HTTP.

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

Anything that paints lives one level down, in `src/ui/web/`: DOM elements, Tailwind classes and `@sundae/design-system`, which is shadcn and Radix and therefore web-only. An app ships a portable core plus one renderer per platform, and the renderer names its platform in the export path. `src/ui/` itself stays portable — providers, hooks and metadata builders — and lint keeps the design system out of everything but `src/ui/web/`.

A second client adds `src/ui/native/` beside the web renderer rather than bending it. Whether to collapse the two into one universal renderer — the Tamagui question — is worth deciding once there are two renderers to compare.

## Configuration

`sundae.config.ts` describes the product; environment variables describe the machine it runs on.

```ts
export const sundaeConfig: SundaeConfig = {
  name: 'Sundae',
  i18n: { locales: ['en', 'fr', 'sv', 'ru'], defaultLocale: 'en' },
  settings: { allowSignup: true, apps: ['counter'] },
};
```

It is read at **build time**, so changing it takes a rebuild. Clients import it as `@sundae/config`; its shape is `SundaeConfig` from `@sundae/libs/config`. In `settings`, `apps` lists the optional apps only — platform apps are always offered — and `allowSignup` decides whether a visitor may create their own account.

The web server builds its catalog in `instrumentation.ts`, so it refuses to boot when `settings.apps` names an app no installed package provides.

`allowSignup: false` closes self-service registration in three places at once: the sign-in page drops its sign-up button, the proxy sends `/sign-up` back to `/sign-in`, and the `guardSignUp` hook in `src/web/src/libs/Auth.ts` refuses the Better Auth endpoint.

An invitation is the exception, since accepting one needs an account. Whatever the setting says, `/accept-invitation/<id>` sends a visitor without a session to `/sign-up?invitation=<id>` when the invited address has no account yet, and to `/sign-in?invitation=<id>` when it has one. The sign-up endpoint admits the request while that invitation is still open and was sent to the address being registered. That address is the only one the form will create; everything else stays closed.

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`), plus `S3_STORAGE_ENDPOINT`, `S3_STORAGE_ACCESS_KEY_ID` and `S3_STORAGE_SECRET_ACCESS_KEY` when `STORAGE_DRIVER` is `s3`.

## Database

Every table belongs to an app package, one file per table under `src/apps/<name>/src/db/schema/`. The repository-level `drizzle.config.ts` globs them all and writes one migration history in `migrations/`: edit a schema file, then run `mise run db:generate` and `mise run db:migrate`.

No schema is bound to the connection, so the relational query API (`db.query.<table>`) is unavailable everywhere. Stores pass the tables they own to `db.select()` and the rest of the query builder.

`DATABASE_POOL_MAX` optionally limits the number of database connections per web server process. Playwright sets it to `1` because PGlite shares one PostgreSQL session across clients, which lets browser tests run in parallel while the pool queues their queries.
