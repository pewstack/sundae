# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

## Requirements

- Node.js 24+
- Bun

## Getting started

```shell
bun install
bun run dev
```

Open http://localhost:3000. A local PGlite database is created automatically, so no extra setup is required.

To start with an empty database, delete the `local.db` folder in the project root.

## Authentication

Authentication uses [better-auth](https://www.better-auth.com) with sessions stored in Postgres via Drizzle. Server configuration lives in `src/libs/Auth.ts`.

Set `BETTER_AUTH_SECRET` in `.env.local` (generate one with `openssl rand -base64 32`). A development-only fallback is used when it is unset; always set a real secret in production.

## Database

The schema is defined in `src/models/Schema.ts`. After changing it:

```shell
bun run db:generate # create a migration
bun run db:migrate  # apply it
bun run db:studio   # explore data with Drizzle Studio
```

Set `DATABASE_URL` to a PostgreSQL connection string for remote and production environments.

## Translations

Translations use `next-intl`. Messages live in `src/locales/*.json`, with `en.json` as the source of truth. `bun run check:i18n` verifies that all locales stay in sync.

## Project structure

```
src
├── app           # Next.js App Router
├── components    # React components
├── libs          # Third-party library configuration
├── locales       # i18n messages
├── models        # Database schema
├── styles        # Styles
├── templates     # Page templates
├── types         # Type definitions
├── utils         # Utilities
└── validations   # Validation schemas
tests
├── e2e           # Playwright E2E tests
└── integration   # Playwright integration tests
migrations        # Database migrations
```

## Scripts

| Command | Description |
| --- | --- |
| `bun run dev` | Start the dev server with a local database |
| `bun run build` | Run migrations and build for production |
| `bun run build-local` | Build against a temporary in-memory database |
| `bun run start` | Serve the production build |
| `bun run lint` | Lint and type-aware check |
| `bun run lint:fix` | Fix lint issues |
| `bun run check:types` | Type check |
| `bun run check:deps` | Detect unused files and dependencies |
| `bun run check:i18n` | Validate translations |
| `bun run test` | Unit tests (Vitest) |
| `bun run test:e2e` | Integration and E2E tests (Playwright) |
| `bun run storybook` | Start Storybook on http://localhost:6006 |

Unit tests are `*.test.ts` files next to the code. Integration tests are `*.integ.ts` and E2E tests are `*.e2e.ts`, both in `tests/`. Run `bunx playwright install` once before the first Playwright run.

## Monitoring

- **Errors:** Sentry. In production, set `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_ORGANIZATION` and `SENTRY_PROJECT` in `.env.production`, and `SENTRY_AUTH_TOKEN` in your hosting provider. In development, errors go to the local Spotlight UI at http://localhost:8969.
- **Logging:** LogTape (`src/libs/Logger.ts`). Set `OTEL_EXPORTER_OTLP_ENDPOINT` to export logs via OpenTelemetry; without it, logs stay in the console.

## Commits

Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `type: summary`. Run `bun run commit` for an interactive prompt.

## License

MIT. See [LICENSE](LICENSE).
