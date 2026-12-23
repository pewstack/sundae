# Adding a client

A client is a surface that runs the product: `src/web/` today, `src/mobile/` (React Native) later. Clients are siblings and share code through `src/libs/`, `src/design-system/` and `src/apps/`, never through each other.

::: warning
Only the web client exists, so these steps are the expected convention and have not been tried on a second client.
:::

## Rules

- The client owns its routes or screens, its `Env.ts` and its `@/` alias.
- Environment variables are validated in the client and injected into the libs factories and apps. Nothing else reads `process.env`.
- Shared code comes from `@sundae/libs` subpaths, the root `sundae.config.ts` (via `@sundae/config`) and `@sundae/app-*` packages.
- Every app export is portable. The one platform-bound export names its platform: `./ui/web` paints with DOM elements, Tailwind classes and `@sundae/design-system`. A non-web client takes `./definition`, `./db`, `./queries`, `./contracts`, `./validations`, `./locales`, `./api` and `./ui` as they are, skips `./ui/web`, and adds a `./ui/<platform>` of its own.
- The client lends apps what only it has: an `AppRuntime`, navigation through `NavigationProvider` from `@sundae/libs/navigation`, and its auth calls, server actions and requests through each app's `./contracts`.
- Apps translate with `use-intl`. A web client's next-intl provider already serves them; any other client mounts use-intl's `IntlProvider` itself.

## Steps

1. Create the directory (for example `src/mobile/`) with a `package.json` that depends on `@sundae/libs` as `workspace:*`, plus the `@sundae/app-*` packages it renders. The platform apps — users, organizations and churches — are not optional.
2. Add the directory to `packages` in `pnpm-workspace.yaml` and run `pnpm install`.
3. Add a `tsconfig.json` extending `../../tsconfig.base.json`, with `@sundae/config` mapped to `../../sundae.config.ts` in `paths`. Mirror that alias in the bundler (Metro or Babel for React Native). Include `dom` in `lib` only for browser clients.
4. Add an `Env.ts` that validates the client's variables, and build `db`, `logger`, `storage` and an `AppRuntime` from the libs factories. See `src/web/src/libs/` for the web version.
5. Build the app catalog from `sundaeConfig.settings.apps`, as in `src/web/src/libs/Apps.ts`, and guard every app-provided screen with `appCatalog.offers(...)`.
6. Merge the client's own catalogue with each app's `loadMessages(locale)`, as in `src/web/src/libs/I18n.ts`. The client owns its chrome translations; every app ships its own namespaces.
7. Register it in the tooling:
   - `mise.toml`: add `tsc -p src/mobile --pretty` to `check:types`, and dev and build tasks following `dev:next` and `build:next`.
   - `vitest.config.ts`: add the client to the unit project and coverage `include` globs.
   - `knip.config.ts` and the CI cache key in `.github/workflows/CI.yml`: update if `check:deps` or the build need it.
8. Replace the placeholder `README.md` and update the layout diagram in the root `README.md` and `docs/index.md`.
