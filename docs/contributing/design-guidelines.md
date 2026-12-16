# UI and UX guidelines

[Phase 0](../roadmap.md#phase-0-establish-a-shared-design-system) sets common patterns for navigating, finding records and acting on them across apps.

## Shared navigation

Use one menu for the desktop sidebar and phone menu, in this order.

1. Active church and switcher for multi-church users.
2. Dashboard, then permitted apps in a fixed order.
3. Current app sections, only for multiple destinations.
4. Organization settings where permitted, personal settings and sign out.

Keep the church and app visible. Label the menu, highlight the current page and set `aria-current="page"`. Escape closes the phone menu and refocuses its button.

Switching apps preserves the church. Before switching churches, warn about unsaved edits and offer to stay. Never transfer drafts. Refresh permissions, navigation and results. Fall back to the dashboard if the app is unavailable.

## One pattern for finding records

Place one primary action beside the title, search and filters above results and secondary actions beside records. Use sentence case in every locale.

| Screen | Action | Search by | Opens |
| --- | --- | --- | --- |
| Organization settings | Invite user | Name or email | Roles and access |
| Songs | Add song | Title, writer or lyric | Arrangements and charts |
| People | Add person | Name or contact details | Contact details and membership |

Link each record's name. On phones, retain the name and key detail. Back restores search, filters, scroll and focus within the church.

Offer a permitted first action for empty lists, filter reset for no matches and distinct errors for loading failures.

## Forms and feedback

- Give fields visible labels and associate hints and errors with each control. Preserve input on failure and focus the first invalid field.
- Prevent duplicate submissions, announce results to assistive technology and keep errors beside actions.
- Confirm destructive actions by naming the church, record and consequence. Use specific labels like **Remove access** and restore focus afterward.
- Keep focus visible. Provide keyboard and button alternatives to dragging.

## Where a different layout helps

Full-screen rehearsal charts share one renderer. Show title, key and a return control leading to the same song in Services or results in Songs. Specify whether transposition affects the view, service or arrangement.

## Where code belongs

| Owner | Responsibility |
| --- | --- |
| Web shell (`src/web`) | Navigation, routes, layout, church, permissions and locale |
| Proposed `@sundae/ui-web` (`src/packages/ui-web`) | Tailwind theme, accessible controls and reusable layouts |
| Apps (`src/apps`) | Data, translations, workflows and specialized controls |
| `@sundae/core` | Platform-neutral logic without React or the DOM |

### Start small

- Share typography, spacing, radii, control sizes and semantic colors. Pair status colors with text or icons.
- Pass translated labels, values and callbacks to controls. Keep fetching and authorization in apps or the shell.
- Load the theme in the shell. Include the package in Tailwind scanning, type checks and Vitest browser tests.
- Extract shared behavior on second use. Migrate both screens and test in the browser.

## Review a change

- Explain differences across apps. Update examples, screens and tests together.
- Check keyboard and phone use, focus, contrast, zoom and long English and French labels.
- Test loading, empty, no-match, error and read-only states. Preserve work during recovery.
- Test app and church switching end to end.
