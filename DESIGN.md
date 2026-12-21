# Sundae design system

**First Light** uses [Outfit](src/web/src/libs/Fonts.ts) throughout, with ink text on near-white and a palette chosen by the active app.

[Planner reference](docs/brand/first-light.png) · [Illustrations](docs/brand/first-light) · [Theme tokens](src/design-system/src/theme.css) · [Shared shadcn/ui components](src/design-system/src/components)

[Storybook](https://pewstack.github.io/sundae/design-system/) owns visual guidance, component examples and conceptual templates. Use the [component guide](docs/contributing/components.md) to run it locally. Keep shared controls in `@sundae/design-system` and product workflows in their app.

## Layout

- Use [WorkspaceShell](src/design-system/src/components/workspace.tsx) for full-width workspaces. Put the wordmark and church selector at the start, [AppNavigation](src/design-system/src/components/app-switcher.tsx) in the center and utilities at the end. Keep the active church and app visible on small screens. List only accessible churches in the switcher, grouped by organization. Selecting a church activates its organization. The selected app joins the white content surface. Keep the public [site header](src/web/src/templates/BaseTemplate.tsx) compact.
- Use the header for apps and the illustrated sidebar for the selected app’s title, sections and pins. Group General, Churches and Users under Organization. Keep personal settings in the account menu. Collapse it to an icon rail on desktop and a drawer on mobile. Keep the sidebar and page independently scrollable.
- Use open, flat sections. Align headings, rows and actions. Separate sections with space and rows with hairlines.
- In the [planner](src/design-system/stories/Planner.tsx), keep the service name, publication state, date, time, venue and Stage mode on one row when space permits. Move metadata below the title on narrow screens. Use two columns from 42rem of available content width, with a little more room for the timeline. Keep all sections expanded initially and the player below both columns.

## Controls

Use `@sundae/design-system/components/*` and the semantic utilities from `@sundae/design-system/theme.css`. Keep labels in sentence case.

- Align inputs, selects, default buttons and menu items with `min-h-control` and icon buttons with `size-control`. They measure 32px on desktop and 44px on touch screens. Keep the same scale on wide screens.
- Use 4px between labels and fields, 8px between toolbar controls and 12px between fields. Give table cells 6px vertical padding and let longer content wrap. The workspace supplies the page gutters.
- Give each task one primary action. Reserve the dark pill for Stage mode.
- Use badges for metadata and reserve `published` for publication. Pair every response status with an icon and a translated label. Keep field labels visible and link inline errors to their inputs.
- Use the [Sidebar](src/design-system/src/components/sidebar.tsx) for workspace navigation. Keep rows compact and mark the current destination with a heavier label and a soft tint of the workspace accent, including in the icon rail. Use pine by default.
- Use [Tabs](src/design-system/src/components/tabs.tsx) for panels. Underline the active label with a 7px-high wave that repeats every 32px across the text. Keep the **32 × 7px wave** centred under the active [NavLink](src/design-system/src/navigation/NavLink.tsx) in the public header. Keep the label weight fixed and the row free of a bottom divider.
- Switch panels immediately. The wave crawls to the new label in 400ms, with the trailing edge following 72ms behind the leading edge. Use 150ms for control feedback and 200ms for dialogs. Disable motion on stage and when the user requests reduced motion.

## Accessibility

- Target WCAG 2.2 AA. Keep focus visible and touch targets at least 44 × 44px. Check keyboard navigation, 320px screens, 200% zoom and long English and French labels.
- Apply `data-theme="stage"` to the chart and any dialogs it opens. Keep stage text contrast at 7:1 or higher. Keep chords with their syllables on screen and in print.

## App palettes

Choose a palette in the [app definition](src/libs/src/registry/AppDefinition.ts) with `appearance.accent`. For example, Songs uses `appearance: { icon: 'music', accent: 'rose' }`. The shell applies the active app’s palette to the whole [surface](src/design-system/src/components/surface.tsx). Pages without an app use First Light pine.

| App | Palette |
| --- | --- |
| Organizations | Blue |
| Users | Slate |
| Churches | Amber |
| Counter | Pine |
| Songs | Rose |

- Use the host workspace’s palette throughout its sections. Churches and Users inside Organization stay blue. Account settings use the Users palette.
- Use [semantic tokens](src/design-system/src/theme.css) for the frame, wordmark, headings, actions, selection, fields and focus rings. Keep the content sheet white in day mode. Preserve status colors and the gold cherry.
- Pass each destination’s own palette to the [app switcher](src/design-system/src/components/app-switcher.tsx) so its icon stays recognizable. Always include a translated name and a visible selection cue.
- When a pointer selects an app in the header, reveal the new palette from the click in a soft circle over 280ms. Keep keyboard navigation, Stage and reduced motion instantaneous.
- Nest `<Surface data-theme="stage">` for Stage. The chart and its dialogs inherit the palette and use lighter controls on dark surfaces.

Compare the [First Light palettes](https://pewstack.github.io/sundae/design-system/?path=/story/foundations-first-light--app-palettes) on both surfaces.

## Logo

**Round rim** is the Sundae wordmark. It uses Outfit at weight 710 with a custom **u** that doubles as an ice cream cup. The cherry stays gold (`#FFB843`) on both backgrounds.

| Placement | Asset |
|---|---|
| Default light background | [Pine wordmark](src/web/public/brand/sundae.svg) (`#005342`) |
| Dark background | [Light wordmark](src/web/public/brand/sundae-on-dark.svg) (`#F6FBF6`) |
| Browser tabs and app icons | [Cup symbol](src/web/public/brand/sundae-mark.svg) |

---

[Sunday Scoop](docs/brand/personal-themes.md) is a saved idea for a future personal theme.
