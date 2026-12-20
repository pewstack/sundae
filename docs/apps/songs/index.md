# Songs

Prepare a rehearsal set once and let each musician choose how to read it. Songs saves the church’s charts and setlists on the server. It works independently of [Services](../../roadmap.md#phase-4-service-plans-and-sets).

::: info Pilot status
The library, chart editor, printing and rehearsal tools are ready for a [four-rehearsal pilot](./development.md#pilot). Songs 1.0 still needs feedback from musicians using their own music and equipment.
:::

## Open the right church

Select the church in the dashboard and open **Songs**. An administrator can enable the app under **Organization → Churches** and change the **Song library** permission for a church role. A deployment must [offer Songs](../../self-hosting.md) first.

| Permission | What you can do |
| --- | --- |
| Read | Find and rehearse published music, print or export a chart, share member links and keep private drafts. |
| Read and write | Also publish charts, copy your own drafts to the library, manage arrangements and prepare setlists. |

Anyone opening a link needs their own access to the named church. Check the church before saving or sharing. Only use music you have permission to reproduce.

## Write a draft or publish a song

1. Choose **My drafts → New draft** to capture an idea privately. A draft can be untitled. Editors can also start in **Song library → New song** to publish directly.
2. Paste lyrics or ChordPro, or open a file with **Import lyrics**. In the new draft dialog, choose **Import ChordPro**. Check the title, writer, credits, source, arrangement, original key, tempo and meter. Setting the original key labels the source and leaves the chords as entered.
3. In the full-page editor, click above a syllable to place a chord. Choose **ChordPro** to edit the notation directly, then switch back to see the sections and chord positions. Use **More → Repeat chorus** to link to the last chorus. Editing a linked repeat changes the original and its other repeats. In a new draft, type chords in brackets as shown below.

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

4. Choose **Save draft** or **Save song**. To contribute a draft, choose **Copy to library**, review the church, title, credits and chart, then confirm. Later draft edits stay private.

Files must be UTF-8 text up to 100,000 characters. Check any imported capo instruction against the sounding key. Unknown chord symbols stay visible as text. Unsupported directives stay in the source and export, but may have no effect on the preview. **Export ChordPro** downloads the saved arrangement in its original key.

::: warning Before you leave a church
Only you can open your drafts in Songs, and only while you have access to that church. Export anything you need to keep before leaving. The dashboard starts with an empty library. It does not import the old browser prototype’s records or Storybook examples.
:::

## Find and revise a chart

Search by title, writer, artist or a remembered lyric. A search for `lumiere` finds `[D]Lu[A]mière`. When several arrangements match, select the song to see them underneath it. You can expand several songs at once to compare keys and tempos. Choose an arrangement to open its chart. On a phone, **Back to list** returns to that arrangement.

Choose **Edit song** to open the selected arrangement in the same editor as **New song**. Use **Edit details** to go straight to the writer, credits and other song details. The visual editor understands labeled sections, short forms such as `{soc}` and `{eoc}`, and chorus repeats. Older `# Verse 1` headings still work. Charts with tabs, grids or mismatched section markers open in source view to preserve the notation. Preview your changes, then choose **Publish revision** for a library song or **Save draft** for a private draft.

Use **Add arrangement** for a different version of the same song, such as a choir part. Give each arrangement a distinct name. The title and credits belong to the song. Changing those details publishes updated revisions of all its arrangements. A chart edit alone publishes just that arrangement. Choose **Published version** to read, export or print a previous revision.

**Archive song** hides all its arrangements from ordinary searches. Editors can open **Archived** and choose **Restore song**. Existing sets keep their chosen charts.

## Prepare and share a set

1. In **Setlists**, choose **New setlist** or **Duplicate setlist**. A duplicate starts with the same order, keys and revisions.
2. Choose **Add from library**. Use each entry’s options to move, repeat or remove it. **Change version** previews the arrangement and revision for that appearance. Check the key and choose **Apply to this set**.
3. Select the song, change **Key** and review the chart. Choose **Save to this set** to change the band’s key for that appearance. An unsaved preview affects only your screen. **Publish new key** in the library creates a new revision. Existing sets keep the revision they rehearsed.
4. Choose **Share link** beside the setlist heading and send the copied link to members. The link opens that set. A link from a library chart opens the current arrangement. Neither includes your display settings or grants access.

## Read or print your part

On a narrow screen, open **My display settings**. Capo is personal to the arrangement or set entry. **Show chords** and **Large text** apply to your account in this church. For a song in G moved to A, the pianist sees A, E/G♯ and F♯m7. Capo 2 gives the guitarist G, D/F♯ and Em7 shapes while the band still plays in A.

**Stage mode** opens a high-contrast chart. Use the section buttons or Up and Down to jump between sections, Left and Right for songs, and Page Up and Page Down to scroll. Escape returns to the selected song. Navigation is independent on each device. Where supported, you can ask the browser to keep the screen awake.

Choose **Print chart**, check the key, capo and display choices, select A4 or Letter and open the browser’s print preview. Check page breaks before printing. For a long part, use standard text or hide chords. Bring a permitted printout if connectivity is uncertain.

## Recover work

- **Interrupted edit.** Reopen the same editor in the same tab and choose **Restore edits**. Recovery uses temporary browser storage. Closing the tab, clearing site data, choosing **Cancel** or discarding edits can remove it. A saved draft is available on other devices.
- **Failed save.** Keep the editor open and copy out the text. If the connection dropped after submitting, check the last saved revision in another tab before resubmitting.
- **Newer version.** Save a copy of your text and refresh the editor in the same tab. Choose **Restore edits** and review the newer chart before choosing **Continue with my edits**. For a setlist, refresh and reapply your change to the current order.
- **Unavailable link.** Confirm the account and church with the sender. An administrator can check membership, the app setting and the role’s read permission.

See the [roadmap](./roadmap.md), [feature inventory](./features.md) and [technical checks](./development.md) for the pilot scope and remaining release criteria.
