# @sundae/app-counter

Counter is the standalone example for [Adding a product app](../../../docs/contributing/adding-an-app.md).
Its `AppDefinition` supplies the translated link and home path for the public menu and sitemap.
It accepts public links at `counter.navigation`. The shell shows the section menu when a second destination is available.

## Entry points

| Export         | Depends on                 | Portable to React Native |
| -------------- | -------------------------- | ------------------------ |
| `./definition` | `@sundae/core/apps`         | yes                      |
| `./locales`    | nothing                    | yes                      |
| `./ui`         | React, Next.js, `next-intl` | no                       |
| `./api`        | Next.js                    | no                       |

`src/db/Schema.ts` and `src/validations/` are portable too, and are kept
internal until a second client needs them.

## Rules

- The app never reads `process.env` and never imports from `src/web/`. Everything
  it needs at runtime arrives as an `AppRuntime` (`db`, `logger`) passed in by
  the host.
- Its tables are not registered on the core Drizzle connection, so queries use
  the query builder (`db.select()`) rather than `db.query.<table>`.
- Its translations live here, not in `@sundae/core/locales`. The host merges
  the catalogues.
