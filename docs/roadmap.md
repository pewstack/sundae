# Development roadmap

**Start with multi-organization administration, then ship Songs as the first standalone app.** The proposed goal for v1 is for a church to prepare and run a weekly service in Sundae. A worship leader builds a set, musicians rehearse in the right keys, and a coordinator fills the volunteer schedule.

One Sundae deployment should serve multiple churches. A musician who serves at two churches should sign in once, switch between them and see the right library, plans and permissions in each.

## Where we are

The web dashboard already supports creating and switching organizations, inviting members and removing them. Invitation links currently go to the server log. The [app registry](/architecture#product-apps) lets a deployment choose its apps at build time. Counter is the only product app and serves as the [reference implementation](/contributing/adding-an-app).

## What belongs where

The following boundaries are proposed for v1. A standalone app can be the only product app a church uses. All apps share one deployment, sign-in and organization switcher.

| Area | How it ships | What it owns |
| --- | --- | --- |
| Admin | Built into the platform | Organizations, memberships, invitations, teams, roles and access to apps |
| Songs | Standalone app | Song library, arrangements, chord charts, transposition, rehearsal view and printing |
| Services | Standalone app | Service plans, order of service, setlists, publishing and volunteer assignments |
| People | Standalone app | Directory records, contact details, imports and optional links to accounts |

**Use Admin for access and People for the directory.** A guest musician can accept an invitation to read charts without a directory entry. A coordinator can add a volunteer to People without creating a login. Linking a directory record to an account within a church grants no permissions by itself.

### How Songs and Services work together

A worship team can use Songs just to rehearse. A church can use Services to plan readings, messages and music by title alone. With both apps enabled, a planner can search the library, preview a chart and select an arrangement and key inside the service plan.

- Songs owns the chart and its revisions. Services stores the item title, a reference to the selected revision and the performance key. A library edit leaves published sets unchanged until a planner chooses a newer revision.
- The web client connects the packages through a small, typed interface for searching arrangements and rendering a selected revision in a key. Songs checks access for the current church. Publishing a service grants no permission to edit the library.
- If Songs is disabled, existing plans retain their item titles and order. Chart links and previews disappear.

## 1. Administer multiple organizations

Extend the existing organization dashboard first. Every deployment needs a way to manage users and permissions, even when it runs no product apps.

- Replace starter branding and example navigation with a Sundae dashboard. Keep Counter available to contributors and disable it in the default build.
- Keep the active church visible throughout the dashboard. When someone switches churches, refresh permissions, navigation and cached results. An old tab must never save a change to the wrong church.
- Let admins invite members, manage teams, change roles and revoke access within their church. Each app defines its actions, such as reading charts or editing songs. Admin assigns those permissions to members in that organization.
- Keep `sundae.config.ts` as the list of apps available to the deployment. Let each church enable a subset. Enforce app availability, current membership and permission for the requested action on the server.
- Scope records, searches, exports and notifications to one organization. Reject links between records from different churches, even when the same account belongs to both.
- Deliver invitations and password resets by email. Keep invitation links and recovery tokens out of production logs.

**Ready when** one account can administer Church A and be an ordinary member of Church B. Switching to B removes admin controls and the server rejects attempts to invite members there. Removing the account from A blocks its existing links and API requests to A while leaving B accessible. Run this test with People disabled.

## 2. Build the song library and chord chart editor

Ship Songs without requiring Services or People. Begin work on the chart editor alongside Admin so musicians can test it early.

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

Let a coordinator enter a small team without requiring every volunteer to create an account.

- Create, search, edit and archive people with names and contact details. Link existing worship team accounts to their directory records.
- Preview a CSV import, flag possible duplicates and explain rejected rows before saving. Restrict exports to authorized users.
- Decide with pilot churches which contact fields coordinators need and who can see them. Start with the minimum.

**Ready when** a coordinator can import a roster, resolve a duplicate, invite an existing person and find a single record for them afterward. The directory runs with People as the only enabled app.

## 5. Fill the volunteer schedule

Let a coordinator schedule church members in Services alone. When People is enabled, extend the picker to directory contacts who have yet to create an account.

- List the roles needed for a service and define who can schedule each team.
- Let coordinators assign volunteers, flag overlapping assignments and send requests. Show pending, accepted, declined and unfilled roles.
- Let volunteers accept or decline on a phone and see their own upcoming assignments. Give scheduled musicians a direct link to the set, subject to their chart permissions. Notify affected volunteers when a published plan changes.
- When copying a plan, carry over the roles and clear the previous week's responses.

**Ready when** a coordinator can schedule a Sunday service, replace a volunteer who declines, publish the updated schedule and prepare the following Sunday without a spreadsheet.

## 6. Pilot and release v1

Pilot with two churches on one deployment for several consecutive weeks. Include a musician who serves at both. Track outdated charts, missed requests, incorrect permissions and steps that still require a separate tool.

- Test editing, rehearsing and scheduling in English and French, on small screens and with keyboard navigation.
- Test Admin alone, each standalone app, Songs with Services, and all three apps together. Verify that disabling an app in one church blocks its pages and API calls only there.
- Switch churches with two tabs open. Verify that search results, charts, directory exports and schedule notifications stay with the intended church.
- Publish a [self-hosting guide](/self-hosting) covering configuration, email delivery, database migrations, upgrades, backups and recovery.

**Ready for v1 when** the band can rehearse from phones using the published keys, the coordinator can fill the schedule without developer help, and a second operator can follow the guide to install Sundae, upgrade it and restore a backup with charts, sets and assignments intact.

## After v1

Choose the next milestone with pilot churches. Each candidate has a first useful outcome.

| Candidate | First outcome |
| --- | --- |
| Calendar (standalone app) | A coordinator can publish a church event and see it alongside services when Services is enabled. |
| Check-Ins (standalone app) | An authorized volunteer can record attendance at an event and correct a mistake. Review safeguarding and pickup procedures with churches before adding child check-in. |
| Mobile (client) | A musician can open a set and its charts offline. Use rehearsal feedback to decide whether this needs a native client. |

## First contributions

These tasks can start in parallel.

1. Extend the organization integration tests with one account that has different roles in two churches. Cover switching, a denied invitation and removal from just one church.
2. Walk through a recent set with a worship leader and a musician. Collect examples of key changes, repeated sections and chord placement that are hard to read during rehearsal.
3. Start the Songs package with a pure TypeScript transposition function and tests for slash chords, minor sevenths, sharps, flats and a round trip back to the original key.
