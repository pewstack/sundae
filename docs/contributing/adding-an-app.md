# Adding a product app

A product app is a package a deployment can run or leave out, published as `@sundae/app-<name>`. `src/apps/counter` is the reference; this page uses a hypothetical `people` app.

## Rules

- The app owns its tables, validations, translations and UI.
- It never imports from `src/web/` and never reads `process.env`. It receives `db` and `logger` from the host as an `AppRuntime`.
- Its tables are not on the core connection: query with `db.select()`, not `db.query.<table>`.
- Its translations live in the app, under their own namespace. The host merges them.

## Entry points

| Export         | Depends on                  | Portable to React Native |
| -------------- | --------------------------- | ------------------------ |
| `./definition` | `@sundae/core/apps`         | yes                      |
| `./locales`    | nothing                     | yes                      |
| `./ui`         | React, Next.js, `next-intl` | no                       |
| `./api`        | Next.js                     | no                       |

Add only the entry points the app needs. Keep `./definition` and `./locales` free of web-only imports.

## Steps

### 1. Create the package

Copy the shape of `src/apps/counter` into `src/apps/people`:

```
package.json  tsconfig.json  README.md
src/Definition.ts
src/db/Schema.ts
src/validations/
src/locales/{index,en.json,fr.json}
src/ui/
src/api/
```

`package.json` is named `@sundae/app-people`, depends on `@sundae/core` as `workspace:*`, and has one `exports` entry per entry point. `tsconfig.json` extends `../../../tsconfig.base.json`; keep `dom` and `jsx` only if the package ships `./ui`.

`Definition.ts` is what every client reads:

```ts
import type { AppDefinition } from '@sundae/core/apps';

export const peopleApp: AppDefinition = {
  id: 'people',
  path: '/people',
};
```

### 2. Add tables

Put tables in `src/db/Schema.ts`; Drizzle picks them up by glob. Then:

```shell
mise run db:generate
mise run db:migrate
```

### 3. Add translations

One JSON file per locale in `sundae.config.ts`, plus `src/locales/index.ts` exporting `Messages` and `loadMessages`. Copy it from counter.

### 4. Wire it into the web client

1. Add `"@sundae/app-people": "workspace:*"` to `src/web/package.json` and run `bun install`.
2. Add `peopleApp` to `installed` in `src/web/src/libs/Apps.ts`.
3. Add `'@sundae/app-people'` to `transpilePackages` in `src/web/next.config.ts`.
4. Translations: spread `await loadPeopleMessages(locale)` into `messages` in `src/web/src/libs/I18n.ts`, and intersect `Messages` in `src/web/src/types/I18n.ts`.
5. Add thin routes under `src/web/src/app` that guard on `apps.isEnabled(peopleApp.id)` (`notFound()` for pages, a 404 for API routes) and render the package's exports. See the counter page and `src/web/src/app/api/counter/route.ts`.
6. Add a navigation entry to the relevant layout, guarded the same way.

Give each app a primary color. Define its token in the app color section of `src/packages/ui-web/src/theme.css` and pass it to the [app switcher](https://pewstack.github.io/sundae/design-system/?path=/docs/components-navigation-app-switcher--docs) as `primaryColor`. For People, use `primaryColor: 'var(--color-app-people)'`. The app icon and the active logo share this color. Check both the light and Stage surfaces.

For web UI, follow the [component setup](/contributing/components#import-a-component) and use the [First Light templates](https://pewstack.github.io/sundae/design-system/?path=/docs/templates-service-planner--docs) as layout references. Keep the app’s copy and data in its own package.

### 5. Register it in `mise.toml`

- `check:types`: add `tsc -p src/apps/people --pretty`.
- `check:i18n`: add `i18n-check -l src/apps/people/src/locales -s en -u src/apps/people/src -f next-intl`.

### 6. Switch it on

```ts
// sundae.config.ts
apps: ['counter', 'people'],
```

An identifier no installed package provides fails the build.

## Tests

Unit tests (`*.test.ts`) sit next to the code. Integration (`*.integ.ts`) and end-to-end (`*.e2e.ts`) tests go in `src/web/tests/`.

Before opening a pull request, run `mise run lint`, `check:types`, `check:deps`, `check:i18n`, `test` and `build-local`.
