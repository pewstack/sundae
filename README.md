# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

## Repository layout

Sundae is a Bun workspaces monorepo, so a second app (for example a React Native
one) can be added without moving shared code around again.

```
frontend/          # Next.js app (React, browser)
packages/
  core/            # pure TypeScript: no DOM, no React Native
```

`packages/core` holds everything an app of any kind can reuse: Zod validations,
the Drizzle schema and database connection factory, the logger factory, the
translation catalogues, and `AppConfig`. Its `tsconfig.json` deliberately omits
the `dom` library, so a stray `window` or `document` fails to compile.

Anything platform-specific stays in the app that owns it. `frontend/src/libs`
validates environment variables and injects them into the core factories, which
never read `process.env` themselves.

### Adding another app

1. Create the directory (for example `mobile/`) with its own `package.json`.
2. Add it to `workspaces` in the root `package.json`.
3. Depend on `"@sundae/core": "workspace:*"` and import from its subpaths, for
   example `@sundae/core/validations`.
4. Add a `tsconfig.json` extending `../tsconfig.base.json` and register it in
   the `check:types` task in `mise.toml`.

## Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
mise run dev
```

`mise run` installs dependencies with `bun install` first whenever `package.json` or `bun.lock` changed. Run `mise deps` to do it manually.

Open http://localhost:3000. A local PGlite database is created automatically.

All available tasks are defined in `mise.toml`; list them with `mise tasks`.

## Configuration

Environment variables are validated in `frontend/src/libs/Env.ts`. Local development defaults live in the `[env]` section of `mise.toml`.

In production, set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_SECRET` (at least 32 characters, e.g. `openssl rand -base64 32`) in the deployment environment.

## Database

Edit `packages/core/src/db/Schema.ts`, then run `mise run db:generate` and `mise run db:migrate`.

## License

AGPL-3.0. See [LICENSE](LICENSE). Portions derived from Next.js Boilerplate remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
