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
    core/            # shared library: pure TypeScript, no DOM, no React Native
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

## Core

`src/packages/core` holds what any client can reuse: validations, the platform Drizzle schema and database factory, the logger factory, shell translations, the configuration contract and the app registry. It is imported through subpaths such as `@sundae/core/validations`. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the core factories, which never read `process.env`.

## Product apps

Each package under `src/apps/` owns its tables, validations, translations and UI. [Adding a product app](./contributing/adding-an-app.md) follows the pattern used by Counter.

| Contract | Responsibility |
| --- | --- |
| [`AppDefinition`](./contributing/adding-an-app.md#app-definition) | The app declares its identity, destinations, dependencies and contributions. |
| `SundaeConfig` | The deployment selects installed apps in `sundae.config.ts`. |
| `AppRegistry` | Core checks dependencies, combines menu sections and filters links using the client's access checks. |
| `AppRuntime` | The host supplies `db` and `logger` to the app. |

The web shell owns routes and navigation in `src/web/src/app`. Apps opt into [navigation contributions](./contributing/adding-an-app.md#navigation-contributions) by name. The shell checks access to the host and contributor independently and guards routes with `apps.isEnabled(...)`.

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

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`).

## Database

Platform tables live in `src/packages/core/src/db/Schema.ts`, a product app's in `src/apps/<name>/src/db/Schema.ts`. Drizzle globs both: edit either, then run `mise run db:generate` and `mise run db:migrate`.

App tables are not registered on the core connection, so apps query them with `db.select()` rather than `db.query.<table>`.
