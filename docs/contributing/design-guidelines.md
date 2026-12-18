# Design guidelines

How a deployment composes several churches and several apps into one coherent product, set out in [Phase 1](../roadmap.md#phase-1-shared-design-system). See [`DESIGN.md`](https://github.com/pewstack/sundae/blob/main/DESIGN.md) for the design checklist and [Storybook](https://pewstack.github.io/sundae/design-system/) for foundations, components and their states.

## Shared navigation

One menu serves the desktop sidebar and the phone menu, in this order:

1. Active church, with a switcher for multi-church users.
2. Dashboard, then permitted apps in a fixed order.
3. Sections of the current app, only when it has several.
4. Organization settings where permitted, personal settings, sign out.

Keep the church and the app visible at every width, so nobody acts on the wrong church by mistake.

An [app schema](./adding-an-app.md#app-schema) declares identity and permissions; the client declares where the app mounts and what its menu [lists](./adding-an-app.md#routes-and-navigation). Put sections pointing at another app's page after the host's own, under the host's accent.

Switching apps keeps the church. Switching churches warns about unsaved edits and offers to stay, never transfers drafts, and refreshes permissions, navigation and results, falling back to the dashboard if the app is unavailable.

Back restores search, filters, scroll and focus, within the same church.

## App identity

First Light defines the type, spacing, controls and navigation for every workspace. Only the accent palette varies by app. Declare `appearance.icon` and `appearance.accent` in the [app definition](./adding-an-app.md#app-schema). The Songs example in Storybook pairs `music` with `rose` and maps that accent to `--color-app-songs`.

Use the accent for the icon, active logo and app navigation. Use a soft tint behind the icon on light surfaces and a lighter tint for the logo on Stage. Pair colour with a name and a visible selection cue. Keep shared controls, focus and status colours consistent across apps. Compare the [app palettes in Storybook](https://pewstack.github.io/sundae/design-system/?path=/story/foundations-first-light--app-palettes).
