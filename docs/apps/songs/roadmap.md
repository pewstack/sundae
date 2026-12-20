---
outline: [2, 3]
---

# Songs roadmap

**A worship leader can prepare Friday’s set, and every musician can rehearse the right version in the right key.** Songs 1.0 should make that possible with a church’s own music, on a phone, tablet, desktop or printed chart.

| Milestone | What musicians can do | Status |
| --- | --- | --- |
| [Prototype](#prototype-with-musicians) | Try the workflow with sample music. | In progress |
| [M1 · Library](#m1) | Save a chart and find it on another device. | Planned |
| [M2 · Charts](#m2) | Import, edit, transpose and print a part. | Planned |
| [M3 · Rehearsal](#m3) | Prepare a complete set for the band. | Planned |
| [M4 · Pilot](#m4) | Use Songs for four consecutive rehearsals. | Planned |
| [Songs 1.0](#release) | Rely on Songs for weekly rehearsals. | Planned |
| [M5 · Preparation](#m5) | Bring existing music into Songs faster. | Proposed |
| [M6 · Performance](#m6) | Keep playing when the connection drops. | Proposed |
| [M7 · Collaboration](#m7) | Follow a leader across devices. | Proposed |

<a id="feature-inventory"></a>The [feature inventory](./features.md) tracks each proposal by subject, milestone and status. The [development plan](./development.md) breaks the next milestone into tasks. Songs 1.0 is part of [Sundae’s Phase 3](../../roadmap.md#phase-3-song-library-and-chord-charts). The [Sundae v1 pilot](../../roadmap.md#pilot-and-release-v1) also covers service planning and scheduling.

## Product principles

- Show the arrangement, revision and sounding key wherever musicians read or print a chart.
- Keep each player’s capo, chord display and text size personal.
- Keep the rehearsed revision until a leader explicitly adopts another one.
- Protect drafts and check access to the selected church’s music on every request.
- Make the full rehearsal workflow usable without AI, paid integrations or Services.

## Prototype with musicians

Try the [Songs prototype](./index.md) with sample music on a phone and desktop. Ask a musician to find a song by a lyric, insert a chord above a syllable, copy a draft to the library and prepare the guitarist’s part. Before they save, ask them to predict [who sees each change](#who-sees-a-key-change).

Try the simulated leader controls separately. Ask the guitarist to look ahead, then use **Catch up** to find the final chorus. This tests the controls on one device. Connecting devices is a [later proposal](#m7).

::: tip Ready for M1
Musicians complete the main tasks unaided and can explain which changes affect their draft, their view, Friday’s set or the library. Record where they hesitate and which formats they currently use for charts.
:::

## First release

### M1. Shared song library {#m1}

Readers can search the church’s library and keep [private text drafts](./features.md#s037). Editors can [copy a draft](./features.md#s005) into the library, manage song details, credits and [named arrangements](./features.md#s048), and archive or restore songs. Use [existing church permissions](../../architecture.md#roles-and-permissions) to grant access.

**Ready when**

- An editor saves a chart on a laptop. A reader finds it by title, writer or a remembered lyric on a phone, even after a server restart.
- A search for `lumiere` finds `[D]Lu[A]mière`. Archived songs disappear from results until restored.
- Only the author sees the draft. Editing it after copying leaves the library copy unchanged.
- Switching churches, disabling Songs or revoking access blocks unauthorized reads and writes, including from an open tab.

### M2. Reliable chord charts {#m2}

An editor can paste lyrics or ChordPro text, import a ChordPro file, insert chords and preview sections in an M1 arrangement. They can recover interrupted edits, [publish a revision](./features.md#s050) and export ChordPro. Each musician can read or [print a part](./features.md#s097) with or without chords.

**Ready when**

- A chart keeps its words, chords, comments and unknown directives through import, editing and export. Setting the original key leaves the pasted chords intact.
- Transposing G to A turns D/F♯ into E/G♯ and Em7 into F♯m7. Capo 2 restores G shapes without changing the sounding key.
- English and French charts keep chords with their syllables at 320 px, at 200% zoom and on A4 and Letter paper. Check keyboard and screen reader access.
- A failed save is visible and recoverable. Readers can still open the last published revision.

### M3. Setlists and rehearsal {#m3}

A leader can build or duplicate a [standalone setlist](./features.md#s079), then add, remove, reorder or repeat songs. For each appearance, they choose a published revision from M2 and a [performance key](./features.md#s080). They can send a link to members who already have access.

**Ready when**

- A leader prepares a five-song rehearsal. Three musicians open the same set on separate devices and navigate songs and sections independently in stage mode.
- Changing one appearance of a song leaves its repeat, last week’s set and the library untouched. Publishing a library edit leaves both sets on their chosen revisions.
- A member link opens the intended set or explains that it is unavailable. The link grants no access of its own.

#### Who sees a key change?

| Choice | What happens in Friday’s rehearsal |
| --- | --- |
| Save to this set | The band plays in A. The pianist reads A, E/G♯ and F♯m7. Last week’s set and the saved arrangement stay in G. |
| Only me | The guitarist reads G, D/F♯ and Em7 with **Capo 2 · Sounds in A** on screen and paper. The singer can choose large lyrics. |
| Publish to library | An editor creates a revision. Friday keeps the rehearsed version until the leader adopts the update. |

### M4. Pilot and stabilization {#m4}

Invite one or two churches to use the M3 workflow with their own music for four consecutive rehearsals. Observe preparation and rehearsal on the devices they normally use. Track incorrect keys, stale charts, failed imports, access problems and any work that still requires another tool.

**Ready when**

- Leaders and musicians complete the weekly workflow unaided. They have reviewed the [pilot observations](./research.md#pilot-observations) and identified the most important remaining problems.
- No known critical data loss or access issues remain. An operator can [back up and restore](./features.md#s034) the library, drafts, revisions and sets with permissions intact.
- The setup and recovery instructions cover known limitations. Musicians have repeated the rehearsal checks on phones and desktops after fixes.

### Songs 1.0 {#release}

Release when the pilot checks pass and a church can prepare, share and rehearse a set each week. A substitute without access can use a permitted printout.

**Outside the scope of 1.0**

- Independent personal libraries, voice recording and AI transcription.
- Guest links, document conversion and licensed catalogs.
- Offline sets, native apps, simultaneous editing and synchronized sessions.

## After the first release {#next}

Use pilot evidence to choose the order. The following milestones are proposals.

### M5. Prepare music faster {#m5}

If leaders spend most of their time retyping charts, try [batch imports](./features.md#s032), chords above lyrics, PDF attachments and tags. If players struggle to get the right material, try [reference recordings](./features.md#s067), [set packets](./features.md#s099) or [revocable guest access](./features.md#s108). Test that a guest can open only the selected music.

### M6. Perform reliably {#m6}

If connectivity interrupts rehearsal, prioritize [offline preparation](./features.md#s092) and [safe reconnection](./features.md#s093). Test a whole set in airplane mode and reconnect mid-song without replacing the open chart. Other candidates include pedal controls, personal notes, passage loops and a metronome.

### M7. Rehearse together {#m7}

If musicians lose their place, test [live sessions](./features.md#s137), leader handoff and cues. Check that players with different layouts reach the same repeat. Test [simultaneous set edits](./features.md#s139) separately, including two editors moving the same song while the band plays. Try [readiness checks](./features.md#s141) if leaders need help deciding what to rehearse.

### Services integration

When [Services](../../roadmap.md#phase-4-service-plans-and-sets) adds dated plans, it can [reference a title, chart revision and performance key](./features.md#s082). Songs checks access. Planners choose when to adopt revisions. Disabling Songs leaves titles and order intact. This work can proceed independently of M5–M7.

## Explore

Keep [personal songwriting](./features.md#s001), [music discovery](./features.md#s128), [notation](./features.md#s061), [stage equipment](./features.md#s096) and [catalog integrations](./features.md#s122) open for research. Before offering personal libraries, decide how musicians retain or export work after leaving a church.

### AI-assisted workflows

Compare the time needed to correct [transcribed recordings](./features.md#s132) or [synchronized charts](./features.md#s056) with manual entry. Check accuracy, cost, source permissions and file retention. Ask before sending private files to a provider. Preserve originals and let musicians review, correct or reject suggestions before publishing or sharing.
