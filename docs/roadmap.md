# Development roadmap

**The v1 goal is to plan, rehearse and staff a weekly service in Sundae.** Start with shared design patterns and Organization settings. Ship Songs first, then Services and People. One account can serve multiple churches on the same deployment, each with separate data and permissions.

## Where we are

The dashboard supports creating and switching organizations, invitations and member removal. Invitation links still go to server logs. The [app registry](./architecture.md#product-apps) selects apps at build time. Counter is the only app and the [reference implementation](./contributing/adding-an-app.md).

## What belongs where

The platform includes Organization settings. Each standalone app uses the same sign-in and church switcher.

| Area | Owns |
| --- | --- |
| Organization settings | Users, invitations, teams, roles, permissions and enabled apps |
| Songs | Library, arrangements, chart revisions, transposition and rehearsal view |
| Services | Plans, setlists, publishing and volunteer assignments |
| People | Congregation directory, contact details, membership status and imports |

### Organization settings and People

A guest musician can access charts without a directory entry. A congregant can appear in People without a login. Linking the two is optional and grants no permissions. Revoking access preserves the directory entry and leaves other churches unaffected.

### How Songs and Services work together

Services can list music by title alone. With Songs enabled, planners can search arrangements, preview charts and choose a performance key through a typed interface in the web client. Songs checks access separately from service publishing.

Services stores each title, a reference to the chart revision and the performance key. Library edits leave published sets unchanged until a planner adopts a new revision. Disabling Songs hides charts but preserves item titles and order.

## Phase 0. Establish a shared design system

- Prototype the user list and song library on desktop and phone using the [UI and UX guidelines](./contributing/design-guidelines.md). Share [navigation](./contributing/design-guidelines.md#shared-navigation), search, actions and feedback.
- Introduce the web UI package through the sign-in and invitation forms.

**Ready when** users can identify the active church, search, open a record and return to their results in both prototypes without coaching.

## 1. Build Organization settings for multiple churches

- Replace starter branding and navigation with a Sundae dashboard. Disable Counter by default. Keep Organization settings available with no apps enabled.
- Let churches enable a subset of the apps in `sundae.config.ts`. Administrators manage teams, invitations, roles and app permissions. Each app defines its actions.
- Check app availability, membership and permissions on the server. Isolate records, searches, exports and notifications by church. Reject cross-church references.
- Keep the active church visible. Refresh navigation, permissions and cached results on switch. Prevent stale tabs from saving to the wrong church.
- Email invitations and password resets. Keep links and recovery tokens out of production logs.

**Ready when** one account can invite users as an administrator in Church A but cannot do so as a member in B. Revoking access to A blocks its links and API requests while B remains accessible. Test with People disabled.

## 2. Build the song library and chord chart editor

Start the editor alongside Organization settings.

- Search by title, writer or lyric. Save multiple arrangements with independent keys, tempos, time signatures and section orders.
- Import or paste ChordPro, edit inline and preview chords above lyrics. Preserve sections, repeats, line breaks and alignment when text wraps.
- Transpose chord roots and bass notes, preserve chord qualities and support sharps and flats. Offer a read-only rehearsal view with adjustable text and printing.

**Ready when** a musician can transpose an acoustic chart from G to A on a phone. D/F♯ becomes E/G♯ and Em7 becomes F♯m7. Both acoustic and full-band arrangements stay unchanged and private to the church.

## 3. Plan a service and rehearse the set

- Set the date, local time and time zone. Order songs, readings and announcements.
- Publish the set to the worship team. Support chart navigation on phones and tablets and printing the whole set.
- Copy a plan for next week and choose whether to adopt newer chart revisions.

**Ready when** the band can open a republished chart in a new key during rehearsal. Last week's set and the library arrangement keep their original keys.

## 4. Build the People directory

- Create, search, edit and archive records. Agree on essential contact fields and visibility with pilot churches.
- Preview CSV imports, flag duplicates and explain rejected rows before saving. Restrict exports and account linking to authorized users within the church.

**Ready when** a coordinator using People alone can import a roster without creating logins, resolve duplicates and link an invited user to an existing record. Archiving it leaves permissions unchanged.

## 5. Fill the volunteer schedule

- Schedule organization users in Services. Enabling People adds contacts without accounts.
- Define roles and team scheduling permissions. Flag conflicts and track pending, accepted, declined and unfilled roles.
- Send requests and change notifications. Let volunteers respond and see assignments on a phone. Link musicians to sets they can access.
- Copy roles to next week and clear previous responses.

**Ready when** a coordinator can replace a volunteer who declines, publish the schedule and prepare next Sunday without a spreadsheet.

## 6. Pilot and release v1

Pilot for several weeks with two churches on one deployment and a musician serving both. Track stale charts, missed requests, permission errors and work outside Sundae.

- Test editing, rehearsal and scheduling in English and French, on phones and by keyboard. Repeat the usability check in People and Services.
- Test no apps, each app alone, Songs with Services and all three together. Disabling an app must block its pages and API only in that church.
- Switch churches across two tabs. Verify isolation of searches, charts, exports and notifications.
- Document configuration, email, migrations, upgrades, backups and recovery in the [self-hosting guide](./self-hosting.md).

**Ready for v1 when** musicians can rehearse from phones in the published keys, coordinators can fill schedules independently and another operator can install, upgrade and restore Sundae with charts, sets and assignments intact.

## After v1

Choose priorities with pilot churches.

| Candidate | First outcome |
| --- | --- |
| People | Group households and organize records with tags or custom fields. |
| Calendar (standalone) | Publish events and show service plans alongside them when Services is enabled. |
| Check-Ins (standalone) | Record and correct attendance. Review safeguarding and pickup procedures before child check-in. |
| Mobile client | Open sets and charts offline. Use rehearsal feedback to assess the need for a native client. |

## First contributions

These can start in parallel.

1. Prototype the user list and song library side by side. Document shared interactions.
2. Test switching churches, denied invitations and revocation with one account and two roles.
3. Write the Songs transposition function in pure TypeScript. Test slash chords, minor sevenths, sharps, flats and round trips to the original key.
