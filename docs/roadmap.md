# Development roadmap

**The v1 goal is to plan, rehearse and staff weekly services.** One account can serve several churches on one deployment, each with separate data and permissions.

## Where we are

The dashboard supports organization creation, switching, invitations and member removal. Invitations still go to server logs. [Counter](./contributing/adding-an-app.md) is the only app in the [build-time registry](./architecture.md#product-apps).

## What belongs where

The platform includes Organization settings. Three standalone apps share sign-in and church switching. Ship Songs first, then Services and People.

### Organization settings and People

Organization settings manages access. People tracks contacts and church membership. Guests can use Songs without directory entries. Directory entries need no login. Linking records grants no permissions, and revoking access preserves directory entries.

### How Songs and Services work together

Services works with song titles alone. A typed web interface adds arrangement search and chart previews when Songs is enabled. Songs checks access independently.

Services stores titles, chart revision references and performance keys. Planners opt into library revisions. Disabling Songs hides charts but preserves titles and order.

## Phase 0. Establish a shared design system

Prototype the user list and song library on desktop and phone using the [UI guidelines](./contributing/design-guidelines.md) and [shared menu](./contributing/design-guidelines.md#shared-navigation). Introduce shared controls in sign-in and invitation forms.

**Ready when** users can identify the church, search, open a record and return to results in both prototypes unaided.

## 1. Build Organization settings for multiple churches

- Replace starter navigation and branding. Disable Counter by default. Keep settings available without apps.
- Let churches choose apps from `sundae.config.ts` and manage teams, roles and app-defined permissions.
- Enforce membership, app availability and permissions server-side. Reject cross-church references and prevent stale tabs from saving to the wrong church.
- Email invitations and password resets. Exclude links and tokens from production logs.

**Ready when** one account can invite users in Church A as an administrator but lacks that permission in Church B. Revoking access to A blocks its links and API calls while B stays accessible. Test without People.

## 2. Build the song library and chord chart editor

Start alongside Organization settings.

- Search by title, writer or lyric. Save key, tempo, time signature and section order per arrangement.
- Import or paste ChordPro. Edit inline, preserving sections, repeats, line breaks and chord alignment above wrapped lyrics.
- Transpose roots and bass notes with sharps or flats, preserving chord quality. Support read-only rehearsal, text resizing and printing.

**Ready when** transposing G to A on a phone turns D/F♯ into E/G♯ and Em7 into F♯m7. Saved arrangements stay unchanged and private to the church.

## 3. Plan a service and rehearse the set

Schedule by local date, time and time zone. Order songs, readings and announcements. Publish sets with phone and tablet navigation, full-set printing and weekly copying.

**Ready when** the band sees a republished key change while last week's set and the library retain their original keys.

## 4. Build the People directory

Create, search, edit and archive records. Agree on contact fields and visibility with pilot churches. Preview CSV duplicates and rejected rows with reasons. Restrict exports and account linking by church and permission.

**Ready when** a coordinator using People alone can import a roster without creating logins, resolve duplicates and link invited users to existing records. Archiving leaves permissions unchanged.

## 5. Fill the volunteer schedule

- Schedule account holders in Services and contacts without accounts through People. Define team scheduling permissions and flag conflicts.
- Track open roles and pending, accepted or declined requests. Support mobile responses, assignment lists, change alerts and permitted chart links.

**Ready when** coordinators can replace a volunteer who declines, publish the schedule and copy roles to next week without copying responses or using a spreadsheet.

## 6. Pilot and release v1

Pilot for several weeks with two churches on one deployment and a musician serving both. Track stale charts, missed requests, permission errors and work outside Sundae.

- Test editing, rehearsal and scheduling in English and French by phone and keyboard. Repeat Phase 0 in People and Services.
- Test zero apps, each alone, Songs with Services and all three. Disabling an app must block pages and API calls only in that church.
- Switch churches in two tabs. Verify isolation of searches, charts, exports and notifications.
- Document configuration, email, migrations, upgrades, backups and recovery in the [self-hosting guide](./self-hosting.md).

**Ready for v1 when** musicians rehearse in published keys on phones, coordinators fill schedules unaided and another operator can install, upgrade and restore Sundae with charts, sets and assignments intact.

## After v1

Prioritize with pilot churches.

- **People** — Households, tags and custom fields.
- **Calendar** — Standalone events with optional service plans.
- **Check-Ins** — Standalone attendance and corrections. Review safeguarding and pickup before child check-in.
- **Mobile** — Offline sets and charts. Assess native client needs during rehearsals.

## First contributions

1. Prototype both lists and document shared interactions.
2. Test switching, denied invitations and revocation across churches.
3. Implement transposition in pure TypeScript. Test slash chords, minor sevenths, sharps, flats and round trips.
