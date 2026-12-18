# Working on these docs

Pages are Markdown files in `docs/`. Preview them locally with:

```shell
mise run docs:dev
```

Keep platform and setup instructions here. [Storybook](/contributing/components) owns First Light guidance and interactive examples.

Run `mise run docs:build` to build both sites. It builds VitePress first, then writes Storybook to `docs/.vitepress/dist/design-system/`. The Pages workflow builds changes to either site on pull requests and publishes the combined artifact on `main`.
