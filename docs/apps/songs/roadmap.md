# Songs roadmap

**Design the library and song screens first.** On a phone and desktop, a musician should be able to find a song by a remembered lyric, open its chart and change the key for one rehearsal.

Sundae’s roadmap puts the library prototype in [Phase 1](../../roadmap.md#phase-1-shared-design-system) and the standalone app in [Phase 3](../../roadmap.md#phase-3-song-library-and-chord-charts). <a id="feature-inventory"></a>See the [feature list](./features.md) for all proposals by stage.

## Prototype with musicians

Use sample music and two prepared setlists that include the same song. Simulate saving, sharing and [live sessions](./features.md#live-sessions) in the prototype.

1. **Write privately.** Record an untitled idea, add lyrics and place a chord above a syllable. Reopen the draft on another device.
2. **Contribute a copy.** Preview the chart, credits and one take. Give the band a copy and check that later edits and alternate takes stay private.
3. **Prepare for Friday.** Find the song by a lyric, change the key for this set, play the recording beside the chart, share a link with a substitute and print the guitarist’s part.
4. **Lead a rehearsal.** Start a session from Friday’s set. Have a guitarist join by QR code and a singer by link. Check who’s following, cue “Bridge next” and pass the lead to the singer.

### Who sees a key change?

Ask each musician to predict what will change **before saving**.

| Choice | Expected result |
| --- | --- |
| This set | Friday moves from G to A. The pianist sees A, E/G♯ and F♯m7. Flag any recording still in G. The saved arrangement and last week’s set stay in G. |
| Only me | The guitarist sees G, D/F♯ and Em7 with **Capo 2 · Sounds in A** on screen and paper. Other players keep their own settings. |
| Publish to library | An editor publishes a new revision of the arrangement. Existing sets keep their chosen revision until a planner adopts the update. |

### Can everyone find the final chorus?

Ask the leader to skip to the final chorus. The guitarist on a phone should see G shapes with capo 2, the pianist should see chords in A and the singer should see large lyrics. Check that all three land on the same repeat. Have the guitarist look ahead while the leader goes back to the bridge, then tap **Catch up** to rejoin.

::: tip Ready to build
Musicians can complete the [prototype tasks](./features.md#prototype) unaided and explain which changes are private, which last only for the session, which affect Friday and which update the library.
:::

**Separate experiment.** Try [transcription](#ai-assisted-workflows) early using English and French voice memos, singing with guitar or piano, instrumental passages and a full band. Compare correction time with manual entry. Track missed words, misplaced chords, processing time and cost per minute.

## First release

The first release builds on the prototype. Musicians can work alone or run a group rehearsal with their own music, without Services. Offline sets, co-writing and automatic transcription come [later](#next).

| Work to build | What a musician can do |
| --- | --- |
| [Libraries and search](./features.md#manage-personal-and-shared-libraries) | Switch libraries, organize songs with tags and find a lyric even when chords interrupt it. |
| [Chart import](./features.md#import-and-review-charts) | Paste text or an authorized link, scan a printed sheet or upload a file. Check uncertain chords, credits and possible duplicates before saving. |
| [Writing and revisions](./features.md#edit-and-publish-arrangements) | Arrange sections, edit visually or in ChordPro, recover a draft and publish a version without disturbing existing sets. |
| [Rehearsal and stage](./features.md#practice-and-perform-a-set) | Build a setlist, check keys and files, loop a difficult passage and move between sections on stage. |
| [Collaborative setlists](./features.md#collaborative-setlists) | Reorder songs with another editor and see changes to keys and arrangements as they happen. |
| [Live sessions](./features.md#live-sessions) | Lead the band through songs, repeats and cues across devices. Each player can follow or navigate independently. |
| [Sharing](./features.md#share-the-right-music) | Give a substitute access to selected music, keep notes and unused takes private, then revoke access. |
| [Reading and printing](./features.md#read-and-print-each-part) | Adjust text and chord display, print one part or prepare a PDF of the set. |

### Decisions before release

- **Personal access.** [Sundae currently enables apps per church](../../architecture.md#tenancy). How will a musician open a personal library without membership and keep or export their work after leaving a group?
- **Import permissions.** Which sources allow chart extraction? Which files need external processing, and how long will the provider retain them?

### Release checks

- **Privacy.** Switch between two groups. Check that searches, recent songs, files and exports stay separate. Revoke a guest link and verify that it stops working.
- **Collaboration.** Have two editors move the same song at once and resolve the conflict. During a live session, change the next song and verify that everyone sees the update without losing their place. Check that a substitute can follow only the shared music and cannot edit the set.
- **Chart accuracy.** Import, edit and export a ChordPro chart without losing words or chords. Check alignment in English and French at 320 px, at 200% zoom and on A4 and Letter paper. Follow the [design guidelines](../../contributing/design-guidelines.md).
- **Optional AI.** Explain external processing and ask before sending private files. Keep originals and let musicians correct or reject suggestions. Verify that nothing is merged, published or shared automatically.

::: tip Ready for a pilot
A writer can bring in a chart and a substitute can rehearse the right version from a link or printout. Repeat the test with AI disabled, including ChordPro import, transposition and capo calculations.
:::

## Next

Use the pilot to choose [follow-up work](./features.md#next) based on where musicians lose time.

- **Players forget what needs another run.** Try [interactive rehearsals](./features.md#interactive-rehearsals). Vote to revisit the bridge, loop it together, mark the bass entrance and leave feedback on the recording. Preview a lower key, then revert or keep it for Friday.
- **Plans change after rehearsal.** Extend [collaborative setlists](./features.md#collaborative-setlists) with [team review](./features.md#review-a-set-together). Vote on proposed songs, [discuss transitions](./features.md#s113) and check each player’s readiness. Lock the rehearsed set and notify affected players when a planner approves a change.
- **Writers pass drafts back and forth.** Try [co-writing and version comparison](./features.md#write-together-and-compare-versions).
- **Teams struggle to organize music.** Try [batch imports and duplicate review](./features.md#migrate-and-maintain-a-library) or [search by meaning](./features.md#find-music-for-an-occasion).
- **Players lose their place or connection.** Try [offline sets, safe reconnection and pedal controls](./features.md#perform-offline-and-control-the-chart).

### AI-assisted workflows

The first release saves voice memos and helps import written charts. [Audio analysis](./features.md#transcribe-and-sync-recordings) comes later. Offer these optional actions in the editor and player without a chatbot.

- **Transcribe a recording.** Turn singing and accompaniment into an editable chart. Tap a phrase to replay it, fix a word or move a chord to the right syllable. Keep the original take.
- **Sync an existing chart.** Match a rehearsal take to an approved arrangement. Check repeats, cuts and key changes before using the timing for playback and loops. Leave the published chart intact.

### Services integration

When [Services](../../roadmap.md#phase-4-service-plans-and-sets) is available, a planner can [add a song to a dated plan](./features.md#prepare-sets-and-connect-services) with its revision and key. Verify that Songs still checks access, that planners choose when to adopt changes and that disabling Songs leaves titles and order intact.

## Explore

[Experiments](./features.md#explore) include search by humming, live scrolling that listens to the player, set suggestions and licensed catalogs. For a solo voice or hum, label possible harmonies as suggestions. Check demand, accuracy, cost and provider terms before adding any experiment to a release.
