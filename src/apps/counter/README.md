# @sundae/app-counter

Counter is the standalone example for [Adding a product app](../../../docs/contributing/adding-an-app.md).
Its `AppDefinition` supplies the translated name and description; the web shell decides where it is
mounted in `src/web/src/libs/AppMenus.ts` and shows the section menu once a second destination is declared.

## Entry points

| Export         | Depends on                  | Portable to React Native |
| -------------- | --------------------------- | ------------------------ |
| `./db`         | `drizzle-orm`               | yes                      |
| `./definition` | `@sundae/libs/registry`     | yes                      |
| `./locales`    | nothing                     | yes                      |
| `./ui`         | `@sundae/libs/registry`     | yes                      |
| `./ui/web`     | `@sundae/design-system`     | no — it is the renderer  |
| `./api`        | `Request` and `Response`    | yes, as an HTTP handler  |

`src/validations/` is portable too, and is kept internal until a second client
needs it.

## Rules

- The app never reads `process.env` and never imports from `src/web/`. Everything
  it needs at runtime arrives as an `AppRuntime` (`db`, `logger`) passed in by
  the host.
- No schema is bound to the Drizzle connection, so queries use the query
  builder (`db.select()`) rather than `db.query.<table>`.
- Its translations live here, not in the shell's catalogue. The host merges
  the catalogues.
