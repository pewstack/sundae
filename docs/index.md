# Sundae

Sundae is built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate). This page is a demo of the documentation site, which is built with [VitePress](https://vitepress.dev) and deployed to GitHub Pages.

## Repository layout

Sundae is a Bun workspaces monorepo so that further apps can be added alongside the web app:

```
frontend/          # Next.js app (React, browser)
packages/
  core/            # pure TypeScript: no DOM, no React Native
```

Shared, platform-neutral code lives in `packages/core` and is imported through subpaths such as `@sundae/core/validations`. Platform-specific wiring, including environment variable validation, stays in the app that owns it.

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
