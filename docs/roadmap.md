# Development roadmap

**Establish common design patterns, build Organization settings, then ship Songs as the first standalone app.** The proposed goal for v1 is for a church to prepare and run a weekly service in Sundae. A worship leader builds a set, musicians rehearse in the right keys, and a coordinator fills the volunteer schedule.

One Sundae deployment should serve multiple churches. A musician who serves at two churches should sign in once, switch between them and see the right library, plans and permissions in each.

## Where we are

The web dashboard already supports creating and switching organizations, inviting members and removing them. Invitation links currently go to the server log. The [app registry](/architecture#product-apps) lets a deployment choose its apps at build time. Counter is the only product app and serves as the [reference implementation](/contributing/adding-an-app).

## What belongs where

The following boundaries are proposed for v1. A standalone app can be the only product app a church uses. All apps share one deployment, sign-in and organization switcher.

| Area | How it ships | What it owns |
| --- | --- | --- |
| Organization settings | Built into the platform | Users, invitations, teams, roles, permissions and enabled apps for each church |
| Songs | Standalone app | Song library, arrangements, chord charts, transposition, rehearsal view and printing |
| Services | Standalone app | Service plans, order of service, setlists, publishing and volunteer assignments |
| People | Standalone app | Congregation directory, contact details, church membership status, imports and optional links to accounts |

### Organization settings and People

In **Organization settings**, administrators decide who can use Sundae at their church and what they can do. They can invite a guest musician to read charts in Songs even if the church has never enabled People.

**People is the church's directory.** A coordinator can record a person's contact details and church membership status without creating a login. Becoming a member of the congregation grants no access to Sundae.

A church can link a directory entry to an account. The same account can belong to two churches, each with its own roles and optional directory entry. Changing contact details in one church leaves the other church's records untouched. Revoking access to one church preserves its directory entry and the user's access elsewhere.

### How Songs and Services work together

A worship team can use Songs just to rehearse. A church can use Services to plan readings, messages and music by title alone. With both apps enabled, a planner can search the library, preview a chart and select an arrangement and key inside the service plan.

- Songs owns the chart and its revisions. Services stores the item title, a reference to the selected revision and the performance key. A library edit leaves published sets unchanged until a planner chooses a newer revision.
- The web client connects the packages through a small, typed interface for searching arrangements and rendering a selected revision in a key. Songs checks access for the current church. Publishing a service grants no permission to edit the library.
- If Songs is disabled, existing plans retain their item titles and order. Chart links and previews disappear.

## Phase 0. Establish a shared design system

Someone who has learned to find and edit a user in Organization settings should already know how to find and edit a song. Start with two representative screens and use the [UI and UX guidelines](./contributing/design-guidelines.md) to make those decisions reusable.

- Prototype the user list and song library on desktop and phone. Use the [shared navigation structure](./contributing/design-guidelines.md#shared-navigation) and the same pattern for search, actions and feedback.
- Define the first shared styles and controls in a web UI package. Apply them to the existing sign-in and invitation forms so contributors have working examples.
- Walk through both prototypes with a worship leader. Record where they hesitate and revise the guidelines before building more screens.

**Ready when** someone can learn to search, open a record and return to the same results in one prototype, then repeat the task in the other without coaching. Check that they can name the active church on both screens. Continue growing the component library as the apps take shape.

## 1. Build Organization settings for multiple churches

Extend the existing organization dashboard and put **Organization settings** in the platform's Settings menu. Administrators can manage the active church even when no product apps are enabled.

- Replace starter branding and example navigation with a Sundae dashboard. Keep Counter available to contributors and disable it in the default build.
- Keep the active church visible throughout the dashboard. When someone switches churches, refresh permissions, navigation and cached results. An old tab must never save a change to the wrong church.
- Let administrators invite users, manage teams, change roles and revoke access within their church. Each app defines its actions, such as reading charts or editing songs. Administrators assign those permissions in Organization settings.
- Keep `sundae.config.ts` as the list of apps available to the deployment. Let each church enable a subset. Enforce app availability, current membership and permission for the requested action on the server.
- Scope records, searches, exports and notifications to one organization. Reject links between records from different churches, even when the same account belongs to both.
- Deliver invitations and password resets by email. Keep invitation links and recovery tokens out of production logs.

**Ready when** one account can administer Church A and be an ordinary member of Church B. Switching to B removes admin controls and the server rejects attempts to invite members there. Removing the account from A blocks its existing links and API requests to A while leaving B accessible. Run this test with People disabled.

## 2. Build the song library and chord chart editor

Ship Songs without requiring Services or People. Begin work on the chart editor alongside Organization settings so musicians can test it early.

- Search by title, writer or lyric. Keep multiple arrangements of one song, each with its own key, tempo, time signature and section order.
- Paste or import a ChordPro chart, edit chords inline with lyrics and preview chords above the correct words. Preserve section labels, repeats and line breaks.
- Transpose a chart without changing the saved arrangement. Transpose both parts of slash chords, preserve chord qualities and support sharps and flats.
- Give musicians a read-only rehearsal view with adjustable text size and a printable chart. Keep chord placement readable when lines wrap on a phone.

**Ready when** a leader can save acoustic and full-band arrangements of one song. A musician can open the acoustic chart on a phone and transpose it from G to A. The chart shows D/F♯ as E/G♯ and Em7 as F♯m7, and both saved arrangements remain unchanged. The song stays out of other churches' search results.

## 3. Plan a service and rehearse the set

Connect Songs to Services before adding volunteer scheduling. Musicians can join through church invitations at this stage.

- Set the service date, local time and time zone. Arrange songs, readings, announcements and other items in order.
- Choose an arrangement and key for each song in the set. Keep the key specific to that service so the same song can be used in different keys on different dates.
- Publish a set to the worship team. Let musicians move between charts in order on a phone or tablet and print the whole set.
- Copy a plan to the following week. Allow a planner to adopt a newer chart revision for the new service.

**Ready when** a worship leader can change the opening song's key during rehearsal, publish the change and have the band open the updated chart from the set. Last week's set and the library arrangement keep their original keys.

## 4. Build the People directory

Let a church maintain a congregation directory even if only a few people use Sundae.

- Create, search, edit and archive records with names, contact details and church membership status.
- Let authorized users link an existing directory entry to an account in the same organization. Keep roles and permissions in Organization settings.
- Preview a CSV import, flag possible duplicates and explain rejected rows before saving. Restrict exports to authorized users.
- Decide with pilot churches which contact fields coordinators need and who can see them. Start with the minimum.

**Ready when** a coordinator can import a roster without creating logins, resolve a duplicate and link an invited user to their existing record. Archiving that record leaves the user's permissions unchanged. Run this test with People as the only enabled app.

## 5. Fill the volunteer schedule

With Services alone, coordinators can schedule anyone with an account in the organization. Enabling People adds directory contacts who have yet to create an account.

- List the roles needed for a service and define who can schedule each team.
- Let coordinators assign volunteers, flag overlapping assignments and send requests. Show pending, accepted, declined and unfilled roles.
- Let volunteers accept or decline on a phone and see their own upcoming assignments. Give scheduled musicians a direct link to the set, subject to their chart permissions. Notify affected volunteers when a published plan changes.
- When copying a plan, carry over the roles and clear the previous week's responses.

**Ready when** a coordinator can schedule a Sunday service, replace a volunteer who declines, publish the updated schedule and prepare the following Sunday without a spreadsheet.

## 6. Pilot and release v1

Pilot with two churches on one deployment for several consecutive weeks. Include a musician who serves at both. Track outdated charts, missed requests, incorrect permissions and steps that still require a separate tool.

- Test editing, rehearsing and scheduling in English and French, on small screens and with keyboard navigation. Repeat the cross-app usability check with People and Services.
- Test Organization settings with no product apps, each standalone app, Songs with Services, and all three apps together. Verify that disabling an app in one church blocks its pages and API calls only there.
- Switch churches with two tabs open. Verify that search results, charts, directory exports and schedule notifications stay with the intended church.
- Publish a [self-hosting guide](/self-hosting) covering configuration, email delivery, database migrations, upgrades, backups and recovery.

**Ready for v1 when** the band can rehearse from phones using the published keys, the coordinator can fill the schedule without developer help, and a second operator can follow the guide to install Sundae, upgrade it and restore a backup with charts, sets and assignments intact.

## After v1

Choose the next milestone with pilot churches. Each candidate has a first useful outcome.

| Candidate | First outcome |
| --- | --- |
| People (directory enhancements) | A coordinator can group people into households and use tags or custom fields to organize the directory. |
| Calendar (standalone app) | A coordinator can publish a church event and see it alongside services when Services is enabled. |
| Check-Ins (standalone app) | An authorized volunteer can record attendance at an event and correct a mistake. Review safeguarding and pickup procedures with churches before adding child check-in. |
| Mobile (client) | A musician can open a set and its charts offline. Use rehearsal feedback to decide whether this needs a native client. |

## First contributions

These tasks can start in parallel.

1. Prototype the user list and song library side by side. Document what stays in place when a user changes apps.
2. Extend the organization integration tests with one account that has different roles in two churches. Cover switching, a denied invitation and removal from just one church.
3. Walk through a recent set with a worship leader and a musician. Collect examples of key changes, repeated sections and chord placement that are hard to read during rehearsal.
4. Start the Songs package with a pure TypeScript transposition function and tests for slash chords, minor sevenths, sharps, flats and a round trip back to the original key.
