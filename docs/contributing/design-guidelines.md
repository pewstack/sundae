# UI and UX guidelines

These are the proposed conventions for the [first design milestone](../roadmap.md#phase-0-establish-a-shared-design-system). The shared web UI package and reference screens are planned work.

**Make familiar tasks work the same way across apps.** A volunteer should always know which church they are working in, what they can do next and how to get back. Give specialized tasks, such as reading a chord chart during rehearsal, the space they need.

## Shared navigation

The web shell renders one menu for every app. Keep the following groups in the same order on desktop and in the phone menu.

| Group | What users find there |
| --- | --- |
| Church | The active church and the switcher for people who belong to several churches |
| Dashboard and apps | Dashboard, then the apps the user can open in this church, in a consistent order |
| Current app | Sections within the active app, when it has more than one destination |
| Settings and account | Organization settings for authorized users, then personal settings and sign out |

For example, opening **Services** might reveal **Plans** and **My schedule**. Switching to **Songs** takes the user straight to the library if that's its only destination. Keep **Add song** and **Create service** on their respective pages so the menu stays focused on destinations.

- Use the same navigation data for the desktop sidebar and the labeled menu on phones. Show the church and current app even when the menu is closed.
- Mark the current destination visually and with `aria-current="page"`. Make the menu keyboard accessible. Closing it with Escape returns focus to the menu button.
- Filter destinations by enabled apps and permissions while preserving their relative order. If a user switches to a church where the current app is unavailable, take them to that church's dashboard.

## What stays in place

- **Context.** Switching apps keeps the current church. Switching churches refreshes navigation, permissions and results. If an edit is unsaved, give the user a chance to stay before switching. Never carry a draft into another church.
- **Page layout.** Start with a clear title and one primary action when there is an obvious next step. Put search and filters immediately above results. Keep secondary actions close to the record they affect.
- **Language.** Use sentence case and name the action. “Invite user” sends an invitation to join the organization. “Add person” creates a directory record in People. Keep that distinction in each locale.

## One pattern for finding records

Use the same sequence in Organization settings, Songs and People. The app supplies the content and the actions available to the current user.

| Screen | Primary action | Search by | Open a result to see |
| --- | --- | --- | --- |
| Users in Organization settings | Invite user | Name or email | Roles and app access |
| Song library | Add song | Title, writer or lyric | Arrangements and charts |
| People directory | Add person | Name or contact details | Contact details and church membership |

Make the record name a link. Returning to the list restores the query, filters, scroll position and focus within that church. On a narrow screen, keep the name and most useful detail visible and move less important fields into the record view.

Distinguish an empty collection from a search with no matches. Offer the first permitted action for an empty collection and a way to clear filters for no matches. Show a separate error if loading failed.

## Forms and feedback

- Give every field a visible label. Put guidance and validation errors beside the field and associate them with the control. Keep the input after a failed submission. If validation fails, move focus to the first invalid field.
- Prevent duplicate submissions while saving. Announce success or failure to assistive technology. Show persistent errors near the affected action so people can recover.
- Explain the consequence of a destructive action and name the affected record and church. Use a specific confirmation such as “Remove access”. Return focus to the initiating control or the next logical item.
- Use the same focus treatment and keyboard behavior across apps. Provide buttons for actions such as moving a service item up or down so dragging is optional.

## Where a different layout helps

A rehearsal view can give a chart the whole screen. Keep the song title, key and a clear way back to the set in reach. A musician who opens a chart from Services should return to that service at the same song. A musician who opens it from Songs should return to their library results.

Use the same chart renderer in both places. Make it clear whether a key change affects only the musician's view, the service or the saved arrangement.

## Where code belongs

| Owner | Responsibility |
| --- | --- |
| Web shell in `src/web` | Routes, page frame, navigation, active church, permissions and locale |
| Proposed `@sundae/ui-web` in `src/packages/ui-web` | Tailwind theme, accessible controls and reusable layouts shared by the shell and web app UIs |
| Product apps in `src/apps` | Workflows, data, translations and specialized UI such as the chart editor and service planner |

Keep `@sundae/core` independent of React and the DOM. A future native client can follow the same language and interaction patterns with native controls.

### Start small

1. Define shared names for colors by purpose, such as surface, text, action, danger and focus. Set a common type scale, spacing, radii and control sizes in one Tailwind theme. Use text or icons alongside color for status.
2. Start with buttons, labeled fields and feedback messages. Use the sign-in and invitation forms to demonstrate normal, pending, invalid and failed states. Have the shell load the theme and include the package in Tailwind source scanning.
3. Keep a new pattern in its first screen until another screen needs the same behavior. Then extract the common parts, migrate both examples and add a browser test. A song picker can stay in Songs even when Services uses it.

Shared controls accept translated labels, values and callbacks. Keep routing, data fetching and permission decisions in the consuming shell or app. When a shared interaction changes, update its example, tests and affected screens in the same pull request.

When introducing the package, add it to the workspace type checks and include its component tests in the Vitest browser project. That project currently looks for component tests only under `src/web`.

## Review a change

- Compare the screen with a similar one in another app. Document any deliberate difference and the task it helps.
- Try the workflow with a keyboard and on a phone. Check visible focus, readable contrast, text enlargement and long English and French labels.
- Exercise loading, empty, no-match, error and read-only states where applicable. Check that the user can recover without losing work.
- Test shared control behavior in the browser. Cover the full journey between apps and organization changes in the web client's end-to-end tests.
