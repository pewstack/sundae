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

Services connects the library to service plans. The Music Stand add-on provides rehearsal and performance tools.

| Reference | Relevant capability | Related IDs |
| --- | --- | --- |
| [Library](https://help.planningcenter.com/en/139427-songs-page-overview.html) | Expandable arrangements, custom columns, bulk edits, exports, PraiseCharts and MultiTracks imports. | [S010](./features.md#s010), [S011](./features.md#s011), [S013](./features.md#s013), [S015](./features.md#s015), [S122](./features.md#s122) |
| [Search](https://help.planningcenter.com/en/139437-filter-the-songs-page.html) | Lyric matches across chords, plus musical, content, tag and usage filters. | [S012](./features.md#s012), [S019](./features.md#s019), [S020](./features.md#s020), [S021](./features.md#s021), [S025](./features.md#s025) |
| [Arrangements](https://help.planningcenter.com/en/139430-add-or-edit-an-arrangement.html) and [sequences](https://help.planningcenter.com/en/139432-edit-song-sequences.html) | A named version carries keys, tempo, meter and files. Section order can change for one plan or the whole arrangement. | [S030](./features.md#s030), [S040](./features.md#s040), [S048](./features.md#s048), [S049](./features.md#s049), [S080](./features.md#s080) |
| [Editor](https://help.planningcenter.com/en/139440-use-the-lyrics---chords-editor.html) and [transposition](https://help.planningcenter.com/en/139438-transpose-chord-charts.html) | ChordPro and conventional charts support key changes, previews and lyric or number PDFs. Uploaded PDFs stay fixed. | [S028](./features.md#s028), [S051](./features.md#s051), [S054](./features.md#s054), [S061](./features.md#s061), [S097](./features.md#s097) |
| [Files](https://help.planningcenter.com/en/139434-add-files-to-a-song.html) and [access](https://help.planningcenter.com/en/139416-set-up-limited-file-visibility.html) | Attach by song, arrangement or key. Role tags prioritize parts or restrict visibility according to permissions. | [S029](./features.md#s029), [S033](./features.md#s033), [S055](./features.md#s055), [S101](./features.md#s101), [S108](./features.md#s108) |
| [Player](https://help.planningcenter.com/en/143035-use-the-services-mobile-media-player.html) and [audio](https://help.planningcenter.com/en/139442-transpose-audio-files.html) | Read lyrics and notes alongside downloaded playlists, saved loops and transposed audio. | [S067](./features.md#s067), [S068](./features.md#s068), [S071](./features.md#s071) |
| [Music Stand](https://www.planningcenter.com/music-stand), [notes](https://help.planningcenter.com/en/138517-add-annotations-to-files.html), [practice](https://help.planningcenter.com/en/138510-use-the-music-stand-media-player.html) and [sessions](https://help.planningcenter.com/en/138513-link-multiple-devices-to-control-page-turning.html) | Pedals, personal PDF markup, metronome and synchronized mobile page turns. | [S069](./features.md#s069), [S087](./features.md#s087), [S094](./features.md#s094), [S095](./features.md#s095) |
| [Songbooks](https://help.planningcenter.com/en/142841-get-ready-for-rehearsal.html) | Merge selected plan PDFs. | [S099](./features.md#s099) |
| [SongSelect](https://help.planningcenter.com/en/139448-set-up-the-songselect--by-ccli-integration.html) | Imports depend on subscription and file permissions. | [S018](./features.md#s018), [S115](./features.md#s115), [S121](./features.md#s121) |
| [Reports](https://help.planningcenter.com/en/139390-create-song-reports.html) and [CCLI](https://help.planningcenter.com/en/139389-ccli-reporting.html) | Track song and file usage. Submit CCLI reports manually or automatically. | [S024](./features.md#s024), [S119](./features.md#s119), [S120](./features.md#s120), [S123](./features.md#s123) |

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
