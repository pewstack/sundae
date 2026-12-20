# Songs

Songs is a prototype Sundae app for church worship teams. **A worship leader prepares one set, and each musician reads the right arrangement in the right key.** The first release focuses on the weekly rehearsal, from a private text draft to a shared chart.

## Try the dashboard prototype

Choose a church, then open **Songs** in the dashboard header. For an existing church, an administrator can open **Organization → Churches**, select the church and choose **Enable Songs**. The **Song library** permission controls access. Readers can rehearse and write private drafts. Editors can also change the library and setlists.

1. In **Song library**, search for “beneath the willows” and play the guide track. Try hiding the chords.
2. In **Setlists**, open **Friday rehearsal** and choose **Light of the morning**. Change G to A and save to this set. Choose capo 2 to read G shapes, then print the chart. The guide track, library and **Last week** stay in G.
3. In **Stage mode**, start a rehearsal, choose the final chorus, pass the lead to the vocalist and look ahead. Choose **Catch up** to rejoin the simulated leader.
4. In **My drafts**, write a chart with prototype section headings such as `# Verse` and chords such as `[G]Morning`. As an editor, copy the draft to the library, then edit the draft. The library copy keeps the earlier version.

::: warning Use sample music
The prototype stores changes in this browser for the current account and church. Clearing browser data removes those changes. Links reopen charts in the same context. Recordings are samples and the rehearsal leader is simulated.
:::

## The plan at a glance

| Stage | What changes for musicians |
| --- | --- |
| [Prototype](./roadmap.md#prototype-with-musicians) | Try the sample workflow on a phone and desktop. Predict who sees each change. |
| [Songs 1.0](./roadmap.md#first-release) | Build a shared library, edit and print charts, prepare sets for members and pilot the workflow with churches. |
| [After 1.0](./roadmap.md#next) | Use pilot feedback to prioritize easier imports, guest access, offline performance and live collaboration. |
| [Explore](./roadmap.md#explore) | Investigate independent personal libraries, songwriting, transcription and other ways to work with music. |

## How a song moves through the app

For the first release, follow one song through Friday’s rehearsal.

1. **Drafts.** A worship leader writes lyrics and chords privately in the church workspace. Only the author sees the draft.
2. **Library.** The leader previews the credits and chart, then copies the song into the library. Later draft edits stay private. The church can keep acoustic and full-band arrangements under one song.
3. **Setlists.** The leader picks the acoustic arrangement, changes Friday’s key from G to A and sends members a link. The pianist reads in A, the guitarist prints G shapes with capo 2 and the singer reads large lyrics. [See who the change affects](./roadmap.md#who-sees-a-key-change).

## What Songs owns

The **song** holds the title and credits. Each **arrangement** has its own sections, chords, original key, tempo and meter. Publishing an edit creates a **revision**. Each appearance in a **setlist** keeps its chosen revision and performance key, so editing the arrangement leaves rehearsed sets intact.

Songs manages reusable setlists independently of [Services](../../roadmap.md#phase-4-service-plans-and-sets), which schedules people and publishes plans for specific dates.

## Further reading

Use the [roadmap](./roadmap.md) for release goals and the [development plan](./development.md) for M1 tasks and tests. The [feature inventory](./features.md) tracks proposals by subject. The [product research](./research.md) records the evidence behind them.
