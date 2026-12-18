# AGENTS

## Layout
Bun workspaces monorepo. All source lives under `src/`; the root holds configuration, `docs/` and `scripts/` only. Clients: `src/web/` (Next.js), `src/mobile/` (placeholder). Shared code: `src/packages/core/` (pure TypeScript, no DOM, no React Native). Product apps: `src/apps/<name>/`, published as `@sundae/app-<name>`.
- Core ships from its package root (`src/packages/core/apps/…`), app packages from their own `src/` (`src/apps/<name>/src/…`).
- Put code in `src/packages/core` when a second client could reuse it: validations, platform Drizzle schema, DB and logger factories, shell locales, the `SundaeConfig` contract, app catalog.
- Core exposes subpaths (`@sundae/core/apps`, `/apps/store`, `/churches`, `/db`, `/validations`, `/locales`, `/logger`, `/config`); add new ones to its `exports` map.
- Core and app packages take configuration as arguments; clients own their `Env.ts` and inject the values. Apps receive `db` and `logger` as an `AppRuntime`.
- `@/` resolves inside the owning client only. Cross-workspace imports use `@sundae/…`.

## Configuration
`sundae.config.ts` at the repository root holds what is true of the product (name, locales, offered apps); environment variables hold what is true of the machine.
- Read at build time. Clients import it as `@sundae/config`, a `paths` alias in each client's `tsconfig.json`.
- Its shape is `SundaeConfig` in `@sundae/core/config`; add a field there before using it.

## Product apps
A product app (People, Services, Calendar, …) is a package a deployment can run or leave out.
- An app owns its tables (`src/db/Schema.ts`), validations, translations and UI. It never imports from `src/web/`.
- App tables are not on the core connection: query with `db.select()`, not `db.query.<table>`.
- Installing the package makes an app available; `apps` in `sundae.config.ts` decides what a deployment offers, and a `church_app` row decides what each church runs.
- The shell owns routes and navigation in `src/web/src/app`, each guarded by `appCatalog.offers(...)`.
- Adding one touches `sundae.config.ts`, `src/web/package.json`, `src/web/src/libs/Apps.ts`, `src/web/src/libs/AppMenus.ts`, `src/web/next.config.ts`, `src/web/src/libs/I18n.ts`, `src/web/src/types/I18n.ts` and `mise.toml`, plus a route and layout under `src/web/src/app`. The checklist is in `docs/contributing/adding-an-app.md`.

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

## Env
All env vars validated in each app's `Env.ts`; never read `process.env` directly, and never from `src/packages/core`.

## Styling
Tailwind v4 utility classes. Reuse shared components. Responsive. No unnecessary classes.

## React
- No `useMemo`/`useCallback` (React compiler handles it). Avoid `useEffect`.
- Single `props` param with inline type; access as `props.foo` (no destructuring).
- Use `React.ReactNode`, not `ReactNode`.
- Inline short event handlers; extract only when complex.

## Pages
- Default export name ends with `Page`. Props alias (if reused) ends with `PageProps`.
- Locale pages: `props: { params: Promise<{ locale: string }> }` → `await props.params` → `setRequestLocale(locale)`.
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
- Keep core unit tests in `src/packages/core/tests/` and other unit tests beside their implementation.
- Keep `*.integ.ts` and `*.e2e.ts` in the client's `tests/` directory.
- Top `describe` = subject; nested `describe` to group scenarios or contexts.
- `it` titles: short, third-person present, `verb + object + context`. Sentence case, no period.
- Omit "should/works/handles/checks/validates". State what, not how.
- Avoid mocking unless necessary.

