# @sundae/app-counter

Counter is the standalone example for [Adding a product app](../../../docs/contributing/adding-an-app.md).
Its `AppDefinition` supplies the translated name and description; the web shell decides where it is
mounted in `src/web/src/libs/AppMenus.ts` and shows the section menu once a second destination is declared.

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
