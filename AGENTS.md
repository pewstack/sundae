# AGENTS

## Layout
pnpm workspaces monorepo. All source lives under `src/`; the root holds configuration, `migrations/`, `docs/` and `scripts/` only. Clients: `src/web/` (Next.js), `src/mobile/` (placeholder). Framework: `src/libs/` (pure TypeScript, no DOM, no React Native). Design system: `src/design-system/`. Apps: `src/apps/<name>/`, published as `@sundae/app-<name>`.
- Every package ships from its own `src/` (`src/libs/src/…`, `src/apps/<name>/src/…`).
- `src/libs` is the framework only: app registry, DB, logger and object storage factories, the navigation and `SundaeConfig` contracts. **No tables, no domain logic, no translations.** It imports nothing from an app.
- Libs exposes subpaths (`@sundae/libs/registry`, `/db`, `/logger`, `/navigation`, `/config`, `/storage`, `/storage/keys`); add new ones to its `exports` map.
- `/storage` holds the drivers and is server-only; `/storage/keys` is the key convention alone, so a browser bundle may import it. Build and read keys only with `buildObjectKey` and `parseObjectKey`: an object is filed under what owns it, as `org/<id>/…` or `org/<id>/church/<id>/…`, so a bucket policy can scope a tenant to its prefix.
- Any static or media file an app handles — logos, uploads, generated exports — is written to the object store under its owner's key, never inlined as a data URL in a database column and never checked into the repo. Read it back through `/api/storage/[...key]`, not a direct bucket URL.
- Libs may hold React contracts (providers, hooks) but never a component: its tsconfig omits `dom`, so a host element fails to compile.
- Every domain is an app, including users, organizations and churches. Put code in an app package, not in libs.
- Libs and app packages take configuration as arguments; clients own their `Env.ts` and inject the values. Apps receive `db`, `logger` and `storage` as an `AppRuntime`.
- `@/` resolves inside the owning client only. Cross-workspace imports use `@sundae/…`.

## Configuration
`sundae.config.ts` at the repository root holds what is true of the product (name, locales, and a `settings` object with the offered apps and the signup policy); environment variables hold what is true of the machine.
- Read at build time. Clients import it as `@sundae/config`, a `paths` alias in each client's `tsconfig.json`.
- Its shape is `SundaeConfig` in `@sundae/libs/config`; add a field there before using it.
- `settings.apps` lists optional apps only: a `required` app is offered whether or not it is named.

## Apps
An app is a package that owns one domain. Platform apps (users, organizations, churches) set `required` and always run; product apps (counter, People, Services, …) a deployment can run or leave out.
- An app owns its tables (`src/db/schema/<Table>.ts`, one per file, re-exported from `src/db/index.ts`), its queries (`src/db/queries/`, exported as `./queries`), contracts (`src/contracts/`, exported as `./contracts`), validations, translations and UI. It never imports from `src/web/`.
- An app depends on neither `next` nor `next-intl`; `src/apps/**` is linted against both. Translate with `use-intl`, and return a `PageMetadata` from `@sundae/libs/registry` instead of Next's `Metadata`.
- Name table exports `<thing>Table`. No schema is bound to the connection: query with `db.select()`, never `db.query.<table>`.
- Cross-app table references import the other package's `./db`.
- An app never imports a router, an auth library, a transport or a server action: it names what it needs in `src/contracts/` and the client lends navigation, auth, actions and requests through a provider or props.
- Installing the package makes an app available; `settings.apps` in `sundae.config.ts` decides what a deployment offers, and a `church_app` row decides what each church runs. Required apps skip both.
- An app's UI splits by platform: `src/ui/` holds portable providers, hooks and metadata builders (`./ui`), `src/ui/web/` holds the DOM renderer (`./ui/web`). Only `src/ui/web/` may import `@sundae/design-system` or `react-dom`; lint enforces it.
- The shell owns routes and navigation in `src/web/src/app`, each guarded by `appCatalog.offers(...)`, and keeps page files thin wrappers around `./ui` and `./ui/web`.
- Adding one touches `sundae.config.ts`, `src/web/package.json`, `src/web/src/libs/Apps.ts`, `src/web/src/libs/AppMenus.ts`, `src/web/next.config.ts`, `src/web/src/libs/I18n.ts`, `src/web/src/types/I18n.ts`, `mise.toml` and `docker-compose.yml`, plus a route and layout under `src/web/src/app`. The checklist is in `docs/contributing/adding-an-app.md`.

## Principles
- Clarity and consistency over cleverness. Minimal changes. Match existing patterns.
- Keep components/functions short; break down when it improves structure.
- TypeScript everywhere; no `any` unless isolated and necessary.
- No unnecessary `try/catch`. Avoid casting; use narrowing.
- Named exports only (no default exports, except Next.js pages).
- Absolute imports via `@/` unless same directory.
- Follow existing ESLint setup; don't reformat unrelated code.
- Zod type-only: `import type * as z from 'zod';`.
- Let compiler infer return types unless annotation adds clarity.
- Options object for 3+ params, optional flags, or ambiguous args.
- Hypothesis-driven debugging: 1-3 causes, validate most likely first.

## Token efficiency
- Skip recaps unless the result is ambiguous or you need more input.

## Commands
Only these `mise run` tasks: `build-local`, `lint`, `check:types`, `check:deps`, `check:i18n`, `test`, `test:e2e`, `docs:build`.

## Git Commits
Conventional Commits: `type: summary` without scope. The summary should be a short, specific sentence that explains what changed and where or why, not a vague phrase. Types: `feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert`. `BREAKING CHANGE:` footer when needed.

## Pull Requests
Write the body with the `pr` skill, filling `.github/pull_request_template.md`.

## Env
All env vars validated in each client's `Env.ts`; never read `process.env` directly, and never from `src/libs` or an app package.

## Styling
Tailwind v4 utility classes. Reuse shared components. Responsive. No unnecessary classes.

## React
- No `useMemo`/`useCallback` (React compiler handles it). Avoid `useEffect`.
- Single `props` param with inline type; access as `props.foo` (no destructuring).
- Use `React.ReactNode`, not `ReactNode`.
- Inline short event handlers; extract only when complex.

## Pages
- Default export name ends with `Page`. Props alias (if reused) ends with `PageProps`.
- Locale pages read `locale` from `await props.params` only when the page needs it for something else (a redirect, a query, a bound action); the shell's request config resolves the active locale from `next/root-params`, so pages never call `setRequestLocale`.
- Escape glob chars in shell commands for Next.js paths.
- Dashboard pages (sit behind auth); define meta once in layout, not in each page.

## i18n (next-intl)
- Never hard-code user-visible strings. Page namespaces end with `Page`.
- Server: `getTranslations`; Client: `useTranslations`.
- Context-specific keys (`card_title`, `meta_description`). Use `t.rich(...)` for markup.
- Use sentence case for translations.
- Error messages: short, no "try again" variants.

## JSDoc
- Start each block with `/**` directly above the symbol.
- Short, sentence-case, present-tense description of intent.
- Order: description → `@param` → `@returns` → `@throws` (only if it can throw).

## Tests
- `*.test.ts` for unit tests; `*.integ.ts` for integration tests; `*.e2e.ts` for Playwright tests.
- Keep unit tests beside their implementation, in every package.
- Keep `*.integ.ts` and `*.e2e.ts` in the client's `tests/` directory.
- Top `describe` = subject; nested `describe` to group scenarios or contexts.
- `it` titles: short, third-person present, `verb + object + context`. Sentence case, no period.
- Omit "should/works/handles/checks/validates". State what, not how.
- Avoid mocking unless necessary.

