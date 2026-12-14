# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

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

Environment variables are validated in `src/libs/Env.ts`. Local development defaults live in the `[env]` section of `mise.toml`.

In production, set `DATABASE_URL`, `NEXT_PUBLIC_APP_URL`, and `BETTER_AUTH_SECRET` (at least 32 characters, e.g. `openssl rand -base64 32`) in the deployment environment.

## Database

Edit `src/models/Schema.ts`, then run `mise run db:generate` and `mise run db:migrate`.

## License

AGPL-3.0. See [LICENSE](LICENSE). Portions derived from Next.js Boilerplate remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
