# Sundae design system

**First Light** uses [Outfit](src/web/src/libs/Fonts.ts) throughout, with ink text on near-white, evergreen headings and pine for actions and selection.

[Planner reference](docs/brand/first-light.png) · [Illustrations](docs/brand/first-light) · [Theme tokens](src/packages/ui-web/src/theme.css) · [Shared shadcn/ui components](src/packages/ui-web/src/components)

[Storybook](https://pewstack.github.io/sundae/design-system/) owns visual guidance, component examples and conceptual templates. Use the [component guide](docs/contributing/components.md) to run it locally. Keep shared controls in `@sundae/ui-web` and product workflows in their app.

## Layout

- Keep the [header](src/web/src/templates/BaseTemplate.tsx) compact. Place the [wordmark](src/web/src/components/Wordmark.tsx) on the left and utilities on the right. Use the page title as the main heading. Place metadata immediately below it.
- Use open, flat sections. Align headings, rows and actions. Separate sections with space and rows with hairlines.
- In the planner, show the service name and publication state above the date, time and venue. Stack the order of service and serving team below 640px. On larger screens, place them side by side with the player spanning both.

## Controls

Use `@sundae/ui-web/components/*` and the semantic utilities from `@sundae/ui-web/theme.css`. Keep labels in sentence case.

- Give each task one primary action. Reserve the evergreen pill for Stage mode.
- Use badges for metadata and reserve `published` for publication. Pair every response status with an icon and a translated label. Keep field labels visible and link inline errors to their inputs.
- Use the [Sidebar](src/packages/ui-web/src/components/sidebar.tsx) for workspace navigation. Keep rows compact and mark the current destination with a soft pine background, including in the icon rail.
- Use [Tabs](src/packages/ui-web/src/components/tabs.tsx) for panels. Underline the active label with a 7px-high wave that repeats every 32px across the text. Keep the **32 × 7px wave** centred under the active [NavLink](src/web/src/components/NavLink.tsx) in the header. Keep the label weight fixed and the row free of a bottom divider.
- Switch panels immediately. The selected tab’s wave fades in and travels one cycle in the direction of the switch over 360ms. Use 150ms for control feedback and 200ms for dialogs. Disable motion on stage and when the user requests reduced motion.

## Accessibility

- Target WCAG 2.2 AA. Keep focus visible and touch targets at least 44 × 44px. Check keyboard navigation, 320px screens, 200% zoom and long English and French labels.
- Apply `data-theme="stage"` to the chart and any dialogs it opens. Keep stage text contrast at 7:1 or higher. Keep chords with their syllables on screen and in print.

## Logo

**Round rim** is the Sundae wordmark. It uses Outfit at weight 710 with a custom **u** that doubles as an ice cream cup. The cherry stays gold (`#FFB843`) on both backgrounds.

Give **each app a primary color** in the [theme](src/packages/ui-web/src/theme.css) using a token such as `--color-app-people`. The [app switcher](src/packages/ui-web/src/components/app-switcher.tsx) uses that color for the app icon and the active wordmark or cup. Use a lighter tint on Stage. Keep shared actions and selection pine.

| Placement | Asset |
|---|---|
| Light background | [Pine wordmark](src/web/public/brand/sundae.svg) (`#005342`) |
| Dark background | [Light wordmark](src/web/public/brand/sundae-on-dark.svg) (`#F6FBF6`) |
| Browser tabs and app icons | [Cup symbol](src/web/public/brand/sundae-mark.svg) |

---

[Sunday Scoop](docs/brand/personal-themes.md) is a saved idea for a future personal theme.
