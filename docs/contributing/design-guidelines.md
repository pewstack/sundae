# UI and UX guidelines

[Phase 0](../roadmap.md#phase-0-establish-a-shared-design-system) proposes one design system across Sundae. Users should always know which church is active, what they can do and how to get back.

## Shared navigation

The web shell uses one menu for the desktop sidebar and phone menu. Keep the church and current app visible when the menu closes.

| Group, in order | Contents |
| --- | --- |
| Church | Active church and switcher for users in multiple churches |
| Dashboard and apps | Dashboard, then permitted apps in a consistent order |
| Current app | Sections only when there are multiple destinations |
| Settings and account | Organization settings where permitted, personal settings and sign out |

Services might expand to **Plans** and **My schedule**. Songs can open directly to the library. Keep actions like **Add song** on the page.

- Label the menu. Highlight the current destination and set `aria-current="page"`. Escape closes the phone menu and returns focus to its button.
- Switching apps keeps the active church. Before switching churches, let users cancel if they have unsaved edits. Never transfer drafts between churches.
- On a church switch, refresh permissions, navigation and results. If the current app is unavailable, open the new church's dashboard.

## One pattern for finding records

Pair the page title with one primary action. Place search and filters above results and secondary actions beside the affected record. Use sentence case and preserve the distinction between inviting a user and adding a person in every locale.

| Screen | Primary action | Search by | Record details |
| --- | --- | --- | --- |
| Organization settings | Invite user | Name or email | Roles and app access |
| Songs | Add song | Title, writer or lyric | Arrangements and charts |
| People | Add person | Name or contact details | Contact details and church membership |

Link the record name. On phones, keep the name and most useful detail visible. Returning to the list restores the query, filters, scroll position and focus within that church.

For an empty list, offer the first permitted action. For no matches, offer to clear filters. Show loading failures separately.

## Forms and feedback

- Give each field a visible label and associate hints and errors with the control. Preserve input on failure and focus the first invalid field.
- Prevent duplicate submissions. Announce results to assistive technology and keep errors visible near the affected action.
- Confirm destructive actions with the record, church and consequence. Use a specific label like **Remove access**, then restore focus to the trigger or next logical item.
- Keep focus visible and keyboard behavior consistent. Offer buttons for drag actions such as reordering service items.

## Where a different layout helps

A full-screen rehearsal chart keeps the title, key and return control visible. Return musicians to the same song in Services or their search results in Songs. Use one chart renderer and label whether a key change affects the musician's view, this service or the saved arrangement.

## Where code belongs

| Owner | Responsibility |
| --- | --- |
| Web shell in `src/web` | Routes, page frame, navigation, active church, permissions and locale |
| Proposed `@sundae/ui-web` in `src/packages/ui-web` | Tailwind theme, accessible controls and reusable layouts |
| Product apps in `src/apps` | Data, translations, workflows and specialized UI such as the chart editor |

Shared controls take translated labels, values and callbacks. Keep fetching and permission checks in the shell or app. Keep React and the DOM out of `@sundae/core` so native clients can use their own controls.

### Start small

1. Define typography, spacing, radii, control sizes and colors by purpose in one theme. Pair status colors with text or icons.
2. Demonstrate buttons, fields and feedback in sign-in and invitation forms. Load the theme in the shell. Include the package in Tailwind source scanning, workspace type checks and Vitest browser tests.
3. Extract common behavior when a second screen needs it. Migrate both examples and add a browser test. Domain controls such as the song picker stay in their app.

## Review a change

- Compare similar screens across apps. Explain any differences. Update shared examples, tests and affected screens together.
- Check keyboard and phone use, focus, contrast, enlarged text and long English and French labels.
- Exercise loading, empty, no-match, error and read-only states. Verify recovery preserves work.
- Cover app and church switching in end-to-end tests.
