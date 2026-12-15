# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

## Repository layout

Sundae is a Bun workspaces monorepo. It separates two different meanings of the
word "app": the **clients** people install or browse to, and the **product apps**
a deployment switches on.

```
sundae.config.ts     # what this deployment is: product name, locales, apps
src/
  web/               # client: Next.js (React, browser)
  mobile/            # client: React Native (Expo) — placeholder, not scaffolded
  packages/
    core/            # pure TypeScript: no DOM, no React Native
    apps/
      counter/       # product app: @sundae/app-counter
```

All source lives under `src/`. The repository root holds only configuration:
`sundae.config.ts`, the tooling configs, `docs/` and `scripts/`.

`src/packages/core` holds everything a client of any kind can reuse: Zod
validations, the platform Drizzle schema and database connection factory, the
logger factory, the shell translation catalogues, the configuration contract,
and the app registry. Its `tsconfig.json` deliberately omits the `dom` library,
so a stray `window` or `document` fails to compile.

Anything platform-specific stays in the client that owns it. `src/web/src/libs`
validates environment variables and injects them into the core factories, which
never read `process.env` themselves.

## Configuration file

`sundae.config.ts` at the repository root describes the deployment itself —
what is true of the product rather than of the machine it runs on:

```ts
export const sundaeConfig: SundaeConfig = {
  name: 'Nextjs Starter',
  i18n: { locales: ['en', 'fr'], defaultLocale: 'en' },
  apps: ['counter'],
};
```

It is read at **build time**, so changing it takes a rebuild. Secrets and
per-machine values stay in environment variables; see
[Environment variables](#environment-variables).

Clients reach it through the `@sundae/config` alias, which every client maps to
this one file. Its shape is `SundaeConfig` from `@sundae/core/config`, so web
and mobile agree on it without either owning it.

## Product apps

People, Services, Check-Ins, Calendar and the like are each a package under
`src/packages/apps/`, published as `@sundae/app-<name>`. An app owns its routes'
content, its tables, its validations and its translations. It receives `db` and
`logger` from its host as an `AppRuntime` and never reads `process.env`.

Installing the package makes an app **available**; the `apps` list in
`sundae.config.ts` decides which installed apps the build actually **runs**. An
identifier that no installed package provides fails the build rather than
silently doing nothing.

The shell still owns information architecture: routes live in `src/web/src/app`
and navigation entries in the layouts, each guarded by `apps.isEnabled(...)`.
The registry decides availability, not page structure.

`src/packages/apps/counter` is the worked example — see its `README.md`.

### Adding a product app

1. Copy the shape of `src/packages/apps/counter` into
   `src/packages/apps/<name>`, named `@sundae/app-<name>`, exporting at least
   `./definition`.
2. Register it in `installed` in `src/web/src/libs/Apps.ts`, add it to
   `transpilePackages` in `src/web/next.config.ts`, and depend on it from
   `src/web/package.json`.
3. Add thin route files under `src/web/src/app` that guard on
   `apps.isEnabled(<app>.id)` and render the package's exports.
4. If it has translations, merge its catalogue in `src/web/src/libs/I18n.ts`,
   intersect its `Messages` in `src/web/src/types/I18n.ts`, and add a line to
   the `check:i18n` task in `mise.toml`.
5. Register its `tsconfig.json` in the `check:types` task in `mise.toml`.
6. Add its identifier to `apps` in `sundae.config.ts` to switch it on.

### Adding a client

1. Create the directory (for example `src/mobile/`) with its own
   `package.json`.
2. Add it to `workspaces` in the root `package.json`.
3. Depend on `"@sundae/core": "workspace:*"` and import from its subpaths, for
   example `@sundae/core/validations`.
4. Add a `tsconfig.json` extending `../../tsconfig.base.json`, map
   `@sundae/config` to `../../sundae.config.ts` in its `paths`, and register it
   in the `check:types` task in `mise.toml`.

## Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
mise run dev
```

`mise run` installs dependencies with `bun install` first whenever `package.json` or `bun.lock` changed. Run `mise deps` to do it manually.

Open http://localhost:3000. A local PGlite database is created automatically.

All available tasks are defined in `mise.toml`; list them with `mise tasks`.

## Environment variables

Environment variables are validated in `src/web/src/libs/Env.ts`. Local development defaults live in the `[env]` section of `mise.toml`.

In production, set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_SECRET` (at least 32 characters, e.g. `openssl rand -base64 32`) in the deployment environment. What the product is, rather than where it runs, belongs in `sundae.config.ts` instead.

## Database

Platform tables live in `src/packages/core/src/db/Schema.ts`; a product app's tables live in `src/packages/apps/<name>/src/db/Schema.ts`. Drizzle globs both, so edit either and run `mise run db:generate` and `mise run db:migrate`.

App tables are not registered on the core connection, so apps query them with the query builder (`db.select()`) rather than `db.query.<table>`.

## License

AGPL-3.0. See [LICENSE](LICENSE). Portions derived from Next.js Boilerplate remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
