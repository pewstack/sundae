# Design guidelines

How a deployment composes several churches and several apps into one coherent product, set out in [Phase 1](../roadmap.md#phase-1-shared-design-system). Colours, type, spacing, components and their states are specified in [`DESIGN.md`](https://github.com/pewstack/sundae/blob/main/DESIGN.md) at the repository root.

## Shared navigation

One menu serves the desktop sidebar and the phone menu, in this order:

1. Active church, with a switcher for multi-church users.
2. Dashboard, then permitted apps in a fixed order.
3. Sections of the current app, only when it has several.
4. Organization settings where permitted, personal settings, sign out.

Keep the church and the app visible at every width, so nobody acts on the wrong church by mistake.

An [app definition](./adding-an-app.md#app-definition) with a `home` declares a dedicated page and menu entry. Show [contributed links](./adding-an-app.md#navigation-contributions) after the host's own sections. Keep the host's accent and active navigation visible on contributed pages. Extensions without a home appear only inside the apps they extend.

Switching apps keeps the church. Switching churches warns about unsaved edits and offers to stay, never transfers drafts, and refreshes permissions, navigation and results, falling back to the dashboard if the app is unavailable.

Back restores search, filters, scroll and focus, within the same church.

## App identity

Choose an icon name and accent token, such as `music` and `violet` for Songs. Clients resolve the icon and apply the accent to it and active navigation in light and dark themes. Include a cue such as a bold label so the current destination stands out without colour.
