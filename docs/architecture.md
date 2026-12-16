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
    ui-web/          # shared library: design tokens and controls for web clients
```

All source lives under `src/`; the repository root holds configuration, `docs/` and `scripts/`.

## Core

`src/packages/core` holds what any client can reuse: validations, the platform Drizzle schema and database factory, the logger factory, shell translations, the configuration contract and the app registry. It is imported through subpaths such as `@sundae/core/validations`. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile.

Platform-specific code stays in the client that owns it. `src/web/src/libs` validates environment variables and injects them into the core factories, which never read `process.env`.

`src/packages/ui-web` holds what web clients share visually: the Tailwind theme today, accessible controls and reusable layouts as they are extracted. The web shell imports it as `@sundae/ui-web/theme.css`. It names the custom property it expects for each font family and the client defines them, the same injection pattern core uses for environment values. The tokens and the component specifications behind them are documented in [`DESIGN.md`](https://github.com/pewstack/sundae/blob/main/DESIGN.md).

## Product apps

Each product app is its own package under `src/apps/`, owning its tables, validations and translations, and receiving `db` and `logger` from its host. Installing the package makes an app available; the `apps` list in `sundae.config.ts` decides which installed apps the build runs. An identifier that no installed package provides fails the build. Routes and navigation stay in `src/web/src/app`, guarded by `apps.isEnabled(...)`: the registry decides availability, not page structure. `src/apps/counter` is the worked example; see [Adding a product app](/contributing/adding-an-app) for the full pattern.

## Configuration

`sundae.config.ts` describes the product; environment variables describe the machine it runs on.

```ts
export const sundaeConfig: SundaeConfig = {
  name: 'Sundae',
  i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
  apps: ['counter'],
};
```

It is read at **build time**, so changing it takes a rebuild. Clients import it as `@sundae/config`; its shape is `SundaeConfig` from `@sundae/core/config`.

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, for example `openssl rand -base64 32`).

## Database

Platform tables live in `src/packages/core/src/db/Schema.ts`, a product app's in `src/apps/<name>/src/db/Schema.ts`. Drizzle globs both: edit either, then run `mise run db:generate` and `mise run db:migrate`.

App tables are not registered on the core connection, so apps query them with `db.select()` rather than `db.query.<table>`.
