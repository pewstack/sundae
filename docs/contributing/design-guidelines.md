# Design guidelines

How a deployment composes several churches and several apps into one coherent product, set out in [Phase 1](../roadmap.md#phase-1-shared-design-system). See [`DESIGN.md`](https://github.com/pewstack/sundae/blob/main/DESIGN.md) for the design checklist and [Storybook](https://pewstack.github.io/sundae/design-system/) for foundations, components and their states.

## Shared navigation

The header selects an app. The sidebar and mobile drawer show the selected app’s sections.

1. Keep the active church and its switcher next to the wordmark. Group all accessible churches by organization. Choosing a church also selects its organization.
2. Show **Organization** first in the header, followed by permitted product apps in catalog order. Use the same apps in **All apps**.
3. In Organization, show **General**, **Churches** and **Users**. General covers organization selection, creation and roles. Users lists members and offers invitations and removal according to the current user’s permissions. Selecting any section keeps the Organization tab active.
4. Keep pins local to the current user, church and app. Put personal settings, language and sign out in the account menu.

Keep the church and the app visible at every width, so nobody acts on the wrong church by mistake.

An [app schema](./adding-an-app.md#app-schema) declares identity and permissions; the client declares where the app mounts and what its menu [lists](./adding-an-app.md#routes-and-navigation). In product apps, put sections pointing at another app’s page after the host’s own. The Organization sidebar follows the fixed order above. Use the host’s palette throughout.

Switching apps keeps the church. Switching churches warns about unsaved edits and offers to stay, never transfers drafts, and refreshes permissions, navigation and results, returning to Organization if the app is unavailable.

Back and Forward restore search, filters, sort order, the active tab, page, scroll and focus within the same church. The Songs library restores [private lyric searches](./adding-an-app.md#history-and-focus) from memory. Opening a shared link or reloading the page starts with an empty search.

## App identity

First Light defines the type, spacing, controls and navigation for every workspace. Declare `appearance.icon` and `appearance.accent` in the [app definition](./adding-an-app.md#app-schema). Organization uses blue and account settings use slate. Church management and membership stay blue while they appear under Organization.

The active app sets the wordmark, workspace surfaces, headings, actions, selection and focus rings. Use semantic utilities such as `bg-primary`, `text-heading`, `bg-accent` and `ring-ring`. Status colours stay consistent across apps. Each icon in the switcher keeps its destination’s colour and appears alongside a translated name.

Wrap the entire workspace in `<Surface data-palette={app.appearance?.accent}>`. A nested Stage surface keeps that palette and adjusts contrast for the dark background. Dialogs, drawers, menus, popovers and tooltips inherit both settings. Compare the [app palettes in Storybook](https://pewstack.github.io/sundae/design-system/?path=/story/foundations-first-light--app-palettes).
