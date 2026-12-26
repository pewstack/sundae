# Songs feature inventory

Find a proposal by subject or search for its permanent ID. The [roadmap](./roadmap.md) defines the scope of each milestone. Each description below covers the full idea. The **target** names the first part to build.

- **M1–M4** lead to Songs 1.0. **M5–M7** have some features available for testing. The pilot will guide remaining work. **Unscheduled** means no milestone has been chosen.
- **Status** describes progress independently of the target.
- *Individual* marks personal use and *organization* marks group use. Unmarked proposals can serve both.

| Status | Meaning |
| --- | --- |
| Proposed | An idea awaiting a decision. |
| Research | A question about demand, feasibility or permissions to investigate. |
| Prototyped | Explored with sample music in a retired demo. |
| Planned | Work selected for a milestone. |
| In progress | Production implementation has started. |
| Implemented | The part named in the target is available in the dashboard or operator workflow. Pilot verification is pending. |
| Released | Available to users in a release. |
| Deferred | Deliberately set aside until circumstances change. |

## Libraries and ownership

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s001"></a>**S001. Personal library** *(individual)*<br>Write, import, practice and print without joining a group. Keep songs after leaving one. | Unscheduled | Proposed |
| <a id="s002"></a>**S002. Shared libraries** *(organization)*<br>Give churches, bands, choirs and schools separate catalogs and member permissions. | [M1](./roadmap.md#m1)<br>Churches | Implemented |
| <a id="s003"></a>**S003. Active library**<br>Label edits, imports and shares with the active library. Isolate searches and recents when switching. | [M1](./roadmap.md#m1)<br>Church switch | Implemented |
| <a id="s005"></a>**S005. Contribute a song**<br>Preview files and credits before submitting a permitted copy for review. Keep later edits private. | Unscheduled | Proposed |
| <a id="s006"></a>**S006. Teams and collections** *(organization)*<br>Share selected collections with teams, campuses or classes and transfer responsibility when leaders change. | Unscheduled | Proposed |
| <a id="s008"></a>**S008. Device sync**<br>Sync songs and collections. Flag failed saves and keep both versions of conflicting edits. | [M1](./roadmap.md#m1)<br>Online saves | Implemented |
| <a id="s034"></a>**S034. Library backup**<br>Export and restore permitted sources, files, arrangements, tags and collections. Explain omissions. | [M4](./roadmap.md#m4)<br>Restore test | Implemented |

## Song management

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s010"></a>**S010. Song record**<br>Start with a title or lyric. Track aliases, first line, writers, artist, language, credits and IDs. | [M1](./roadmap.md#m1)<br>Basic details | Implemented |
| <a id="s011"></a>**S011. Browse and reopen**<br>Show artist, arrangements, key, tempo, favorites and recents in compact mobile lists or sortable desktop columns. | [M1](./roadmap.md#m1)<br>Browse | Implemented |
| <a id="s012"></a>**S012. Tags for songs and collections**<br>Organize songs and collections by style, mood, theme, occasion or project. | [M5](./roadmap.md#m5)<br>Chart tags and filtering | Implemented |
| <a id="s013"></a>**S013. Archive and recover**<br>Hide retired songs from search, allow restoration and flag active collections before deletion. | [M1](./roadmap.md#m1) | Implemented |
| <a id="s014"></a>**S014. Clean up duplicates**<br>Compare titles, writers, lyrics, source IDs and transposed charts. Distinguish arrangements from duplicates. Confirm merges and retain files, history and collection references. | Unscheduled | Proposed |
| <a id="s015"></a>**S015. Bulk management**<br>Preview bulk changes to tags, folders, ownership, archive status and metadata. Support undo where possible. | Unscheduled | Proposed |
| <a id="s016"></a>**S016. Worship details** *(organization)*<br>Offer optional scripture, season, hymnal number, ministry, theme and CCLI fields in church libraries. | [M5](./roadmap.md#m5)<br>Optional CCLI song number | Implemented |
| <a id="s115"></a>**S115. Credits and usage rights**<br>Record writers, publishers, translators, sources, notices and IDs. Mark original, public-domain, licensed or unverified material. | [M1](./roadmap.md#m1)<br>Credits and source | Implemented |
| <a id="s119"></a>**S119. Usage history** *(organization)*<br>Record date, venue, frequency and key per arrangement. Reconcile plans, cancellations and actual performances. | [M5](./roadmap.md#m5)<br>Actual use by song, arrangement, date and key | Implemented |
| <a id="s120"></a>**S120. Reporting exports** *(organization)*<br>Track print, projection, recording and translation usage separately. Support corrections, date filters, CSV and submission history. | [M5](./roadmap.md#m5)<br>Corrections, date totals and manual CSV export | Implemented |
| <a id="s121"></a>**S121. Administration and audit** *(organization)*<br>Audit publishing, access changes, exports and removals. Manage storage, retention, recovery and files by provider. | Unscheduled | Proposed |
| <a id="s126"></a>**S126. Library review**<br>Flag missing credits, incomplete sections, inconsistent formatting and possible chord errors. Preview fixes against the original before applying them. | Unscheduled | Proposed |

## Search and discovery

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s019"></a>**S019. One search box**<br>Search titles, aliases, first lines, artists, writers, catalog numbers and lyrics. Highlight matches by arrangement. | [M1](./roadmap.md#m1)<br>Title, writer, lyrics | Implemented |
| <a id="s020"></a>**S020. Lyric matching**<br>Match words across inline chords, formatting, punctuation and accent variations. | [M1](./roadmap.md#m1) | Implemented |
| <a id="s021"></a>**S021. Combined filters**<br>Combine tags, key, language, artist and favorites. Show counts, clear filters and restore scroll position. | [M5](./roadmap.md#m5)<br>Combined filters, counts and reset | Implemented |
| <a id="s022"></a>**S022. Musical filters**<br>Filter by tempo, meter, duration, difficulty, tuning, vocal range, instrument, sounding key or capo shapes. | [M5](./roadmap.md#m5)<br>Original key, tempo range and meter | Implemented |
| <a id="s023"></a>**S023. Available material**<br>Find lyrics, editable charts, translations, recordings, scores and missing parts. | Unscheduled | Proposed |
| <a id="s024"></a>**S024. Repertoire rotation** *(organization)*<br>Filter by last use, date range, service type, team or leader. Separate plans from performances. | [M5](./roadmap.md#m5)<br>Last actual use and unused songs | Implemented |
| <a id="s025"></a>**S025. Saved searches**<br>Pin or share collections that update as songs match saved filters. | [M5](./roadmap.md#m5)<br>Private named searches per church | Implemented |
| <a id="s026"></a>**S026. Search shortcuts**<br>Support typos, exact phrases, exclusions, keyboard shortcuts and recent queries per library. | Unscheduled | Proposed |
| <a id="s027"></a>**S027. Musical discovery**<br>Find songs with similar progressions or familiar chords. Suggest transitions by key and tempo. | Unscheduled | Research |
| <a id="s127"></a>**S127. Search by meaning**<br>Find related songs even when the words differ. Show why a lyric or theme matches and limit results to the selected library. | Unscheduled | Research |
| <a id="s128"></a>**S128. Search by sound**<br>Hum a melody or record a short excerpt to find likely matches in accessible recordings and melodies. Preview the matching passage. | Unscheduled | Research |

## Import and export

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s028"></a>**S028. Paste or import a chart**<br>Accept ChordPro, plain lyrics or chords above lyrics. Clean up text copied from messages, documents or websites. Preview section names, spacing and chord alignment. | [M2](./roadmap.md#m2)<br>Text and ChordPro | Implemented |
| <a id="s129"></a>**S129. Import from a link**<br>Extract the chart, sections and credits from authorized web pages or shared documents. Keep the source URL and offer a reference link when extraction is unavailable. | Unscheduled | Research |
| <a id="s033"></a>**S033. Document conversion**<br>Scan printed charts or upload photos, screenshots, PDFs and Word files. Reconstruct columns and page order. Compare lyrics and chord placement with the original. | Unscheduled | Research |
| <a id="s131"></a>**S131. Handwritten charts**<br>Read handwritten words and chord symbols. Show the relevant image beside each uncertain passage and leave unreadable text blank. | Unscheduled | Research |
| <a id="s130"></a>**S130. Import review**<br>Prefill title, artist, writers, key, tempo and capo when available. Flag potential duplicates across formats and keys. Choose a new song, another arrangement or skip. | [M2](./roadmap.md#m2)<br>Preview | Implemented |
| <a id="s029"></a>**S029. Original files**<br>Retain PDFs, photos, recordings, videos and streaming links. Distinguish fixed pages from editable charts. | [M5](./roadmap.md#m5)<br>PDFs, recordings and HTTPS links | Implemented |
| <a id="s030"></a>**S030. File matching**<br>Attach files by song, arrangement or key. Flag recordings in a different key from the chart. | [M5](./roadmap.md#m5)<br>Arrangement revision and sounding key | Implemented |
| <a id="s031"></a>**S031. Export**<br>Export permitted songs as ChordPro, text or PDF. Preserve unknown directives or warn before losing data. | [M2](./roadmap.md#m2)<br>ChordPro | Implemented |
| <a id="s032"></a>**S032. Batch migration**<br>Map CSV columns and process folders or archives of documents and charts. Queue uncertain pages and duplicates for review. Retry failed items individually. | [M5](./roadmap.md#m5) | Proposed |
| <a id="s035"></a>**S035. Planning Center migration** *(organization)*<br>Map Planning Center exports or authorized imports to songs, arrangements, keys and files. Flag missing content. | Unscheduled | Proposed |
| <a id="s036"></a>**S036. Other music formats**<br>Assess viewing, editing and export for OpenSong, OnSong, MusicXML, Guitar Pro and MIDI. | Unscheduled | Research |

## Writing and editing

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s037"></a>**S037. Capture an idea** *(individual)*<br>Save untitled lyrics, progressions or voice memos on a phone. Keep every take with the song. | Unscheduled | Proposed |
| <a id="s038"></a>**S038. Visual chord editor**<br>Place, move, replace or remove chords by syllable. Keep chords aligned through lyric edits. Offer keyboard entry, recent chords and suggestions in key. | [M2](./roadmap.md#m2)<br>Insert chord | Implemented |
| <a id="s039"></a>**S039. ChordPro editing**<br>Switch between source and preview. Preserve metadata, sections, comments and literal text. Flag unknown symbols. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s040"></a>**S040. Write in sections**<br>Move, copy and reuse verses, choruses, bridges, instrumentals and custom sections. Suggest repeated sections and highlight variations before combining them. | [M2](./roadmap.md#m2)<br>Headings | Implemented |
| <a id="s041"></a>**S041. Edit recovery**<br>Show autosave status, undo, redo and restore interrupted edits while keeping published charts available. | [M2](./roadmap.md#m2)<br>Recover edits | Implemented |
| <a id="s042"></a>**S042. Writing notebook** *(individual)*<br>Reuse lines, verses, progressions and riffs across songs. Group similar voice memos and alternate takes for the writer to compare and choose. | Unscheduled | Proposed |
| <a id="s043"></a>**S043. Co-writing**<br>Invite writers to one song, comment on lines or timestamps, compare alternatives and resolve suggestions. | Unscheduled | Proposed |
| <a id="s044"></a>**S044. Lyric tools** *(individual)*<br>Suggest rhymes, near rhymes and synonyms in context. Count syllables by language and flag lines that break a verse’s rhythm. | Unscheduled | Proposed |
| <a id="s045"></a>**S045. Chord playback**<br>Suggest next chords and substitutions from the key and progression. Audition alternatives and save voicings with chord spellings and fingerings. | Unscheduled | Proposed |
| <a id="s046"></a>**S046. Live co-editing**<br>Show collaborators’ cursors, recover simultaneous edits and review changes before publishing. | Unscheduled | Research |
| <a id="s017"></a>**S017. Translations and alternate lyrics**<br>Suggest singable lines that preserve meaning and rhythm. Review syllables and chord placement. Keep credits and revisions per translation and support bilingual charts and printing. | Unscheduled | Proposed |
| <a id="s118"></a>**S118. Writer contributions**<br>Track roles, proposed splits and supporting files privately. Flag shares that fail to total 100%. | Unscheduled | Proposed |

## Arrangements and revisions

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s048"></a>**S048. Named arrangements**<br>Store variants under one song, each with key, tempo, meter, duration and reference recording. | [M1](./roadmap.md#m1)<br>Chart and key | Implemented |
| <a id="s049"></a>**S049. Play order**<br>Sequence reusable sections. Edit a repeated chorus once or vary its final appearance. | Unscheduled | Proposed |
| <a id="s050"></a>**S050. Published versions**<br>Record author and date, restore earlier versions and publish revisions without changing existing collections. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s051"></a>**S051. Performance cues**<br>Distinguish count-ins, stops, dynamics, breaks, repeats, spoken cues and transitions from lyrics. | Unscheduled | Proposed |
| <a id="s052"></a>**S052. Version comparison**<br>Compare lyrics, chords, structure, key and files. Restore as a new revision to preserve past references. | Unscheduled | Proposed |
| <a id="s054"></a>**S054. Changes within a song**<br>Mark key, meter and tempo changes by section or bar. Preserve intervals when transposing. | Unscheduled | Proposed |
| <a id="s055"></a>**S055. Instrument and vocal parts** *(organization)*<br>Assign charts, harmonies, lead sheets, audio guides and notes by voice or instrument. Set defaults per role. | Unscheduled | Proposed |
| <a id="s111"></a>**S111. Review and corrections** *(organization)*<br>Flag errors, compare proposed edits with published charts and approve or reject with feedback. | Unscheduled | Proposed |

## Transposition and notation

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s057"></a>**S057. Accurate transposition**<br>Transpose roots and bass notes by key or semitone. Preserve extensions and the original chart. Spell notes for the new key. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s058"></a>**S058. Key display**<br>Distinguish saved key, performance key and displayed shapes. Show who each change affects. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s059"></a>**S059. Capo support**<br>Choose a fret or chord shapes. Show the sounding key and capo on the guitarist’s chart and printout. | [M2](./roadmap.md#m2)<br>Choose fret | Implemented |
| <a id="s053"></a>**S053. Rhythm charts**<br>Mark bars, beats, chord lengths, rests, repeats, endings, strumming patterns and instrumental measures. | Unscheduled | Proposed |
| <a id="s060"></a>**S060. Chart views**<br>Resize and space lyrics, chords or both while keeping each chord with its syllable. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s061"></a>**S061. Number charts**<br>Display and print Nashville numbers or Roman numerals with major and minor conventions, accidentals and bass degrees. | Unscheduled | Proposed |
| <a id="s062"></a>**S062. Instrument diagrams**<br>Pin guitar, piano, ukulele or bass voicings per song. Support left-handed views and alternate tunings. | Unscheduled | Proposed |
| <a id="s063"></a>**S063. Easier chords**<br>Recommend capo positions and simpler shapes for the player’s ability. Preview changes beside the original extensions and bass notes. Restore the original view anytime. | Unscheduled | Proposed |
| <a id="s064"></a>**S064. Singer keys**<br>With consent, remember preferred keys and vocal range per singer. Suggest keys that fit the melody and show its transposed high and low notes. | Unscheduled | Proposed |
| <a id="s065"></a>**S065. Transposing instruments**<br>Show written parts for B♭ or E♭ instruments while the band and recording stay at concert pitch. | Unscheduled | Proposed |
| <a id="s066"></a>**S066. Local notation**<br>Choose letters, fixed-do solfège or regional names such as German H and B independently of interface language. | Unscheduled | Research |

## Audio and practice

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s007"></a>**S007. My practice queue** *(individual)*<br>Bookmark accessible songs across groups. Show the source and hide entries when access ends. | Unscheduled | Proposed |
| <a id="s047"></a>**S047. Demo recording**<br>Record takes against a click, trim clips, align favorites to sections and export a demo. | Unscheduled | Research |
| <a id="s067"></a>**S067. Playback**<br>Play, pause, seek and replay beside the chart. Show title, arrangement and recording key. Open unsupported links externally. | [M5](./roadmap.md#m5)<br>Attached recordings | Implemented |
| <a id="s068"></a>**S068. Passage loops**<br>Set, remember and clear loop points per player and recording. | [M6](./roadmap.md#m6)<br>One saved loop per recording in this browser | Implemented |
| <a id="s069"></a>**S069. Metronome and count-in**<br>Use the arrangement’s meter and tempo, with tap tempo, accents, visual pulse, count-in and temporary overrides. | [M6](./roadmap.md#m6)<br>Accented click, visual beat and tempo control | Implemented |
| <a id="s070"></a>**S070. Speed and pitch**<br>Slow playback without shifting pitch or transpose to match the chart. Show the new key and a reset button. | Unscheduled | Proposed |
| <a id="s071"></a>**S071. Rehearsal playlist**<br>Play collections in order, remember preferred takes, skip tracks and resume across sessions. | Unscheduled | Proposed |
| <a id="s072"></a>**S072. Practice journal** *(individual)*<br>Privately track readiness, difficult passages, target tempo, recordings and next steps. Share by choice. | Unscheduled | Proposed |
| <a id="s073"></a>**S073. Tuner and pitch reference**<br>Tune with the microphone or play a starting note. | Unscheduled | Proposed |
| <a id="s074"></a>**S074. Follow the music**<br>Highlight timed lyrics, chords or sections during playback. Jump, loop, pause following or add markers manually. | Unscheduled | Proposed |
| <a id="s075"></a>**S075. Part mixes**<br>Isolate vocals or instruments from authorized recordings. Boost or mute parts and harmonies, mix individual tracks and add spoken cues. | Unscheduled | Research |
| <a id="s076"></a>**S076. Progressive drills** *(individual)*<br>Increase tempo or change key on each repeat, stopping at a chosen target. | Unscheduled | Research |
| <a id="s077"></a>**S077. Generated accompaniment**<br>Turn timed chords into a backing track with adjustable style, count-in and instrument levels. | Unscheduled | Research |

## Collections

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s079"></a>**S079. Standalone collections**<br>Group songs for practice or a gig independently of Services. Keep a collection private or make it public within the church. Add, reorder, repeat or remove songs. Show keys and duration. | [M3](./roadmap.md#m3)<br>Order and keys | Implemented |
| <a id="s080"></a>**S080. Collection overrides**<br>Choose arrangement, revision, concert key, sequence and cues for each occurrence without changing other collections. | [M3](./roadmap.md#m3)<br>Revision, key and section order | Implemented |
| <a id="s081"></a>**S081. Collection readiness**<br>Flag missing charts or recordings, inaccessible items and wrong-key PDFs. Distinguish required parts from extras. | Unscheduled | Proposed |
| <a id="s084"></a>**S084. Templates and timing**<br>Reuse partial or complete collections. Include breaks and optional songs in estimates of duration, time remaining and finish. | [M3](./roadmap.md#m3)<br>Duplicate a collection | Implemented |
| <a id="s085"></a>**S085. Medleys and transitions**<br>Link excerpts with chords or spoken cues. Advance directly between charts and retain each song’s credits. | Unscheduled | Proposed |
| <a id="s140"></a>**S140. Song proposals** *(organization)*<br>Suggest songs and vote on them. Keep proposals separate from the running order until a planner accepts them. | Unscheduled | Proposed |
| <a id="s141"></a>**S141. Player readiness** *(organization)*<br>Let each musician mark a song as ready or ask to rehearse it. Show the team these responses and keep practice journals private. | [M7](./roadmap.md#m7) | Proposed |
| <a id="s142"></a>**S142. Lock a collection** *(organization)*<br>Lock the rehearsed order, arrangements, revisions and keys. Require a planner’s approval for later changes and [notify affected players](#s112) when approved. | Unscheduled | Proposed |

## Stage and performance

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s004"></a>**S004. Personal settings**<br>Save personal favorites, text size, chord display, instrument, capo and notes. Offer a reset to group defaults. | [M3](./roadmap.md#m3)<br>Chart display | Implemented |
| <a id="s009"></a>**S009. My chart edits** *(individual)*<br>Save permitted substitutions and reminders against a revision. Compare with the team chart and flag updated passages. | Unscheduled | Proposed |
| <a id="s087"></a>**S087. Stage mode**<br>Open a high-contrast chart in one tap. Adjust text size, disable motion and optionally keep the screen awake. | [M3](./roadmap.md#m3)<br>Read on stage | Implemented |
| <a id="s088"></a>**S088. Live navigation**<br>Navigate pages, sections and songs by touch or keyboard. Preview the next song and key. Preserve position on exit. | [M3](./roadmap.md#m3)<br>Manual jumps | Implemented |
| <a id="s089"></a>**S089. Private cues**<br>Anchor private notes to sections through key and font changes. Omit them from shared copies by default. | [M6](./roadmap.md#m6)<br>Private chart and section notes | Implemented |
| <a id="s090"></a>**S090. Hands-free control**<br>Map and test pedals or keys for navigation, scrolling, playback and jumps. | [M6](./roadmap.md#m6)<br>Keyboard and keyboard-style pedals | Implemented |
| <a id="s091"></a>**S091. Page and scroll modes**<br>Choose pages, columns, screen fit or timed scrolling with speed, pause, resume and manual control. | Unscheduled | Proposed |
| <a id="s092"></a>**S092. Offline preparation**<br>Download permitted charts, collection order and media. Show missing files, storage and last sync. Verify playback in airplane mode. | [M6](./roadmap.md#m6)<br>Browser downloads | Implemented |
| <a id="s093"></a>**S093. Safe reconnection**<br>Avoid replacing charts mid-song. Reconcile notes, flag revisions and remove expired access on reconnect. Explain offline limits. | [M6](./roadmap.md#m6)<br>Access checks, stale downloads and private mark sync | Implemented |
| <a id="s094"></a>**S094. PDF markup**<br>Crop, rotate, zoom, draw, highlight, type and link repeats. Tie markings to the page and revision. | [M6](./roadmap.md#m6)<br>Zoom, draw, highlight and type | Implemented |
| <a id="s096"></a>**S096. Stage equipment** *(organization)*<br>Configure and disable MIDI triggers for song selection, patches, backing tracks and lighting. | Unscheduled | Research |
| <a id="s117"></a>**S117. Device and language support**<br>Support phones, tablets, desktops, keyboards and screen readers. Test French and English lyrics and controls at 320 px and 200% zoom. | [M2](./roadmap.md#m2) | In progress |

## Live collaboration

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s137"></a>**S137. Start or join a session** *(organization)*<br>Start from a collection. Join through the team, a link or a QR code. See who’s connected, who’s following and who leads. Pass the lead or end the session. | [M7](./roadmap.md#m7)<br>Start, join, leave and end from a public collection | Implemented |
| <a id="s095"></a>**S095. Follow a leader** *(organization)*<br>Follow the leader to the same song and section, including the correct repeat. Keep personal chord shapes, capo, text size and notes. Look ahead independently, catch up or leave. | [M7](./roadmap.md#m7)<br>Song and section repeats | Implemented |
| <a id="s138"></a>**S138. Live cues** *(organization)*<br>Signal “Repeat chorus”, “Bridge next”, “Hold” or “End quietly” to the band. Keep the current section visible until the leader moves on. | [M7](./roadmap.md#m7) | Proposed |
| <a id="s139"></a>**S139. Edit a collection together** *(organization)*<br>See who’s editing and drag songs into order. Show changes to the running order, keys and arrangements as they happen. Flag conflicting edits and keep the current chart in place during a performance. | [M7](./roadmap.md#m7) | Proposed |
| <a id="s143"></a>**S143. Rehearsal queue** *(organization)*<br>Flag a section for another run and vote on passages to revisit while the band plays. Let the leader jump to a queued passage and mark it done. | Unscheduled | Proposed |
| <a id="s144"></a>**S144. Shared passage loops** *(organization)*<br>Select a passage for everyone to see and repeat. Let each player start or stop playback on their device without losing their own saved loop. | Unscheduled | Proposed |
| <a id="s145"></a>**S145. Try a key together** *(organization)*<br>Request a new concert key and preview it on everyone’s chart with their own capo and chord shapes. Revert or save it to this collection only. | Unscheduled | Proposed |
| <a id="s146"></a>**S146. Shared annotations** *(organization)*<br>Mark an entrance, break or cutoff on a section for the band. Keep private notes separate and link [feedback](#s113) to the matching moment in a rehearsal take. | Unscheduled | Proposed |

## Sharing and permissions

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s106"></a>**S106. Sharing links**<br>Link directly to a song, arrangement or public collection in a phone browser. Links require Songs access in the same church. | [M3](./roadmap.md#m3)<br>Members only | Implemented |
| <a id="s107"></a>**S107. Team permissions** *(organization)*<br>Assign viewer, contributor, editor and manager roles. Control editing, publishing, sharing, downloads and printing separately. | [M1](./roadmap.md#m1)<br>Read and write | Implemented |
| <a id="s108"></a>**S108. Guest access** *(organization)*<br>Preview and revoke a substitute’s access to selected music without requiring a People record. | [M5](./roadmap.md#m5) | Proposed |
| <a id="s109"></a>**S109. Private by default**<br>Preview recipients and contents. Exclude private notes, unfinished takes and restricted files. Enforce revocation online. | [M1](./roadmap.md#m1)<br>Member access | Implemented |
| <a id="s110"></a>**S110. Link controls**<br>Create QR codes, set expiry and passcodes, and revoke individual links. Choose fixed or latest revisions. Explain that downloads persist. | [M5](./roadmap.md#m5) | Proposed |
| <a id="s116"></a>**S116. Permission checks**<br>Check user, library and rights before access, copying, export or sharing. Explain restrictions and offer permitted metadata. | [M1](./roadmap.md#m1)<br>Library access | Implemented |
| <a id="s112"></a>**S112. Targeted updates** *(organization)*<br>Notify affected players of changes to keys, charts, recordings or order. Allow acknowledgement. | Unscheduled | Proposed |
| <a id="s113"></a>**S113. Discussion in context**<br>Attach comments, mentions and files to songs, collections, transitions, passages or recording timestamps. Jump to the music from a comment, resolve threads and customize notifications. | Unscheduled | Proposed |
| <a id="s114"></a>**S114. Public repertoire**<br>Allow authorized songbooks, requests, artist pages and community charts with attribution, review and removal controls. | Unscheduled | Research |

## Printing and presentation

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s097"></a>**S097. Print one chart**<br>Preview A4 or Letter output with chosen view, title, arrangement, key, capo, tempo, credits and revision date. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s098"></a>**S098. Readable page breaks**<br>Keep chords with syllables, headings with lines and short sections together. Warn on overflow. Print dark on white. | [M2](./roadmap.md#m2) | Implemented |
| <a id="s099"></a>**S099. Collection packets**<br>Print the running order or merge selected charts into one ordered PDF. Confirm keys and skipped files. | [M5](./roadmap.md#m5) | Proposed |
| <a id="s100"></a>**S100. Layout presets**<br>Save margins, fonts, columns, orientation, breaks, diagrams and chorus repeats. Offer compact and large print. | Unscheduled | Proposed |
| <a id="s101"></a>**S101. Player packets**<br>Generate and preview lyrics, capo charts, number charts and concert parts together. | Unscheduled | Proposed |
| <a id="s102"></a>**S102. Songbooks**<br>Include a cover, contents, page numbers, alphabetical index, dividers and optional blanks for duplex printing. | Unscheduled | Proposed |
| <a id="s103"></a>**S103. Annotation choices**<br>Preview a clean export or include selected markings explicitly. | Unscheduled | Proposed |
| <a id="s104"></a>**S104. Lyrics for projection** *(organization)*<br>Export ordered lyrics, slide breaks and credits in one or two languages. Omit chords and backstage notes. | Unscheduled | Proposed |
| <a id="s105"></a>**S105. Presentation integration** *(organization)*<br>Send sequences to presentation software or a second screen. Flag unmatched section names. | Unscheduled | Research |

## AI and automation

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s056"></a>**S056. Synchronized song map**<br>Automatically align an existing chart’s lyrics, chords, bars and repeated sections to a recording. Adjust timestamps manually and flag cues affected by cuts or reordering. | Unscheduled | Research |
| <a id="s078"></a>**S078. Audio analysis**<br>Estimate the key, chords, beats, meter and tempo from authorized audio. Mark modulations and section boundaries. Let musicians correct the timeline even when there are no lyrics. | Unscheduled | Research |
| <a id="s132"></a>**S132. Recording to chart**<br>Record or upload audio or video. Transcribe sung words with timestamps, align detected chords to syllables and keep instrumental bars. Save an editable chart with the original take. | Unscheduled | Research |
| <a id="s133"></a>**S133. Melody and harmony**<br>Extract a sung or hummed melody. Audition possible harmonizations and distinguish suggested chords from those heard in the recording. | Unscheduled | Research |
| <a id="s134"></a>**S134. Rehearsal comparison**<br>Compare a take with the selected arrangement. Flag possible chord, timing and structure differences and suggest practice loops around difficult passages. | Unscheduled | Research |
| <a id="s125"></a>**S125. Suggested tags**<br>Propose themes, mood, energy, style, language and instruments. In church libraries, offer optional scripture references for review. | Unscheduled | Research |
| <a id="s086"></a>**S086. Collection suggestions**<br>Suggest songs from the library by theme, occasion, duration, energy and available players. Explain recent rotation and surface overlooked songs. Let the musician choose the order. | Unscheduled | Research |
| <a id="s135"></a>**S135. Keys and transitions**<br>Flag vocal range, tuning and instrumentation conflicts. Suggest compatible keys and modulation chords between songs. Preview each transition before saving it. | Unscheduled | Research |
| <a id="s136"></a>**S136. Adaptive scrolling**<br>With microphone access, follow a live player through tempo changes, pauses and repeats. Hold position when uncertain and let the player take over or resume following. | Unscheduled | Research |

## Integrations

| Feature | Target | Status |
| --- | --- | --- |
| <a id="s082"></a>**S082. Services connection** *(organization)*<br>Let planners search Songs and save the title, revision and key. Preserve titles and order if access ends. | [Services](./roadmap.md#services-integration) | Proposed |
| <a id="s083"></a>**S083. Review updates** *(organization)*<br>Compare library and scheduled revisions. Let planners adopt changes, republish and notify performers. | [Services](./roadmap.md#services-integration) | Proposed |
| <a id="s018"></a>**S018. Catalog discovery**<br>Separate connected and public-domain catalogs from local results. Preview sources, arrangements and permissions. | Unscheduled | Research |
| <a id="s122"></a>**S122. Licensed catalog connections** *(organization)*<br>Check SongSelect, PraiseCharts and MultiTracks terms, plan, file permissions, quotas and disconnection effects before import. | Unscheduled | Research |
| <a id="s123"></a>**S123. Reporting integration** *(organization)*<br>Preview authorized CCLI submissions, prevent duplicate counts and flag rejections for correction. | Unscheduled | Research |
| <a id="s124"></a>**S124. External connections**<br>Assess an API, change notifications and links to notation, recording and storage tools. Restrict each connection by library. | Unscheduled | Research |
