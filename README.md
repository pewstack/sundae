# Sundae

Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate).

## Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
bun install
mise run dev
```

Open http://localhost:3000. A local PGlite database is created automatically.

All available tasks are defined in `mise.toml`; list them with `mise tasks`.

## Configuration

Environment variables are validated in `src/libs/Env.ts`. Set `BETTER_AUTH_SECRET` (`openssl rand -base64 32`) in `.env.local` and `DATABASE_URL` in `.env.production`.

## Database

Edit `src/models/Schema.ts`, then run `mise run db:generate` and `mise run db:migrate`.

## License

AGPL-3.0. See [LICENSE](LICENSE). Portions derived from Next.js Boilerplate remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
