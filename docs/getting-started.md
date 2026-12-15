# Getting started

Install [mise](https://mise.jdx.dev), then run:

```shell
mise install
bun install
mise run dev
```

Open `http://localhost:3000`. A local PGlite database is created automatically. `mise run` reinstalls dependencies whenever `package.json` or `bun.lock` changed.

::: tip
All available tasks are defined in `mise.toml`; list them with `mise tasks`.
:::
