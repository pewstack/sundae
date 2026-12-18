# Architecture

Sundae is a Bun workspaces monorepo. It separates the clients people browse to from the product apps a deployment switches on:

```
sundae.config.ts     # what this deployment is: product name, locales, apps
src/
  web/               # client: Next.js (React, browser)
  mobile/            # client: React Native (Expo) — placeholder, not scaffolded
  apps/
    counter/         # product app: @sundae/app-counter
  packages/
    ui-web/          # First Light theme, components and Storybook examples
    core/            # shared library: pure TypeScript, no DOM, no React Native
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

Four layers sit behind that tree. The outermost one owns the environment it runs in, and each layer below it owns less of it:

| Layer | Path | Owns |
| --- | --- | --- |
| Deployment configuration | `sundae.config.ts` | Product name, locales and the apps a deployment offers, read at build time |
| Clients | `src/web/`, `src/mobile/` | Routes, navigation, environment variables and auth wiring; injects configuration into the core factories |
| Core | `src/packages/core/` | Platform schema, database and logger factories, validations, app catalog and church persistence; no DOM and no `process.env` |
| Product apps | `src/apps/<name>/` | Their own tables, validations, translations and UI; never import from a client |

For web UI, see the [component guide](/contributing/components) and the [First Light Storybook](https://pewstack.github.io/sundae/design-system/).

## Core

`src/packages/core` holds what any client can reuse: validations, the platform Drizzle schema and database factory, the logger factory, shell translations, the configuration contract, the app catalog and church persistence. It is imported through subpaths such as `@sundae/core/validations`, and the split matters: `@sundae/core/apps` stays free of database code so a client component can read the catalog, while the stores sit behind `@sundae/core/apps/store` and `@sundae/core/churches`. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the core factories, which never read `process.env`.

## Product apps

Each package under `src/apps/` owns its tables, validations, translations and UI. [Adding a product app](./contributing/adding-an-app.md) walks through Counter's pattern.

| Contract | Responsibility |
| --- | --- |
| [`AppDefinition`](./contributing/adding-an-app.md#app-schema) | The app declares its identity, permissions and dependencies. |
| `SundaeConfig` | The deployment offers installed apps to its churches in `sundae.config.ts`. |
| `AppCatalog` | Core checks IDs, dependencies and permissions once, over the apps a deployment offers. |
| `church_app` | Each church records which offered apps it runs; `resolveEnabledApps` drops any whose dependency is off. |
| `AppRuntime` | The host supplies `db` and `logger` to the app. |

The web shell owns routes and navigation in `src/web/src/app`, declaring where each app mounts in [`AppMenus.ts`](./contributing/adding-an-app.md#routes-and-navigation), where a section may point at another app's page.

Offering and enabling are [two separate gates](./contributing/adding-an-app.md#enabling-an-app-for-a-church). Public pages carry no church, so they check `appCatalog.offers(...)` alone; anything behind a church resolves `getEnabledApps()` for the active one.

## Tenancy

An organization groups the churches it runs, and a church owns its members, apps and data.

| Table | Holds |
| --- | --- |
| `organization`, `member`, `invitation` | Better Auth's organization plugin, unchanged |
| `church` | A church within an organization, with its own slug and time zone |
| `church_member` | Membership and role in one church; belonging to the organization grants nothing |
| `church_app` | Which apps that church runs, with the audit trail of who switched them on |

The session holds only `active_church_id`: membership and role are re-read on each request, so revoked access applies to an open tab.

## Configuration

`sundae.config.ts` describes the product; environment variables describe the machine it runs on.

```ts
export const sundaeConfig: SundaeConfig = {
  name: 'Nextjs Starter',
  i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
  apps: ['counter'],
};
```

It is read at **build time**, so changing it takes a rebuild. Clients import it as `@sundae/config`; its shape is `SundaeConfig` from `@sundae/core/config`.

The web server builds its catalog in `instrumentation.ts`, so it refuses to boot when `apps` names an app no installed package provides.

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`).

## Database

Platform tables live in `src/packages/core/db/Schema.ts`, a product app's in `src/apps/<name>/src/db/Schema.ts`. Drizzle globs both: edit either, then run `mise run db:generate` and `mise run db:migrate`.

App tables are not registered on the core connection, so apps query them with `db.select()` rather than `db.query.<table>`.
