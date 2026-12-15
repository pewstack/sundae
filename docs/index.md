# Sundae

Sundae is built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate). This page is a demo of the documentation site, which is built with [VitePress](https://vitepress.dev) and deployed to GitHub Pages.

## Repository layout

Sundae is a Bun workspaces monorepo. It separates the clients people browse to from the product apps a deployment switches on:

```
sundae.config.ts     # what this deployment is: product name, locales, apps
src/
  web/               # client: Next.js (React, browser)
  mobile/            # client: React Native (Expo) — placeholder, not scaffolded
  apps/
    counter/         # product app: @sundae/app-counter
  packages/
    core/            # shared library: pure TypeScript, no DOM, no React Native
```

All source lives under `src/`; the repository root holds configuration only. Shared, platform-neutral code lives in `src/packages/core` and is imported through subpaths such as `@sundae/core/validations`. Platform-specific wiring, including environment variable validation, stays in the client that owns it.

Each product app is its own package under `src/apps/`, owning its tables, validations and translations, and receiving `db` and `logger` from its host. Installing the package makes an app available; the `apps` list in `sundae.config.ts` decides which installed apps the build runs. See the repository `README.md` for the full pattern.

## Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
bun install
mise run dev
```

Open `http://localhost:3000`. A local PGlite database is created automatically.

## Working on these docs

Pages are Markdown files in `docs/`. Preview them locally with:

```shell
mise run docs:dev
```

Every push to `main` that changes `docs/` rebuilds and publishes the site.

::: tip
All available tasks are defined in `mise.toml`; list them with `mise tasks`.
:::
