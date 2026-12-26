# Songs product research

The [roadmap](./roadmap.md) sets out the proposed order of work. This page collects questions for musicians and examples from other products. Each feature ID links to the [feature inventory](./features.md).

## Pilot observations

For the [M4 pilot](./roadmap.md#m4), follow one or two churches through four consecutive rehearsals. Start by asking a leader to show how they prepared last week’s collection and which chart formats they used. Observe the same tasks in Songs before offering help.

| Task | What to observe |
| --- | --- |
| Find a song from a remembered lyric. | Time to the correct arrangement, missed matches and search terms they had to change. |
| Bring in one of their own charts and prepare a five-song collection. | Source format, corrections, preparation time and any steps completed outside Songs. |
| Move one song from G to A and prepare a capo 2 part. | What each player expects to change, what they hear and whether the printout agrees. |
| Open the collection on another device and jump to the final chorus. | Wrong versions, missed repeats, readability problems and connection failures. |
| Use the collection again after a library edit. | Whether the rehearsed version survives and whether the leader can deliberately adopt a change. |

After each rehearsal, ask what the band would use again and what still required a workaround. Record the device, frequency and effect of each problem alongside its feature ID. Use those observations to choose between [preparation, performance and collaboration](./roadmap.md#next).

## What to test in Songs

We reviewed public documentation, release notes and listings for 29 products on 18 December 2026. Features may depend on plans, devices or integrations. We did not test paid accounts.

- **Can a band share one arrangement while each player reads it differently?** [New chord apps](#new-chord-apps-and-design-trends) offer examples of shared navigation, personal keys and independent text sizes.
- **Does changing a key affect the right collection?** [Planning Center](#planning-center) separates reusable arrangements from choices for a single plan.
- **Does the chart survive rehearsal?** Compare [other products](#other-products) and [chart formats](#chart-formats), then try the [specific problems musicians report](#what-musicians-report).

## New chord apps and design trends

**Stage navigation test.** Ask a guitarist using a phone and a singer using a tablet to skip to the final chorus. Can both find it in one tap, tell what comes next and keep their own chart settings? Try this with a printed chart too. The section labels should match across all three views.

### New releases and early products

| Reference | What the app does | Idea to test in Songs |
| --- | --- | --- |
| [Chordstand](https://apps.apple.com/us/app/chordstand-chords-setlists/id6837786529) · November launch | A strip of tappable sections lets players jump around the chart. | Label repeated choruses separately and show the next cue. Jump to the final chorus without scrolling. [S049](./features.md#s049), [S088](./features.md#s088) |
| [Akordo](https://akordo.app/) · [iOS beta](https://akordo.app/ios) | Players follow the leader’s section while keeping their own key and text size. [Imports](https://akordo.app/docs/import-songs) have a preview and an undo option. | Follow section names across different layouts. Let a band try importing its existing library and undo the batch. [S032](./features.md#s032), [S095](./features.md#s095) |
| [Smart Songbook](https://apps.apple.com/us/app/smart-songbook-guitar-chords/id6760962604?platform=ipad) · [April Android launch](https://www.appbrain.com/app/smart-songbook/cz.vanama.smartsongbook) | Shows sounding chords beside capo shapes and can listen to follow the player. | Put **Play G · Capo 2 · Sounds in A** on screen and paper. Allow a manual jump if listening loses the beat. [S058](./features.md#s058), [S059](./features.md#s059), [S136](./features.md#s136) |
| [Chordmo](https://apps.apple.com/us/app/chordmo/id6808649007) · October release | Suggests chords between songs and shows the chosen transition at the page turn. | Show the next key, starting instrument and count-in above the last line of the current chart. [S085](./features.md#s085), [S088](./features.md#s088) |
| [ChordWeave](https://apps.apple.com/us/app/chordweave-chord-progressions/id6760487549) · August launch | Opens with a playable progression that can become a song. | Let a writer hear and change four chords before entering a title or lyrics. [S037](./features.md#s037), [S038](./features.md#s038), [S045](./features.md#s045) |
| [SongBook — Chords & Setlists](https://apps.apple.com/us/app/songbook-chords-setlists/id6768341908) · June launch | Saves layered loops to the song and keeps the original takes. | Attach a rough take to the chorus and share only the chosen recording with the band. [S037](./features.md#s037), [S047](./features.md#s047) |
| [Gigboy](https://github.com/blindpassasjer/gigboy) · [December releases](https://github.com/blindpassasjer/gigboy/releases) · [demo](https://blindpassasjer.github.io/gigboy/) | Record from the song page and tap a comment to hear that moment. | Turn a comment like “Bass enters early at 1:12” into a short practice loop with a lead-in. [S068](./features.md#s068), [S113](./features.md#s113) |
| [BandBinder](https://bandbinder.com/blog/the-chart-you-barely-notice/) · August design notes | Fits the chart into stationary columns and leaves scrolling optional. | Offer a compact stage view with first lines, stops, key changes and the ending. Tap a section to expand it. [S060](./features.md#s060), [S087](./features.md#s087), [S091](./features.md#s091) |

### Recent interest and design recognition

AppBrain’s separate 30-day Android estimates give a sense of recent demand. They cannot establish growth rates or active use. Comparable figures are scarce for the new releases above.

| Reference | What the app does | Idea to test in Songs |
| --- | --- | --- |
| [Cifra Club](https://www.cifraclub.com.br/blog/nova-tela-de-cifras/) · [110,000 installs](https://www.appbrain.com/app/cifra-club-guitar-chords/com.studiosol.cifraclub) | Musicians can save a [personal version](https://www.cifraclub.com.br/blog/criar-minha-versao/) privately, by link or publicly. | Offer **Keep for me** and **Suggest to band** on a chord change. Preview exactly what the band would receive. [S009](./features.md#s009), [S111](./features.md#s111) |
| [Chord ai](https://play.google.com/store/apps/details?id=com.chordai) · [41,000 installs](https://www.appbrain.com/app/chord-ai-learn-any-song/com.chordai) | Detects chords from audio and lets players replay them on a timeline. | Open detected chords as a draft. Loop a bar, fix the chord and approve the chart before sharing. [S068](./features.md#s068), [S078](./features.md#s078) |
| [Guitar Wiz](https://guitarwiz.app/news/guitar-wiz-ios27-day-one/) · [Apple Design Award for inclusivity](https://www.apple.com/newsroom/2026/06/apple-reveals-winners-of-the-2026-apple-design-awards/) | Recognizes a chord from a sheet or screenshot and offers spoken fingering instructions. | Tap E/G♯ to hear it, read its full name and get string-by-string instructions without losing your place. [S062](./features.md#s062), [S117](./features.md#s117) |

## Planning Center

A band that brings its own ChordPro charts can prepare a set, share it and rehearse it in [Sundae Songs](./index.md) without a service plan. Planning Center splits that work between **Services**, which manages the library and scheduled plans, and **[Music Stand](https://help.planningcenter.com/en/138502-access-music-stand.html)**, an add-on that uses the same music and plans.

We compared the [Songs pilot](./roadmap.md#m4) with Planning Center’s public documentation on 26 December 2026. We did not test a paid account. The Sundae columns cover features available in the web app. The linked [inventory](./features.md) also includes proposals.

### Managing songs in Services

| Task | Sundae Songs | Planning Center Services |
| --- | --- | --- |
| Find a song | Search title, writer, artist or [lyrics](./features.md#s020) across chords and accents. [Save a search](./index.md#save-a-library-search) combining tags, key, tempo, meter, language, artist, favorites and last actual use. **Recent** sorts by publication. | [Search and filter](https://help.planningcenter.com/en/139437-filter-the-songs-page.html) by title, CCLI number or lyrics across chords. Combine and pin filters for key, tempo, meter, tags and last scheduled date. |
| Maintain the library | Keep tags in the chart, add [named arrangements](./features.md#s048) and archive or restore individual songs. Bulk edits and library CSV export remain proposals. | Customize [library columns](https://help.planningcenter.com/en/139427-songs-page-overview.html), export filtered results as CSV and tag, archive or restore songs and arrangements in bulk. |
| Bring in music | Paste or [import text or ChordPro](./features.md#s028), review detected details and export the saved chart as ChordPro in its original key. | Enter music or [import files](https://help.planningcenter.com/en/139434-add-files-to-a-song.html) from MultiTracks, PraiseCharts or SongSelect. [SongSelect imports](https://help.planningcenter.com/en/139448-set-up-the-songselect--by-ccli-integration.html) require a paid SongSelect account. |
| Edit a chart | Place chords above syllables visually or edit ChordPro. Name, color and reorder [sections](./features.md#s040). Edit a chorus once to update its linked repeats. | The [Lyrics & Chords editor](https://help.planningcenter.com/en/139440-use-the-lyrics---chords-editor.html) accepts ChordPro and chords above lyrics. Preview key changes, columns and page breaks. |
| Prepare parts | Set an original key, tempo and meter per arrangement. [Transpose](./roadmap.md#who-sees-a-key-change) for the band and [print one part](./features.md#s097) at a time on A4 or Letter. | Save [multiple keys and capo options](https://help.planningcenter.com/en/139429-add-or-edit-a-key.html) per arrangement. [Generate PDFs](https://help.planningcenter.com/en/139438-transpose-chord-charts.html) for chords, lyrics, numbers or Roman numerals and combine selected files in a [plan songbook](https://help.planningcenter.com/en/142841-get-ready-for-rehearsal.html). |
| Share the right files | Attach [PDFs, recordings and HTTPS links](./index.md#share-files-and-recordings) to an arrangement revision. The library and collection group them by sounding key. A [collection link](./index.md#prepare-and-share-a-collection) requires existing access. | Attach [files](https://help.planningcenter.com/en/139427-songs-page-overview.html) to the song, arrangement or key. [File tags](https://help.planningcenter.com/en/139416-set-up-limited-file-visibility.html) prioritize or limit parts by scheduled position and permission. |
| Reuse a set | Duplicate a private or church-wide collection. Each appearance, including a repeat, keeps its [published revision](./features.md#s050) and [performance key](./features.md#s080) through later library edits. | Choose an [arrangement and key](https://help.planningcenter.com/en/139430-add-or-edit-an-arrangement.html) in a [service order](https://help.planningcenter.com/en/139467-set-up-the-service-order.html) with timing and leaders. The documentation reviewed does not describe pinning a specific chart revision. |
| Change the ending once | [Reorder, repeat or omit sections](./index.md#change-the-section-order-for-one-appearance) in one collection entry. Preview or reset the order while keeping the published chart and PDFs intact. | Change the [sequence](https://help.planningcenter.com/en/139432-edit-song-sequences.html) for one plan or update the arrangement. The sequence appears above generated charts. Uploaded PDFs stay fixed. |
| Track use | [Record actual use](./index.md#record-actual-use) by arrangement and key. Correct dates, counts, credits, source and CCLI numbers. Review [date totals and CSV](./index.md#prepare-a-licensing-report) for manual reporting. | Review [song and file usage](https://help.planningcenter.com/en/139390-create-song-reports.html) by date and service type. [CCLI reporting](https://help.planningcenter.com/en/139389-ccli-reporting.html) can be manual or automatic when enabled. |

### Rehearsing and performing with Music Stand

Musicians can open [plans or library PDFs](https://help.planningcenter.com/en/140421-introduction-to-music-stand.html) in Music Stand with the appropriate Services permissions. The comparison below covers the mobile app. [Web Music Stand](https://help.planningcenter.com/en/142843-use-web-music-stand.html) supports PDF annotations and page reordering. Bluetooth pedals and linked page turns require the mobile app.

| Task | Sundae Songs | Planning Center Music Stand |
| --- | --- | --- |
| Read a personal part | Save a [capo](./features.md#s059) per arrangement or collection entry, hide chords or enlarge lyrics. The screen and printout show chord shapes and sounding key. | Save a [preferred PDF](https://help.planningcenter.com/en/138522-choose-a-different-pdf.html) per arrangement and player. Temporarily [transpose](https://help.planningcenter.com/en/138512-transpose-charts-in-music-stand.html) a chart created in Services or show numbers or Roman numerals without changing the plan key. Uploaded PDFs stay in their original key. |
| Follow the set | In [stage mode](./index.md#read-or-print-your-part), tap a section or use arrow keys to move between sections and songs. See the next title and key. Keep the screen awake where supported. | Tap or swipe through pages. With permission, [reorder songs or edit a sequence](https://help.planningcenter.com/en/138508-edit-the-order-of-service.html) in Music Stand 6 and see changes in Services. |
| Mark a part | [Add private notes](./index.md#mark-your-part) to a chart or section. Draw, highlight and type on individual PDF pages. Marks stay with their published version. | [Draw, highlight, type or merge annotations](https://help.planningcenter.com/en/138517-add-annotations-to-files.html) on a PDF. [Music Stand 6](https://www.planningcenter.com/changelog/services/music-stand-6) adds staff notation, blank pages and personal page order. |
| Practice a passage | [Play and loop an attached recording](./index.md#practice-a-passage) beside the chart, including offline. Use the metronome with a visual beat and adjustable tempo. | [Loop audio](https://help.planningcenter.com/en/138510-use-the-music-stand-media-player.html) beside the chart or use the [metronome](https://help.planningcenter.com/en/138509-use-the-metronome.html). Services also supports [audio transposition](https://help.planningcenter.com/en/139442-transpose-audio-files.html) and [downloadable practice playlists](https://help.planningcenter.com/en/143035-use-the-services-mobile-media-player.html). |
| Lose connectivity | [Download a collection](./index.md#download-a-collection-for-offline-use) with pinned charts, display settings and files. Reopen it in stage mode, sync private edits on reconnect and refresh after playing. | Open plans, charts and audio beforehand to [cache them on the device](https://help.planningcenter.com/en/138515-clear-downloaded-data.html). Offline annotations sync on reconnection. |
| Turn pages together | [Map and test keyboard pedals](./index.md#set-up-a-keyboard-or-foot-pedal). [Follow a leader](./index.md#follow-a-leader) to the same song and section repeat across devices. Scrolling stays local. | Configure a [pedal or keyboard](https://help.planningcenter.com/en/138524-use-a-foot-pedal-or-keyboard-to-turn-pages.html). In a [mobile session](https://help.planningcenter.com/en/138513-link-multiple-devices-to-control-page-turning.html), one musician can turn pages for connected devices. |

**Try this at rehearsal.** Repeat the opener in a different key, give the guitarist a capo part and publish a library correction after rehearsal. Can the band reopen both appearances as rehearsed and adopt the correction for just one? Then ask the leader to drop a verse for Sunday only. Can they do it without publishing another chart?

::: details Related Songs feature IDs

| Area | Feature inventory |
| --- | --- |
| Songs and arrangements | [S010](./features.md#s010), [S011](./features.md#s011), [S013](./features.md#s013), [S015](./features.md#s015), [S048](./features.md#s048) |
| Search, tags and rotation | [S012](./features.md#s012), [S019](./features.md#s019), [S020](./features.md#s020), [S021](./features.md#s021), [S022](./features.md#s022), [S024](./features.md#s024), [S025](./features.md#s025) |
| Sources and catalogs | [S018](./features.md#s018), [S028](./features.md#s028), [S033](./features.md#s033), [S115](./features.md#s115), [S121](./features.md#s121), [S122](./features.md#s122) |
| Files and parts | [S029](./features.md#s029), [S030](./features.md#s030), [S055](./features.md#s055), [S101](./features.md#s101), [S108](./features.md#s108) |
| Chart structure and keys | [S040](./features.md#s040), [S049](./features.md#s049), [S051](./features.md#s051), [S054](./features.md#s054), [S059](./features.md#s059), [S061](./features.md#s061) |
| Collections and printing | [S050](./features.md#s050), [S079](./features.md#s079), [S080](./features.md#s080), [S082](./features.md#s082), [S097](./features.md#s097), [S099](./features.md#s099) |
| Audio and practice | [S067](./features.md#s067), [S068](./features.md#s068), [S069](./features.md#s069), [S071](./features.md#s071) |
| Stage controls and annotation | [S087](./features.md#s087), [S088](./features.md#s088), [S090](./features.md#s090), [S094](./features.md#s094) |
| Offline use and sessions | [S092](./features.md#s092), [S093](./features.md#s093), [S095](./features.md#s095), [S137](./features.md#s137) |
| Usage reports | [S119](./features.md#s119), [S120](./features.md#s120), [S123](./features.md#s123) |

:::

## Other products

| Reference | Relevant capability | Related IDs |
| --- | --- | --- |
| [SongbookPro Groups](https://songbook-pro.com/groups/) and [libraries](https://songbook-pro.com/docs/groups/using-the-app/changing-library/) | Separate personal and shared catalogs with offline sync. | [S001](./features.md#s001), [S002](./features.md#s002), [S008](./features.md#s008), [S092](./features.md#s092) |
| [Chordle](https://chordle.com/) and [groups](https://chordle.com/help/run-a-group) | Per-set keys, capo and concert views, diagrams, chord grids and shared-edit warnings. | [S003](./features.md#s003), [S022](./features.md#s022), [S053](./features.md#s053), [S062](./features.md#s062), [S080](./features.md#s080), [S091](./features.md#s091), [S107](./features.md#s107) |
| [BandHelper](https://www.bandhelper.com/main/features.html) and [sets](https://www.bandhelper.com/tutorials/building_set_lists.html) | Personal chart variants, timed sets, breaks, medleys, extras and lead sheets. | [S004](./features.md#s004), [S006](./features.md#s006), [S079](./features.md#s079), [S084](./features.md#s084), [S085](./features.md#s085) |
| [Songcraft](https://songcraft.io/) and [plans](https://songcraft.io/pricing) | Voice memos, lyrics, rhymes, syllables, co-writing, comments, history and exports. | [S031](./features.md#s031), [S042](./features.md#s042), [S043](./features.md#s043), [S044](./features.md#s044), [S046](./features.md#s046), [S047](./features.md#s047), [S113](./features.md#s113) |
| [WorshipTools editor](https://www.worshiptools.com/en-us/docs/69-ch-chordpro) and [notes](https://www.worshiptools.com/en-us/docs/160-ch-notes) | Touch chord entry, previews, bulk ChordPro import and private annotations. | [S032](./features.md#s032), [S041](./features.md#s041), [S089](./features.md#s089) |
| [Worship Leader](https://worshipleaderapp.com/en/) and [translations](https://worshipleaderapp.com/en/faq/) | Multilingual songbooks, phrase and number search, offline scores and projection. | [S016](./features.md#s016), [S017](./features.md#s017), [S023](./features.md#s023) |
| [Ultimate Guitar](https://apps.apple.com/us/app/ultimate-guitar-chords-tabs/id357828853) | Skill and tuning filters, personal tabs, easier chords, a tuner and offline favorites. | [S009](./features.md#s009), [S063](./features.md#s063), [S073](./features.md#s073) |
| [Chordify](https://support.chordify.net/hc/en-us/articles/360002164538-How-to-use-Premium-features) | Diagrams follow key and capo changes. Chord playback, speed controls, loops and MIDI or PDF export. | [S045](./features.md#s045), [S059](./features.md#s059) |
| [Songsterr](https://www.songsterr.com/plus) | Measure loops, pitch-preserving slowdown, solo, mute and music file exports. | [S036](./features.md#s036), [S070](./features.md#s070) |
| [iReal Pro](https://www.irealpro.com/), [keys](https://www.irealpro.com/learn/transposition/) and [practice](https://www.irealpro.com/learn/advanced-practicing-techniques/) | Generated backing, playlist keys, transposing instruments and progressive tempo or key drills. | [S058](./features.md#s058), [S065](./features.md#s065), [S076](./features.md#s076), [S077](./features.md#s077), [S114](./features.md#s114) |
| [Moises](https://moises.ai/products/moises-app/) | Instrument isolation, chord and key detection, synchronized click. | [S075](./features.md#s075), [S078](./features.md#s078) |
| [MultiTracks ChartBuilder](https://www.multitracks.com/products/chartbuilder/) and [RehearsalMix](https://helpcenter.multitracks.com/en/articles/7891977-how-to-rehearsalmix-in-chartbuilder) | Editable chords, section loops and mixes that emphasize or mute one part. | [S038](./features.md#s038), [S056](./features.md#s056), [S074](./features.md#s074), [S075](./features.md#s075) |
| [OnSong](https://onsongapp.com/features/) | Backups, file versions, backing tracks, pedals, projection and MIDI. | [S034](./features.md#s034), [S088](./features.md#s088), [S096](./features.md#s096) |
| [forScore](https://forscore.co/documentation/tools/) and [export](https://forscore.co/kb/sharing-setlists/) | Pedals, practice history, recording, annotations and merged PDFs with optional markings. | [S072](./features.md#s072), [S090](./features.md#s090), [S102](./features.md#s102), [S103](./features.md#s103) |
| [DISCO](https://school.disco.ac/article/security-features-for-sharing) | Stream or download permissions, passwords, expiry and individual link revocation. | [S106](./features.md#s106), [S110](./features.md#s110) |
| [OpenSong](https://opensong.org/) | Transposition, ordered sets and lyric projection. | [S104](./features.md#s104) |
| [ProPresenter](https://support.renewedvision.com/hc/en-us/articles/360062444614-Converting-a-Planning-Center-Song-Sequence-Into-a-ProPresenter-Arrangement) | Matching section names turn a Planning Center sequence into a slide arrangement. | [S105](./features.md#s105) |

## Chart formats

[ChordPro chords](https://chordpro.org/chordpro/chordpro-chords/) attach to syllables and distinguish roots, extensions and bass notes. [Directives](https://www.chordpro.org/chordpro/chordpro-directives/) carry metadata, structure and layout. Preserve unknown instructions on export and review converted PDFs before publishing ([S039](./features.md#s039), [S057](./features.md#s057), [S066](./features.md#s066), [S098](./features.md#s098), [S100](./features.md#s100)).

## What musicians report

These individual accounts suggest tests for present and future prototypes.

- [Scattered recordings](https://www.reddit.com/r/Songwriting/comments/1kydgwy/does_anyone_else_have_difficulty_keeping_track_of/) ([S037](./features.md#s037)) — Find an untitled voice memo from one remembered lyric.
- [Small print](https://www.reddit.com/r/WorshipGuitar/comments/1rcw0tk/planning_center_music_stand/) ([S060](./features.md#s060)) — Enlarge a two-column chart and read it at arm’s length.
- [Incorrect chords](https://www.reddit.com/r/worshipleaders/comments/1rp54q3/songselect_charts/) ([S111](./features.md#s111)) — Flag a mismatch with the recording and verify the correction reaches the intended arrangement.
