# Songs roadmap

The [Songs overview](./index.md) describes the app for individuals and organizations. These proposals build on [Phase 3](../../roadmap.md#phase-3-song-library-and-chord-charts). See the [feature inventory](#feature-inventory) and [product research](./research.md).

## Prototype with musicians

Start with the library and song pages on a phone and desktop. Test three tasks with sample music.

1. **Write.** Without joining a church, record an untitled idea, add lyrics and place a chord above a syllable. Reopen the private draft on another device.
2. **Contribute.** Preview the chart and one take, then share a copy with the band. The band can edit its arrangement while alternate takes stay private.
3. **Perform.** Find the song by a lyric, change Friday’s key, rehearse beside the chart, share with a substitute and print the guitarist’s part.

## AI-assisted workflows

Offer optional actions directly in the importer, editor, search and player, without a chatbot. Parse structured files directly and use music theory rules for transposition and capo calculations.

| Action | What to review |
| --- | --- |
| **Import a chart** · First | Paste text or a supported link, scan a page or upload a file. Compare the draft with the source, correct uncertain words and chords, then choose a library or existing song. S028, S033, S129–S130 |
| **Transcribe a recording** · Next | Tap a lyric or chord to replay the phrase. Move a chord to the right syllable, correct the words and save the take alongside the draft. Leave unclear passages marked for review. S078, S132 |
| **Sync an existing chart** · Next | Match a rehearsal take to an approved arrangement. Check repeats, cuts and key changes before using the timing for playback and practice loops. Keep the approved chart intact. S056, S074 |

**Prototype transcription early.** Try English and French voice memos, singing with guitar or piano, instrumental passages and a full-band rehearsal. Compare correction time with manual entry. Track missed words, misplaced chords, processing time and cost per minute. For a solo voice or hum, label any proposed chords as suggestions.

## Who sees a key change?

A singer asks to move Friday’s song from G to A. Show who each change affects before saving. Last week’s set stays in G.

| Scope | Result |
| --- | --- |
| This set | Friday’s piano chart reads A, E/G♯ and F♯m7. Flag any recording still in G. |
| Only me | The guitarist reads G, D/F♯ and Em7 with **Capo 2 · Sounds in A** on screen and paper. The singer can enlarge lyrics. The bassist’s cues stay private. |
| Publish to library | A chart edit creates a revision that other sets can adopt. Changing Friday’s key leaves the saved arrangement intact. |

## Release checks

- **Access.** [App access is per church](../../architecture.md#tenancy). Decide how personal libraries work without membership and how writers retain or export songs. Isolate searches and exports by library. Revoking a guest’s access must block their link.
- **Charts.** Import, edit and export ChordPro without losing chords or lyrics. Check chord alignment in English and French on a 320 px screen, at 200% zoom and on A4 and Letter paper. Follow the [design guidelines](../../contributing/design-guidelines.md).
- **AI and privacy.** Check source permissions and explain external processing and retention before asking for consent. Keep originals, mark uncertainty and let users reject or undo suggestions. Verify that analysis cannot publish, merge or share a draft on its own. Test manual editing, search, playback and printing with AI disabled.
- **Services.** Songs runs independently. [Services](../../roadmap.md#phase-4-service-plans-and-sets) owns dated plans, order and scheduling. Planners choose when to adopt a revision or republish a key. Songs checks access whenever a musician opens a chart. Disabling Songs hides charts but keeps titles and order.

## Feature inventory

| Stage | Proposals | Focus |
| --- | ---: | --- |
| Prototype | 15 | Test writing, contributing and performing with sample music. |
| First | 37 | Add chart imports, ChordPro editing, draft recovery, rehearsal loops, set printing and guest access. |
| Next | 62 | Prioritize transcription, synchronized practice, search by meaning, co-writing, translations, offline sets and Services with pilot feedback. |
| Explore | 22 | Test demand, reliability and cost for melody search, harmonization, live following, set suggestions and licensed catalogs. |

Features serve both audiences unless marked *individual* or *organization*. Use the stable IDs in designs and issues.

<details>
<summary><strong>Libraries and ownership</strong> · S001–S009</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S001. Personal library** *(individual)* — Write, import, practice and print without joining a group. Keep songs after leaving one. |
| Prototype | **S002. Shared libraries** *(organization)* — Give churches, bands, choirs and schools separate catalogs and member permissions. |
| First | **S003. Active library** — Label edits, imports and shares with the active library. Protect drafts and isolate searches and recents when switching. |
| First | **S004. Personal settings** — Save personal favorites, text size, chord display, instrument, capo and notes. Offer a reset to group defaults. |
| Prototype | **S005. Contribute a song** — Preview files and credits before submitting a permitted copy for review. Keep later edits private. |
| Next | **S006. Teams and collections** *(organization)* — Share selected collections with teams, campuses or classes and transfer responsibility when leaders change. |
| Next | **S007. My practice queue** *(individual)* — Bookmark accessible songs across groups. Show the source and hide entries when access ends. |
| First | **S008. Device sync** — Sync songs, sets and drafts. Flag failed saves and keep both versions of conflicting edits. |
| Next | **S009. My chart edits** *(individual)* — Save permitted substitutions and reminders against a revision. Compare with the team chart and flag updated passages. |

</details>

<details>
<summary><strong>Song library and organization</strong> · S010–S018, S125–S126</summary>

| Stage | Proposal |
| --- | --- |
| First | **S010. Song record** — Start with a title or lyric. Track aliases, first line, writers, artist, language, credits and IDs. |
| First | **S011. Browse and reopen** — Show artist, arrangements, key, tempo, favorites and recents in compact mobile lists or sortable desktop columns. |
| First | **S012. Tags and collections** — Group by style, mood, theme, occasion or project. Reuse a chart across collections. |
| First | **S013. Archive and recover** — Hide retired songs from search, allow restoration and flag active sets before deletion. |
| Next | **S014. Clean up duplicates** — Compare titles, writers, lyrics, source IDs and transposed charts. Distinguish arrangements from duplicates. Confirm merges and retain files, history and set references. |
| Next | **S015. Bulk management** — Preview bulk changes to tags, folders, ownership, archive status and metadata. Support undo where possible. |
| Next | **S016. Worship details** *(organization)* — Offer optional scripture, season, hymnal number, ministry, theme and CCLI fields in church libraries. |
| Next | **S017. Translations and alternate lyrics** — Suggest singable lines that preserve meaning and rhythm. Review syllables and chord placement. Keep credits and revisions per translation and support bilingual charts and printing. |
| Explore | **S018. Catalog discovery** — Separate connected and public-domain catalogs from local results. Preview sources, arrangements and permissions. |
| Next | **S125. Suggested tags** — Propose themes, mood, energy, style, language and instruments. In church libraries, offer optional scripture references for review. |
| Next | **S126. Library review** — Flag missing credits, incomplete sections, inconsistent formatting and possible chord errors. Preview fixes against the original before applying them. |

</details>

<details>
<summary><strong>Search and discovery</strong> · S019–S027, S127–S128</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S019. One search box** — Search titles, aliases, first lines, artists, writers, catalog numbers and lyrics. Highlight matches by arrangement. |
| First | **S020. Lyric matching** — Match words across inline chords, formatting, punctuation and accent variations. |
| First | **S021. Combined filters** — Combine tags, key, language, artist and favorites. Show counts, clear filters and restore scroll position. |
| Next | **S022. Musical filters** — Filter by tempo, meter, duration, difficulty, tuning, vocal range, instrument, sounding key or capo shapes. |
| Next | **S023. Available material** — Find lyrics, editable charts, translations, recordings, scores and missing parts. |
| Next | **S024. Repertoire rotation** *(organization)* — Filter by last use, date range, service type, team or leader. Separate plans from performances. |
| Next | **S025. Saved searches** — Pin or share collections that update as songs match saved filters. |
| Next | **S026. Search shortcuts** — Support typos, exact phrases, exclusions, keyboard shortcuts and recent queries per library. |
| Explore | **S027. Musical discovery** — Find songs with similar progressions or familiar chords. Suggest transitions by key and tempo. |
| Next | **S127. Search by meaning** — Find related songs even when the words differ. Show why a lyric or theme matches and limit results to the selected library. |
| Explore | **S128. Search by sound** — Hum a melody or record a short excerpt to find likely matches in accessible recordings and melodies. Preview the matching passage. |

</details>

<details>
<summary><strong>Import, files and portability</strong> · S028–S036, S129–S131</summary>

| Stage | Proposal |
| --- | --- |
| First | **S028. Paste or import a chart** — Accept ChordPro, plain lyrics or chords above lyrics. Clean up text copied from messages, documents or websites. Preview section names, spacing and chord alignment. |
| First | **S029. Original files** — Retain PDFs, photos, recordings, videos and streaming links. Distinguish fixed pages from editable charts. |
| First | **S030. File matching** — Attach files by song, arrangement or key. Flag recordings in a different key from the chart. |
| First | **S031. Export** — Export permitted songs as ChordPro, text or PDF. Preserve unknown directives or warn before losing data. |
| Next | **S032. Batch migration** — Map CSV columns and process folders or archives of documents and charts. Queue uncertain pages and duplicates for review. Retry failed items individually. |
| First | **S033. Document conversion** — Scan printed charts or upload photos, screenshots, PDFs and Word files. Reconstruct columns and page order. Compare lyrics and chord placement with the original. |
| Next | **S034. Library backup** — Export and restore permitted sources, files, arrangements, tags and sets. Explain omissions. |
| Next | **S035. Planning Center migration** *(organization)* — Map Planning Center exports or authorized imports to songs, arrangements, keys and files. Flag missing content. |
| Explore | **S036. Other music formats** — Assess viewing, editing and export for OpenSong, OnSong, MusicXML, Guitar Pro and MIDI. |
| First | **S129. Import from a link** — Extract the chart, sections and credits from authorized web pages or shared documents. Keep the source URL and offer a reference link when extraction is unavailable. |
| First | **S130. Import review** — Prefill title, artist, writers, key, tempo and capo when available. Flag potential duplicates across formats and keys. Choose a new song, another arrangement or skip. |
| Next | **S131. Handwritten charts** — Read handwritten words and chord symbols. Show the relevant image beside each uncertain passage and leave unreadable text blank. |

</details>

<details>
<summary><strong>Songwriting and chart editing</strong> · S037–S047, S132–S133</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S037. Capture an idea** *(individual)* — Save untitled lyrics, progressions or voice memos on a phone. Keep every take with the draft. |
| Prototype | **S038. Visual chord editor** — Place, move, replace or remove chords by syllable. Keep chords aligned through lyric edits. Offer keyboard entry, recent chords and suggestions in key. |
| First | **S039. ChordPro editing** — Switch between source and preview. Preserve metadata, sections, comments and literal text. Flag unknown symbols. |
| First | **S040. Write in sections** — Move, copy and reuse verses, choruses, bridges, instrumentals and custom sections. Suggest repeated sections and highlight variations before combining them. |
| First | **S041. Draft recovery** — Show autosave status, undo, redo and restore interrupted drafts while keeping published charts available. |
| Next | **S042. Writing notebook** *(individual)* — Reuse lines, verses, progressions and riffs across drafts. Group similar voice memos and alternate takes for the writer to compare and choose. |
| Next | **S043. Co-writing** — Invite writers to one draft, comment on lines or timestamps, compare alternatives and resolve suggestions. |
| Next | **S044. Lyric tools** *(individual)* — Suggest rhymes, near rhymes and synonyms in context. Count syllables by language and flag lines that break a verse’s rhythm. |
| Next | **S045. Chord playback** — Suggest next chords and substitutions from the key and progression. Audition alternatives and save voicings with chord spellings and fingerings. |
| Explore | **S046. Live co-editing** — Show collaborators’ cursors, recover simultaneous edits and review changes before publishing. |
| Explore | **S047. Demo recording** — Record takes against a click, trim clips, align favorites to sections and export a demo. |
| Next | **S132. Recording to chart** — Record or upload audio or video. Transcribe sung words with timestamps, align detected chords to syllables and keep instrumental bars. Save an editable draft with the original take. |
| Explore | **S133. Melody and harmony** — Extract a sung or hummed melody. Audition possible harmonizations and distinguish suggested chords from those heard in the recording. |

</details>

<details>
<summary><strong>Arrangements and revisions</strong> · S048–S056</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S048. Named arrangements** — Store variants under one song, each with key, tempo, meter, duration and reference recording. |
| First | **S049. Play order** — Sequence reusable sections. Edit a repeated chorus once or vary its final appearance. |
| First | **S050. Published versions** — Record author and date, restore drafts and publish revisions without changing existing sets. |
| First | **S051. Performance cues** — Distinguish count-ins, stops, dynamics, breaks, repeats, spoken cues and transitions from lyrics. |
| Next | **S052. Version comparison** — Compare lyrics, chords, structure, key and files. Restore as a new revision to preserve past references. |
| Next | **S053. Rhythm charts** — Mark bars, beats, chord lengths, rests, repeats, endings, strumming patterns and instrumental measures. |
| Next | **S054. Changes within a song** — Mark key, meter and tempo changes by section or bar. Preserve intervals when transposing. |
| Next | **S055. Instrument and vocal parts** *(organization)* — Assign charts, harmonies, lead sheets, audio guides and notes by voice or instrument. Set defaults per role. |
| Next | **S056. Synchronized song map** — Automatically align an existing chart’s lyrics, chords, bars and repeated sections to a recording. Adjust timestamps manually and flag cues affected by cuts or reordering. |

</details>

<details>
<summary><strong>Keys, capo and reading options</strong> · S057–S066</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S057. Accurate transposition** — Transpose roots and bass notes by key or semitone. Preserve extensions and the original chart. Spell notes for the new key. |
| Prototype | **S058. Key display** — Distinguish saved key, performance key and displayed shapes. Show who each change affects. |
| Prototype | **S059. Capo support** — Choose a fret or chord shapes. Show the sounding key and capo on the guitarist’s chart and printout. |
| First | **S060. Chart views** — Resize and space lyrics, chords or both while keeping each chord with its syllable. |
| Next | **S061. Number charts** — Display and print Nashville numbers or Roman numerals with major and minor conventions, accidentals and bass degrees. |
| Next | **S062. Instrument diagrams** — Pin guitar, piano, ukulele or bass voicings per song. Support left-handed views and alternate tunings. |
| Next | **S063. Easier chords** — Recommend capo positions and simpler shapes for the player’s ability. Preview changes beside the original extensions and bass notes. Restore the original view anytime. |
| Next | **S064. Singer keys** — With consent, remember preferred keys and vocal range per singer. Suggest keys that fit the melody and show its transposed high and low notes. |
| Next | **S065. Transposing instruments** — Show written parts for B♭ or E♭ instruments while the band and recording stay at concert pitch. |
| Explore | **S066. Local notation** — Choose letters, fixed-do solfège or regional names such as German H and B independently of interface language. |

</details>

<details>
<summary><strong>Practice and rehearsal</strong> · S067–S078, S134</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S067. Playback** — Play, pause, seek and replay beside the chart. Show title, arrangement and recording key. Open unsupported links externally. |
| First | **S068. Passage loops** — Set, remember and clear loop points per player and recording. |
| First | **S069. Metronome and count-in** — Use the arrangement’s meter and tempo, with tap tempo, accents, visual pulse, count-in and temporary overrides. |
| Next | **S070. Speed and pitch** — Slow playback without shifting pitch or transpose to match the chart. Show the new key and a reset button. |
| Next | **S071. Rehearsal playlist** — Play sets in order, remember preferred takes, skip tracks and resume across sessions. |
| Next | **S072. Practice journal** *(individual)* — Privately track readiness, difficult passages, target tempo, recordings and next steps. Share by choice. |
| Next | **S073. Tuner and pitch reference** — Tune with the microphone or play a starting note. |
| Next | **S074. Follow the music** — Highlight timed lyrics, chords or sections during playback. Jump, loop, pause following or add markers manually. |
| Explore | **S075. Part mixes** — Isolate vocals or instruments from authorized recordings. Boost or mute parts and harmonies, mix individual tracks and add spoken cues. |
| Explore | **S076. Progressive drills** *(individual)* — Increase tempo or change key on each repeat, stopping at a chosen target. |
| Explore | **S077. Generated accompaniment** — Turn timed chords into a backing track with adjustable style, count-in and instrument levels. |
| Next | **S078. Audio analysis** — Estimate the key, chords, beats, meter and tempo from authorized audio. Mark modulations and section boundaries. Let musicians correct the timeline even when there are no lyrics. |
| Explore | **S134. Rehearsal comparison** — Compare a take with the selected arrangement. Flag possible chord, timing and structure differences and suggest practice loops around difficult passages. |

</details>

<details>
<summary><strong>Setlists and Services</strong> · S079–S086, S135</summary>

| Stage | Proposal |
| --- | --- |
| First | **S079. Standalone setlists** — Build practice or gig sets independently of Services. Add, reorder, repeat or remove songs. Show keys and duration. |
| Prototype | **S080. Set overrides** — Choose arrangement, revision, concert key, sequence and cues for each occurrence without changing other sets. |
| First | **S081. Set readiness** — Flag missing charts or recordings, inaccessible items and wrong-key PDFs. Distinguish required parts from extras. |
| Next | **S082. Services connection** *(organization)* — Let planners search Songs and save the title, revision and key. Preserve titles and order if access ends. |
| Next | **S083. Review updates** *(organization)* — Compare library and scheduled revisions. Let planners adopt changes, republish and notify performers. |
| Next | **S084. Templates and timing** — Reuse partial or complete sets. Include breaks and optional songs in estimates of duration, time remaining and finish. |
| Next | **S085. Medleys and transitions** — Link excerpts with chords or spoken cues. Advance directly between charts and retain each song’s credits. |
| Explore | **S086. Set suggestions** — Suggest songs from the library by theme, occasion, duration, energy and available players. Explain recent rotation and surface overlooked songs. Let the musician choose the order. |
| Explore | **S135. Keys and transitions** — Flag vocal range, tuning and instrumentation conflicts. Suggest compatible keys and modulation chords between songs. Preview each transition before saving it. |

</details>

<details>
<summary><strong>Stage and offline use</strong> · S087–S096, S136</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S087. Stage mode** — Open a high-contrast chart in one tap. Adjust text size, disable motion and optionally keep the screen awake. |
| First | **S088. Live navigation** — Navigate pages, sections and songs by touch or keyboard. Preview the next song and key. Preserve position on exit. |
| First | **S089. Private cues** — Anchor private notes to sections through key and font changes. Omit them from shared copies by default. |
| Next | **S090. Hands-free control** — Map and test pedals or keys for navigation, scrolling, playback and jumps. |
| Next | **S091. Page and scroll modes** — Choose pages, columns, screen fit or timed scrolling with speed, pause, resume and manual control. |
| Next | **S092. Offline preparation** — Download permitted charts, set order and media. Show missing files, storage and last sync. Verify playback in airplane mode. |
| Next | **S093. Safe reconnection** — Avoid replacing charts mid-song. Reconcile notes, flag revisions and remove expired access on reconnect. Explain offline limits. |
| Next | **S094. PDF markup** — Crop, rotate, zoom, draw, highlight, type and link repeats. Tie markings to the page and revision. |
| Explore | **S095. Follow a leader** *(organization)* — Follow synchronized songs and sections with personal layouts. Leave, navigate independently or catch up. |
| Explore | **S096. Stage equipment** *(organization)* — Configure and disable MIDI triggers for song selection, patches, backing tracks and lighting. |
| Explore | **S136. Adaptive scrolling** — With microphone access, follow a live player through tempo changes, pauses and repeats. Hold position when uncertain and let the player take over or resume following. |

</details>

<details>
<summary><strong>Print, download and present</strong> · S097–S105</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S097. Print one chart** — Preview A4 or Letter output with chosen view, title, arrangement, key, capo, tempo, credits and revision date. |
| First | **S098. Readable page breaks** — Keep chords with syllables, headings with lines and short sections together. Warn on overflow. Print dark on white. |
| First | **S099. Set packets** — Print the running order or merge selected charts into one ordered PDF. Confirm keys and skipped files. |
| Next | **S100. Layout presets** — Save margins, fonts, columns, orientation, breaks, diagrams and chorus repeats. Offer compact and large print. |
| Next | **S101. Player packets** — Generate and preview lyrics, capo charts, number charts and concert parts together. |
| Next | **S102. Songbooks** — Include a cover, contents, page numbers, alphabetical index, dividers and optional blanks for duplex printing. |
| Next | **S103. Annotation choices** — Preview a clean export or include selected markings explicitly. |
| Next | **S104. Lyrics for projection** *(organization)* — Export ordered lyrics, slide breaks and credits in one or two languages. Omit chords and backstage notes. |
| Explore | **S105. Presentation integration** *(organization)* — Send sequences to presentation software or a second screen. Flag unmatched section names. |

</details>

<details>
<summary><strong>Sharing and collaboration</strong> · S106–S114</summary>

| Stage | Proposal |
| --- | --- |
| Prototype | **S106. Sharing links** — Link directly to one song, arrangement or set in a phone browser. Keep the remaining library private. |
| First | **S107. Team permissions** *(organization)* — Assign viewer, contributor, editor and manager roles. Control editing, publishing, sharing, downloads and printing separately. |
| First | **S108. Guest access** *(organization)* — Preview and revoke a substitute’s access to selected music without requiring a People record. |
| First | **S109. Private by default** — Preview recipients and contents. Exclude private notes, unfinished takes and restricted files. Enforce revocation online. |
| Next | **S110. Link controls** — Create QR codes, set expiry and passcodes, and revoke individual links. Choose fixed or latest revisions. Explain that downloads persist. |
| Next | **S111. Review and corrections** *(organization)* — Flag errors, compare proposed edits with published charts and approve or reject with feedback. |
| Next | **S112. Targeted updates** *(organization)* — Notify affected players of changes to keys, charts, recordings or order. Allow acknowledgement. |
| Next | **S113. Discussion in context** — Attach comments, mentions, files and resolved threads to songs, sets or passages. Customize notifications. |
| Explore | **S114. Public repertoire** — Allow authorized songbooks, requests, artist pages and community charts with attribution, review and removal controls. |

</details>

<details>
<summary><strong>Credits, reporting and reliability</strong> · S115–S124</summary>

| Stage | Proposal |
| --- | --- |
| First | **S115. Credits and usage rights** — Record writers, publishers, translators, sources, notices and IDs. Mark original, public-domain, licensed or unverified material. |
| First | **S116. Permission checks** — Check user, library and rights before access, copying, export or sharing. Explain restrictions and offer permitted metadata. |
| First | **S117. Device and language support** — Support phones, tablets, desktops, keyboards and screen readers. Test French and English lyrics and controls at 320 px and 200% zoom. |
| Next | **S118. Writer contributions** — Track roles, proposed splits and supporting files privately. Flag shares that fail to total 100%. |
| Next | **S119. Usage history** *(organization)* — Record date, venue, frequency and key per arrangement. Reconcile plans, cancellations and actual performances. |
| Next | **S120. Reporting exports** *(organization)* — Track print, projection, recording and translation usage separately. Support corrections, date filters, CSV and submission history. |
| Next | **S121. Administration and audit** *(organization)* — Audit publishing, access changes, exports and removals. Manage storage, retention, recovery and files by provider. |
| Explore | **S122. Licensed catalog connections** *(organization)* — Check SongSelect, PraiseCharts and MultiTracks terms, plan, file permissions, quotas and disconnection effects before import. |
| Explore | **S123. Reporting integration** *(organization)* — Preview authorized CCLI submissions, prevent duplicate counts and flag rejections for correction. |
| Explore | **S124. External connections** — Assess an API, change notifications and links to notation, recording and storage tools. Restrict each connection by library. |

</details>
