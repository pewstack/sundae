# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

## Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
mise run dev
```

Open http://localhost:3000. A local PGlite database is created automatically. `mise run` reinstalls dependencies whenever `package.json` or `bun.lock` changed. All tasks live in `mise.toml`; list them with `mise tasks`.

## Repository layout

A Bun workspaces monorepo. "App" means two things here: the **clients** people browse to, and the **product apps** a deployment switches on.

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

All source lives under `src/`; the root holds configuration, `docs/` and `scripts/`.

`src/packages/core` holds what any client can reuse: validations, the platform Drizzle schema and database factory, the logger factory, shell translations, the configuration contract and the app registry. Its `tsconfig.json` omits the `dom` library, so a stray `window` fails to compile. Platform-specific code stays in the client that owns it — `src/web/src/libs` validates environment variables and injects them into the core factories, which never read `process.env`.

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

Environment variables are validated in `src/web/src/libs/Env.ts`, with local defaults in the `[env]` section of `mise.toml`. In production set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL` and `BETTER_AUTH_SECRET` (32+ characters, e.g. `openssl rand -base64 32`).

## Product apps

People, Services, Check-Ins, Calendar and the like are each a package under `src/apps/`, published as `@sundae/app-<name>`. An app owns its tables, validations, translations and UI, and receives `db` and `logger` from its host as an `AppRuntime`.

Installing the package makes an app **available**; the `apps` list in `sundae.config.ts` decides which ones the build **runs**. An identifier no installed package provides fails the build. Routes and navigation stay in `src/web/src/app`, guarded by `apps.isEnabled(...)`: the registry decides availability, not page structure.

`src/apps/counter` is the worked example — see its `README.md`.

Step-by-step guides: [adding a product app](docs/contributing/adding-an-app.md) and [adding a client](docs/contributing/adding-a-client.md).

### Adding a product app

1. Copy the shape of `src/apps/counter` into `src/apps/<name>` as `@sundae/app-<name>`, exporting at least `./definition`.
2. Depend on it from `src/web/package.json`, list it in `transpilePackages` in `src/web/next.config.ts` and in `installed` in `src/web/src/libs/Apps.ts`.
3. Add thin route files under `src/web/src/app` that guard on `apps.isEnabled(<app>.id)`.
4. For translations: merge the catalogue in `src/web/src/libs/I18n.ts`, intersect `Messages` in `src/web/src/types/I18n.ts`, add a `check:i18n` line in `mise.toml`.
5. Register its `tsconfig.json` in `check:types` in `mise.toml`.
6. Add its identifier to `apps` in `sundae.config.ts`.

### Adding a client

Create the directory with its own `package.json`, add it to `workspaces` in the root `package.json`, depend on `"@sundae/core": "workspace:*"`, and add a `tsconfig.json` that extends `../../tsconfig.base.json`, maps `@sundae/config` to `../../sundae.config.ts`, and is registered in `check:types` in `mise.toml`.

## Database

Platform tables live in `src/packages/core/src/db/Schema.ts`, a product app's in `src/apps/<name>/src/db/Schema.ts`. Drizzle globs both: edit either, then run `mise run db:generate` and `mise run db:migrate`.

App tables are not registered on the core connection, so apps query them with `db.select()` rather than `db.query.<table>`.

## License

AGPL-3.0. See [LICENSE](LICENSE). Portions derived from Next.js Boilerplate remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
