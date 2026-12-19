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
  packages/
    ui-web/          # First Light theme, components, shared navigation and Storybook examples
    libs/            # framework: app registry, database and logger factories, config contract
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

Four layers sit behind that tree. The outermost one owns the environment it runs in, and each layer below it owns less of it:

| Layer | Path | Owns |
| --- | --- | --- |
| Deployment configuration | `sundae.config.ts` | Product name, locales and the optional apps a deployment offers, read at build time |
| Clients | `src/web/`, `src/mobile/` | Routes, server actions, shell chrome and translations, environment variables and auth wiring |
| Libs | `src/packages/libs/` | App registry, database and logger factories, the configuration contract. **No tables, no domain logic** |
| Apps | `src/apps/<name>/` | Their own tables, stores, validations, translations and UI; never import from a client |

For web UI, see the [component guide](/contributing/components) and the [First Light Storybook](https://pewstack.github.io/sundae/design-system/).

## Libs

`src/packages/libs` holds the framework any client can reuse: the app registry, the database and logger factories and the `SundaeConfig` contract. It is imported through subpaths such as `@sundae/libs/registry`, and it owns no tables and no domain logic, so nothing in it knows what a church or a user is. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the libs factories, which never read `process.env`.

## Apps

Every domain is an app package, and they all take the same shape:

```
src/apps/<name>/
  src/Definition.ts          # → ./definition
  src/db/schema/<Table>.ts   # one file per table
  src/db/index.ts            # → ./db
  src/stores/                # → ./store
  src/validations/           # → ./validations
  src/locales/{en,fr}.json   # → ./locales
  src/ui/                    # → ./ui
  src/api/                   # → ./api
```

[Adding a product app](./contributing/adding-an-app.md) walks through the pattern.

| Contract | Responsibility |
| --- | --- |
| [`AppDefinition`](./contributing/adding-an-app.md#app-schema) | The app declares its identity, permissions and dependencies. |
| `SundaeConfig` | The deployment offers installed apps to its churches in `sundae.config.ts`. |
| `AppCatalog` | Libs checks IDs, dependencies and permissions once, over the apps a deployment offers. |
| `church_app` | Each church records which offered apps it runs; `resolveEnabledApps` drops any whose dependency is off. |
| `AppRuntime` | The host supplies `db` and `logger` to the app. |

### Platform apps

Users, Organizations and Churches carry the platform itself, so their definitions set `required`. A required app is offered whether or not `sundae.config.ts` names it, always runs for every church, cannot be switched off, and records no `church_app` row. Church settings therefore stay a list of the apps a church actually chooses.

The web shell owns routes and navigation in `src/web/src/app`, declaring where each app mounts in [`AppMenus.ts`](./contributing/adding-an-app.md#routes-and-navigation), where a section may point at another app's page.

Offering and enabling are [two separate gates](./contributing/adding-an-app.md#enabling-an-app-for-a-church). Public pages carry no church, so they check `appCatalog.offers(...)` alone; anything behind a church resolves `getEnabledApps()` for the active one.

### What a client lends an app

An app package never imports a router, an auth library or a server action. The client passes what only it can supply:

| Need | How it arrives |
| --- | --- |
| Database and logger | `AppRuntime`, built in `src/web/src/libs/AppRuntime.ts` |
| Localized links and redirects | `NavigationProvider` from `@sundae/ui-web/navigation`, mounted once by `ShellNavigation` |
| Sign-in, sign-up and sign-out | `UsersAuthProvider` from `@sundae/app-users/ui`, mounted once by `ShellAuth` |
| Reactive auth state | Props from a client host, as in `OrganizationDashboardHost` |
| Server actions | Props from the server page, as on the churches dashboard |

## Tenancy

An organization groups the churches it runs, and a church owns its members, apps and data.

| Table | Owner | Holds |
| --- | --- | --- |
| `user`, `session`, `account`, `verification` | `@sundae/app-users` | Better Auth's core schema, plus `active_church_id` on the session |
| `organization`, `organization_member`, `organization_invitation`, `team`, `team_member` | `@sundae/app-organizations` | Better Auth's organization plugin, under clearer table names |
| `church` | `@sundae/app-churches` | A church within an organization, with its own slug and time zone |
| `church_member` | `@sundae/app-churches` | Membership and role in one church; belonging to the organization grants nothing |
| `church_app` | `@sundae/app-churches` | Which optional apps that church runs, with the audit trail of who switched them on |

The session holds only `active_church_id`: membership and role are re-read on each request, so revoked access applies to an open tab.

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
