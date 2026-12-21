# Working on the design system

[First Light in Storybook](https://pewstack.github.io/sundae/design-system/) shows Sundae’s shared React components. The [local development workflow](/local-setup) opens the same catalogue at `http://localhost:6006`. Run `mise run dev:storybook` to work on components on their own.

## Import a component

Add `"@sundae/design-system": "workspace:*"` to the consuming workspace’s dependencies. The web shell already loads `@sundae/design-system/theme.css`, registers the workspace sources with Tailwind and supplies Outfit.

Import named parts from `@sundae/design-system/components/<module>` in the app’s web UI. For example, `Dialog`, `DialogTitle` and `DialogClose` share the `dialog` module. See [Getting started](https://pewstack.github.io/sundae/design-system/?path=/docs/introduction-getting-started--docs) for a translated button.

The shell sets the [active app’s palette](./design-guidelines.md#app-identity) on `Surface`. Use semantic tokens so controls and dialogs follow the surrounding surface. In Storybook, choose an app in the toolbar and switch between First Light and Stage.

## Extend the library

Put shared controls in `src/design-system/src/components/<module>.tsx`. The package exports component subpaths automatically. Follow the existing named exports, `data-slot` attributes and `cn` helper. Pass consumer classes last. Keep product workflows, validation and data in the owning app.

## Write a story

Storybook reads `*.stories.tsx` and `*.mdx` from `src/design-system/stories`. Start with [Button](https://pewstack.github.io/sundae/design-system/?path=/docs/components-actions-button--docs) and its source in `Button.stories.tsx`.

- Import `preview` from `@sundae/storybook/preview`. Use `preview.meta` for the public component, meaningful controls and a short note on when to use it.
- Make the first `meta.story` the default example. Set its `parameters` with `usage(code)` from `./usage`. Include public imports, accessible labels and the smallest useful JSX.
- Group comparable variants together. Add a separate story when the interaction or layout changes.
- Read example copy with `useTranslations('Stories')` from `stories/locales/en.json`. Use local sample data.

## Verify the component

Use a `play` function for interactions. If the scenario only makes sense during a test, add `tags: ['!dev', '!autodocs']` as in `Tabs.stories.tsx`. Vitest still runs it. The `visual` tag checks for horizontal overflow after interactions.

Run `mise run test -- --project storybook` for Chromium interactions and accessibility checks. Follow the [manual accessibility checks](https://pewstack.github.io/sundae/design-system/?path=/docs/guidelines-accessibility--docs) and run `mise run docs:build` to verify the published catalogue.
