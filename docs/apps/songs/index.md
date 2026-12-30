# Songs

Group songs into a collection for rehearsal. Each musician can choose how to read the charts. Songs saves the church’s charts and collections on the server. It works independently of [Services](../../roadmap.md#phase-4-service-plans-and-sets).

::: info Pilot status
The library, chart editor, printing and rehearsal tools are ready for a [four-rehearsal pilot](./development.md#pilot). Songs 1.0 still needs feedback from musicians using their own music and equipment.
:::

## Open the right church

During the pilot, Songs starts off for new churches. Once a deployment [offers Songs](../../self-hosting.md), an administrator can enable it under **Organization → Churches** and change the **Song library** permission for a church role. Select the church in the dashboard and open **Songs**.

| Permission | What you can do |
| --- | --- |
| Read | Find and rehearse published music, save searches, review song usage history, open files and public collections, make private notes, download a collection for offline use, print or export a chart and share member links. |
| Read and write | Also publish charts, manage arrangements, attach files and links, prepare collections, record and correct actual use and download licensing reports. |

Anyone opening a link needs their own access to the named church. Check the church before saving or sharing. Only use music you have permission to reproduce.

## Publish a song

1. Choose **Song library → New song** and enter a title.
2. Paste lyrics or ChordPro, or open a file with **Import lyrics**. Check the title, writer, credits, source, arrangement, original key, tempo and meter. Setting the original key labels the source and leaves the chords as entered.
3. In the full-page editor, click above a syllable to place a chord. Choose **ChordPro** to edit the notation directly, then switch back to see the sections and chord positions. Use **More → Repeat chorus** to link to the last chorus. Edits to lyrics and chords apply to the original and every linked repeat. Type chords in brackets as shown below.

   ```text
   {title: Morning light}
   {key: G}
   {start_of_verse: Verse 1}
   [G]Morning [D/F#]light
   {end_of_verse}
   {start_of_chorus: Final chorus}
   [Em7]Sing with [C]me
   {end_of_chorus}
   ```

4. In **Song structure**, choose the pencil beside a section to rename it or pick a marker color. Choose **Apply**. A repeat can have its own name and color. Choose **Reset** then **Apply** to use the chorus color again.

   ![Editing a section name and marker color](./section-editor.png)

5. Review the credits and chart, then choose **Save song** to publish to the church library.

Imported charts must be UTF-8 text up to 100,000 characters. Check any imported capo instruction against the sounding key. Unknown chord symbols stay visible as text. Unsupported directives stay in the source and export, but may have no effect on the preview. **Export ChordPro** downloads the saved arrangement in its original key.

::: warning Before you leave a church
The dashboard starts with an empty library.
:::

## Find and revise a chart

Search by title, writer, artist or a remembered lyric. A search for `lumiere` finds `[D]Lu[A]mière`. When several arrangements match, select the song to see them underneath it. You can expand several songs at once to compare keys and tempos. Choose an arrangement to open its chart. On a phone, **Back to list** returns to that arrangement.

Choose **Edit song** to open the selected arrangement in the same editor as **New song**. Use **Edit details** to go straight to the writer, credits and other song details. The visual editor understands labeled sections, short forms such as `{soc}` and `{eoc}`, and chorus repeats. Older `# Verse 1` headings still work. Charts with tabs, grids or mismatched section markers open in source view to preserve the notation. Preview your changes, then choose **Publish revision**.

Use **Add arrangement** for a different version of the same song, such as a choir part. Give each arrangement a distinct name. The title and credits belong to the song. Changing those details publishes updated revisions of all its arrangements. A chart edit alone publishes just that arrangement. Choose **Published version** to read, export or print a previous revision.

**Archive song** hides all its arrangements from ordinary searches. Editors can open **Archived** and choose **Restore song**. Existing collections keep their chosen charts.

## Save a library search

1. In **Song library → Filter songs**, enter comma-separated tags, key, tempo, meter, language or artist. One arrangement must match all tags and musical filters.
2. **Last use of the song** looks across arrangements. Set an inclusive date range or choose **Never used**, then **Apply filters**.
3. Enter a **Search name** and choose **Save search**. Reuse a name to replace a search. Under **My saved searches**, select one to run it again or × to remove it.

Songs keeps your 30 latest searches private to this church. Shared links omit search text and advanced filters.

## Record actual use

Preparing a collection, printing a chart, practicing or following a leader leaves usage history unchanged. An editor enters each actual use once, even if several categories apply.

1. In **Song library**, open the arrangement you used. If needed, choose the earlier **Published version** under **Version history**. Check the source, credits and optional **CCLI song number**. Editors can set these in **Edit details** under **Credits**.
2. In **Song details**, open **Usage history → Record use**. Confirm the date and sounding key. Enter print copies, projections, recordings and translations separately. Leave counts at zero for a performance with none of those uses.
3. Check the source, credits and CCLI number for this occurrence and choose **Save use**. Later library revisions leave past entries intact.

Readers can review the song’s history by date or limit it to the open arrangement. Editors can choose **Correct use** to change an entry. For a duplicate or the wrong arrangement, choose **Delete use → Confirm deletion** and record the correct version if needed.

## Prepare a licensing report

Editors can open **Licensing report** below the song list. The report covers the whole church, including archived songs, regardless of library filters. Set **From** and **Through** to include both boundary dates. **Uses** counts occurrences. Each other total sums its own category across all pages.

Choose **Download CSV** for one row per occurrence. Import the CCLI column as text to preserve leading zeros. Correct missing details or duplicates before submitting the report yourself.

## Share files and recordings

An editor can add up to 30 files and links to each published version of an arrangement.

1. Open the arrangement in **Song library**. For an earlier chart, choose **Version history → Published version** first.
2. In **Song details → Files**, choose **Add file or link**. Check the arrangement and version in the dialog.
3. Give the part a name musicians will recognize, such as **Alto guide** or **Piano score**. Choose a PDF, MP3, M4A or WAV file up to 25 MiB, or choose **Reference link** and enter an HTTPS address without login details.
4. Select the **Sounding key** of the file or **All keys** for material such as lyrics. Choose **Add file or link** to share it with everyone who can read that version.

Open **Files** in the library or above a collection chart. Scores and recordings keep their original key. **Different key** lists parts that don’t match the band’s key, regardless of capo.

Files belong to the published version. Add them again when publishing a new revision. Removing a file from the library removes it from every collection using that version. Restore archived songs before editing their files.

## Practice a passage

Use the controls above the chart in the library, a collection or **Stage mode**. They also work [offline](#download-a-collection-for-offline-use).

1. Select a **Recording** and choose **Play recording**. Matching keys appear first. Playback keeps the original pitch and speed.
2. Open **Passage loop**. Seek to the start and choose **A**, then move forward at least a quarter second and choose **B**. Select **Save loop**.
3. Seeking outside the loop pauses repetition. Choose **Save loop** to resume or **Clear loop** to forget the points. This browser remembers one loop per recording for your account and church.

**Metronome** plays independently of the recording and displays the beat. It starts at the chart tempo. Set a temporary tempo of 30–300 bpm. Changing songs or switching stage mode stops both players and resets the tempo.

## Mark your part

Anyone with read access can add private marks in the library, a collection or **Stage mode**.

1. Choose **Add private note** above the lyrics. Pick **Whole chart** for a reminder like “Count in four” or choose a numbered section for a cue like “Drop out after the second chorus”. Repeated choruses have separate numbers.
2. Enter your **Performance note**, choose a color and select **Save mark**. Select the note to edit it, move it to another section or **Delete mark**. **Hide notes** clears the chart until you show them again.
3. For an attached PDF, use the pen button beside its name in **Files**, or select the PDF name in **Stage mode**. Turn to the page you want and zoom in if needed. Choose **Text** and tap the page, or choose **Pen** or **Highlight** and drag. With the page focused, use the arrow keys to position text or draw a line. Hold Shift for larger steps.
4. Choose **Save mark** after each stroke or text entry. Use **Edit mark** below the page to change a color, reposition text, redraw a stroke or delete it. Open the original file from **Files** for a clean copy.

Your account can save up to 200 marks per published version in each church. Each note can contain 500 characters. Your cues follow the same section through key, capo, text size and column changes. All appearances of that version use your marks. A new publication starts clean. Choose **Published version** to revisit your older notes. Removing a PDF also removes its marks.

Other musicians see their own notes when they open a shared link. Printing and ChordPro export omit private marks. The original PDF stays unchanged.

## Prepare and share a collection

1. In **Collections**, choose **New collection** or **Duplicate collection**. Both start **Private**, so only you can see them. A duplicate keeps the song order, section orders, keys and revisions.
2. Choose **Add from library**. You can also open a song in the library and choose **Add to collection** under **In collections**. Use each entry’s options to move, repeat or remove it. **Change version** previews the arrangement and revision for that appearance. Check the key and choose **Apply to this collection**.
3. Select the song, change **Key** and review the chart. Choose **Save to this collection** to change the band’s key for that appearance. An unsaved preview affects only your screen. **Publish new key** in the library creates a new revision. Existing collections keep the revision they rehearsed.
4. To share with the band, choose **Public** when creating the collection or open **Edit collection** and choose **Public → Save changes**. Everyone with Songs access in this church can see it. Editors can change the name and songs. Only the owner can change visibility.
5. Choose **Share link** beside the **Collections** heading. The link opens the public collection without granting access or sharing your display settings. Switch back to **Private** to stop other members opening it, even with the link.

If the owner leaves the church or deletes their account, a church administrator can select the public collection and choose **Take ownership**. The collection stays public with the same link, song order, keys and revisions. The new owner can change visibility under **Edit collection**.

Private collections stay private. If you rejoin with the same account and regain Songs access, you can open yours again. Deleting your account makes them inaccessible to everyone, including administrators.

### Change the section order for one appearance

1. Open the options beside the song in **Collections** and choose **Edit section order**.
2. Move sections up or down. **Repeat section** adds another copy immediately after that section. **Omit section** skips it for this appearance. Choose **Restore** beside an omitted section to put it at the end, then move it into place.
3. Check the preview in the band’s key and choose **Save order**. To undo the override later, choose **Reset to original** and **Save order**. A custom order can contain up to 128 sections. Keep at least one section with music or lyrics.

The numbered sections appear in the same order in rehearsal, **Stage mode** and print. A repeat uses the same private notes as its source section. The note picker groups those numbers together. A linked chorus keeps its music even if you omit the original. Other appearances, the published chart, ChordPro exports and attached files stay unchanged.

**Repeat song** starts the new entry with the same section order. You can edit each entry separately. Publishing a revision leaves both entries on the versions you chose. If you use **Change version**, identical chart text keeps the order. When the text differs, the preview warns you before applying the new chart’s original order.

## Download a collection for offline use

1. Sign in on a personal device over HTTPS and allow site storage. In **Songs → Collections**, choose a collection and set your display preferences. On phones, return to the collection list.
2. Choose **Download for offline use**. Wait for **Available offline** and check for missing charts or files. External links still need a connection.
3. Bookmark **Collections**. In airplane mode, reload the bookmark in the same browser and language. Open a song and check its files in **Stage mode**.
4. On reconnect, the chart stays open. Choose **Open online** when ready. **Refresh download** replaces the local copy with the latest order, charts, settings and files.

**Sync private marks before signing out or removing a download.** Both actions discard pending edits. If a mark changed on another device, copy any local text you need, choose **Discard local edits to this mark**, then refresh after the other marks sync.

Anyone sharing your browser profile could see downloads while you’re signed in. Offline access expires with your session. Songs detects revoked access when you reconnect. Signing out clears downloads, and your browser can remove them if space runs low.

## Read or print your part

On a narrow screen, open **My display settings**. Capo is personal to the arrangement or collection entry. **Show chords** and **Large text** apply to your account in this church. For a song in G moved to A, the pianist sees A, E/G♯ and F♯m7. Capo 2 gives the guitarist G, D/F♯ and Em7 shapes while the band still plays in A.

**Stage mode** opens a high-contrast chart. Use the section buttons or Up and Down to jump between sections, Left and Right for songs, and Page Up and Page Down to scroll. Escape returns to the selected song. Each musician navigates independently until they join a session. Where supported, you can ask the browser to keep the screen awake.

Choose **Print chart**, check the key, capo and display choices, select A4 or Letter and open the browser’s print preview. Check page breaks before printing. For a long part, use standard text or hide chords. Bring a permitted printout if connectivity is uncertain.

## Set up a keyboard or foot pedal

1. Pair the pedal with your device in keyboard mode. Open **Stage mode** and choose **Keyboard and pedals**.
2. Select the field beside an action and press one key or pedal. Assigning a key moves it from its previous action. Use the × beside a field to clear it or **Reset** to restore the defaults.
3. Select **Test mode** and press each pedal. Check the action shown. Testing leaves the chart, recording and metronome alone.
4. Close the dialog and focus the chart. The arrow and page keys start with the defaults above. Press **P** to play or pause the selected recording and **M** to toggle the metronome. Changing songs stops both.

Mappings stay in this browser for your account and also work on downloaded charts. Use single keys without modifiers. Tab and Escape keep their usual functions. While a field has focus, its keys still edit the field. Space and Enter activate a focused button. Tap the chart to return control to the pedal.

## Follow a leader

Open the same **Public** collection online in **Stage mode**. A collection link works for members who already have Songs access in that church.

1. An editor selects a song and chooses **Start session**. One editor at a time can lead this collection.
2. Other musicians choose **Join session**. When the leader selects a song or section, everyone following moves to that exact appearance, even the second chorus of a repeated song. Each person keeps their key preview, capo, text size, chords and private notes. Scrolling and practice controls are local.
3. Choose **Pause following** or navigate to another song or section to look ahead. Choose **Resume following** to catch up, or **Leave session** to continue independently.
4. The leader chooses **End session** or closes stage mode. Everyone keeps their open chart.

![A musician follows the repeated final chorus with a personal capo setting and a private note to mute the strings.](./following-a-leader.png)

Devices check for the latest position about once a second. During a connection loss you can still navigate locally. Following resumes on reconnect unless you paused or moved independently. If the leader stays disconnected for 20 seconds, start and join a new session. After a collection edit, close stage mode, choose **Refresh** and start a new session with the updated order. Withdrawing sharing or Songs access stops synchronization.

## Recover work

- **Interrupted edit.** Reopen the same editor in the same tab and choose **Restore edits**. Recovery uses temporary browser storage. Closing the tab, clearing site data, choosing **Cancel** or discarding edits can remove it.
- **Failed save.** Keep the editor open and copy out the text. If the connection dropped after submitting, check the last saved revision in another tab before resubmitting.
- **Newer version.** Save a copy of your text and refresh the editor in the same tab. Choose **Restore edits** and review the newer chart before choosing **Continue with my edits**. For a collection, refresh and reapply your change to the current order.
- **Unavailable link.** Confirm the account and church with the sender. An administrator can check membership, the app setting and the role’s read permission.

See the [roadmap](./roadmap.md), [feature inventory](./features.md) and [technical checks](./development.md) for the pilot scope and remaining release criteria.
