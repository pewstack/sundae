# @sundae/app-counter

A product app: a feature that a deployment can run or leave out. It is the
worked example for the pattern described in the repository `README.md`.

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
