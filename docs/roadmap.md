# Development roadmap

**The v1 goal is to plan, rehearse and staff weekly services.** One account can serve several churches on one deployment, each with separate data and permissions.

## Where we are

The dashboard supports organization creation, switching, invitations and member removal. Invitations still go to server logs. [Counter](./contributing/adding-an-app.md) is the only app in the [build-time registry](./architecture.md#product-apps).

## What belongs where

```mermaid
flowchart TB
  subgraph platform["Platform"]
    auth["Sign-in and<br>church switching"]
    org["Organization settings:<br>roles and permissions"]
  end

  subgraph apps["Apps with their own pages"]
    songs["Songs:<br>library and chord charts"]
    services["Services:<br>plans and published sets"]
    more["More apps:<br>enabled per deployment"]
    people["People:<br>contacts and membership"]
  end

  auth --> songs
  auth --> services
  auth -.-> more
  auth --> people
  songs -. "search and charts<br>when enabled" .-> services
  org -. "linking grants<br>no permissions" .-> people

  classDef future stroke-dasharray: 6 4
  class more future
```

- Guests use Songs without a directory entry, and directory entries need no login.
- Revoking access leaves the directory entry in place.
- Services stores titles, chart revision references and performance keys, and planners opt into library revisions. Disabling Songs hides charts but keeps titles and order.
- Songs checks access itself rather than trusting Services.

## Order of work

```mermaid
flowchart LR
  p1["Phase 1<br>Shared design system"]
  p2["Phase 2<br>Organization settings"]
  p3["Phase 3<br>Songs"]
  p4["Phase 4<br>Services"]
  p5["Phase 5<br>People and scheduling"]
  v1(["Pilot and release v1"])

  p1 --> p2
  p1 --> p3
  p2 --> p4
  p3 --> p4
  p2 --> p5
  p4 --> p5
  p5 --> v1
```

## Phase 1. Shared design system

Prototype the user list and song library on desktop and phone. Use each [app schema](./contributing/adding-an-app.md#app-schema) to build the [shared menu](./contributing/design-guidelines.md#shared-navigation). Test each app's own sections in both layouts. Reuse the controls in sign-in and invitation forms.

::: tip Ready when
Users can identify the church, search, open a record and return to results in both prototypes unaided.
:::

## Phase 2. Organization settings

Each church manages its roles and chooses which of the apps the deployment offers it runs. Use app definitions to list descriptions, settings and permissions. Check required dependencies for each church. Organization settings work with zero apps. Enforce church isolation on the server, even for stale tabs. Send invitations and password resets by email.

Teams are not part of the product. If they are ever built, a team is a group of people **within a single church**, owned by `@sundae/app-churches` with a `church_id`, rather than the organization-scoped table Better Auth's plugin offers. Recording it here keeps the question from being reopened by the shape of a dependency.

::: tip Ready when
One account can invite users in Church A as an administrator but lacks that permission in Church B. Revoking access to A blocks its links and API calls while B stays accessible. Test without People.
:::

## Phase 3. Song library and chord charts

Songs ships as its own app package and works independently; the client mounts its page and menu.

The [Songs overview](./apps/songs/index.md) follows one song from a private draft to a shared set. The [Songs roadmap](./apps/songs/roadmap.md) explains what to prototype, what the first release should include and what can wait.

Charts become worth keeping in Sundae rather than in a shared drive. Songs are found by title, writer or lyric, arrangements carry their own key, tempo, time signature and sections, and ChordPro survives editing with chords still aligned over wrapped lyrics. Transposition has to be exactly right, roots and bass notes alike, so one chart serves a phone, a resized screen or paper.

::: tip Ready when
Transposing G to A on a phone turns D/F♯ into E/G♯ and Em7 into F♯m7. Saved arrangements stay unchanged and private to the church.
:::

## Phase 4. Service plans and sets

The plan editor accepts manual titles and offers a library picker in the client when the [Songs app](./contributing/adding-an-app.md#app-schema) is enabled.

A week of planning becomes something the band can follow on Sunday. A plan belongs to a local date, time and time zone, and orders songs, readings and announcements. Publishing is what the band sees: navigable on a phone, printable in full, copied into next week rather than rebuilt.

::: tip Ready when
The band sees a republished key change while last week's set and the library retain their original keys.
:::

## Phase 5. People and scheduling

People imports contacts from CSV, previews duplicates and rejected rows before saving, and limits exports to the active church. Services schedules account holders independently. When enabled, People adds a picker for contacts without logins. Coordinators see open roles, conflicts and responses. Volunteers answer on a phone and see only the charts they can access.

::: tip Ready when
A coordinator can import a roster without creating logins, resolve duplicates and link invited users to existing records, and archiving leaves permissions unchanged. They can replace a volunteer who declines, publish the schedule and copy roles to next week without a spreadsheet.
:::

## Pilot and release v1

Pilot for several weeks with two churches on one deployment and a musician serving both. Track stale charts, missed requests, permission errors and work done outside Sundae.

- Test editing, rehearsal and scheduling in English and French, by phone and keyboard. Repeat the Phase 1 check in People and Services.
- Test zero apps, each alone, Songs with Services and all three. Disabling an app must block pages and API calls in that church only.
- Switch churches in two tabs and verify isolation of searches, charts, exports and notifications.
- Document configuration, email, migrations, upgrades, backups and recovery in the [self-hosting guide](./self-hosting.md).

::: tip Ready for v1 when
Musicians rehearse in published keys on phones, coordinators fill schedules unaided and another operator can install, upgrade and restore Sundae with charts, sets and assignments intact.
:::

## After v1

Prioritize with pilot churches.

- **More apps** — Anything else a church runs ships as another app in the [registry](./architecture.md#product-apps), enabled per deployment. Calendar (standalone events, optionally linked to service plans) and Check-Ins (standalone attendance and corrections, with safeguarding and pickup settled before child check-in) are the first candidates.
- **People** — Households, tags and custom fields.
- **Mobile** — Offline sets and charts. Assess native client needs during rehearsals.
