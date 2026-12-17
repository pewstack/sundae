# Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
bun install
mise run dev
```

Open the web app at `http://localhost:3000` and [Storybook](/contributing/components) at `http://localhost:6006`. The development task also starts Spotlight and creates a local PGlite database. To work on components alone, use `mise run dev:storybook`.

Mise reinstalls dependencies when `package.json` or `bun.lock` changes.

::: tip
All available tasks are defined in `mise.toml`; list them with `mise tasks`.
:::
