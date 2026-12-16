# Design guidelines

How a deployment composes several churches and several apps into one coherent product, set out in [Phase 1](../roadmap.md#phase-1-shared-design-system). Colours, type, spacing, components and their states are specified in [`DESIGN.md`](https://github.com/pewstack/sundae/blob/main/DESIGN.md) at the repository root.

## Shared navigation

One menu serves the desktop sidebar and the phone menu, in this order:

1. Active church, with a switcher for multi-church users.
2. Dashboard, then permitted apps in a fixed order.
3. Sections of the current app, only when it has several.
4. Organization settings where permitted, personal settings, sign out.

Keep the church and the app visible at every width, so nobody acts on the wrong church by mistake.

Switching apps keeps the church. Switching churches warns about unsaved edits and offers to stay, never transfers drafts, and refreshes permissions, navigation and results, falling back to the dashboard if the app is unavailable.

Back restores search, filters, scroll and focus, within the same church.
