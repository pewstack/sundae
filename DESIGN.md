# Sundae design system

## Overview

Sundae is church software, not enterprise software. The people using it are volunteers on a Sunday morning, a worship leader revising a set at 22:00, a coordinator importing a roster on a laptop at the back of a hall. The visual identity is built for that: **warm, calm, quiet by default, and legible under pressure**.

The surface is a warm cream canvas ({colors.canvas-warm}) rather than stark white, with a deep blackcurrant ink ({colors.ink}) that reads as near-black but carries a trace of plum. The single brand action colour is **mulberry plum** ({colors.brand-plum}) — liturgical rather than corporate, and deliberately nothing like the blue every other church product reaches for. **Honey** ({colors.accent-honey}) is the one warm highlight: it marks today, the featured plan, the pending response. Everything else is greyscale until it has a reason not to be.

Sundae has two modes with real weight behind them. **Day mode** is the cream-and-plum working surface: dashboards, lists, forms, settings. **Stage mode** is a blackcurrant full-screen canvas for chord charts and published sets, used on a phone or tablet on a platform in low light, at arm's length, often by someone holding an instrument. Stage mode is not a dark-theme afterthought; it is a first-class surface with its own type scale, its own contrast floor and its own token set.

The third surface is **paper**. Charts and sets get printed every week. Print is a supported output, not a browser default.

Each product app (People, Songs, Services, Calendar, Check-Ins) carries an identity colour used *only* for app chips, nav icons and cross-app references — so a musician can tell at a glance that a link leads to Songs rather than Services. Those colours never become backgrounds, buttons or text.

Type is **Fraunces** for headings (a warm variable serif with a soft axis) over **Inter** for everything functional. The serif/sans pairing is the fastest signal that this is not another flat SaaS dashboard, while Inter keeps dense lists and forms honest. All three faces are open-licensed, which matters for an AGPL project that self-hosters will fork.

Corners are softly rounded rectangles ({rounded.md}, 10px) — **pills are reserved for status**. In Sundae a pill always means a state, never an action.

**Key characteristics:**
- Warm cream canvas ({colors.canvas-warm}) with blackcurrant ink ({colors.ink}); white is a card surface, not the page
- One brand action colour, mulberry plum ({colors.brand-plum}), with honey ({colors.accent-honey}) as the sole warm highlight
- Day mode and stage mode as peer surfaces, each with its own tokens and type scale
- App-encoding accent colours for People, Songs, Services, Calendar and Check-Ins, used only on chips and nav icons
- Fraunces headings over Inter UI; IBM Plex Mono for chord symbols
- Rounded rectangles for actions ({rounded.md}); pills ({rounded.full}) exclusively for status
- Print treated as a supported surface

---

## Colors

Every colour that carries text in this system was checked against its intended background. Ratios are noted where they constrain use.

### Brand

- **Brand Plum** (`#7A2E6D`) ({colors.brand-plum}): primary actions, active nav, focus rings. 8.6:1 with white.
- **Plum Deep** (`#5A1F50`) ({colors.brand-plum-deep}): pressed state, inline text links on cream. 11.4:1 on {colors.canvas-warm}.
- **Plum Soft** (`#F6EAF3`) ({colors.brand-plum-soft}): selected rows, active nav background, quiet brand tint.
- **Plum Light** (`#D79ECB`) ({colors.brand-plum-light}): **dark surfaces only.** Brand plum fails on blackcurrant at 2.0:1 — stage mode and dark bands use this instead, 8.0:1.
- **Blackcurrant** (`#1F1724`) ({colors.brand-blackcurrant}): stage canvas, dark bands, footer. Doubles as {colors.ink}.
- **Blackcurrant Soft** (`#332838`) ({colors.brand-blackcurrant-soft}): raised panels on the stage canvas.

### Accent

- **Honey** (`#E8A33D`) ({colors.accent-honey}): today markers, featured plan, pending status, eyebrow rules. Carries {colors.ink} at 8.1:1 — **never white text**.
- **Honey Soft** (`#FDF3E2`) ({colors.accent-honey-soft}): warm callout and pending-badge background.

### App identity

Chips, nav icons and cross-app links only. Never a button, never a text colour for prose, never a large fill.

- **People** (`#1F7A6B`) ({colors.app-people}) — teal
- **Songs** (`#B4552B`) ({colors.app-songs}) — terracotta
- **Services** (`#3B4FA8`) ({colors.app-services}) — indigo
- **Calendar** (`#5E7A33`) ({colors.app-calendar}) — moss
- **Check-Ins** (`#B8324F`) ({colors.app-checkins}) — cherry

All five clear 4.5:1 on {colors.canvas-warm}, so a chip label is legible on its own, without relying on the chip fill. Check-Ins cherry sits near {colors.danger}; this is safe only because app colours never appear on buttons and destructive colour never appears on a chip. Keep that separation.

### Surface

- **Canvas Warm** (`#FBF8F4`) ({colors.canvas-warm}): the page. The default background for every signed-in screen.
- **Canvas** (`#FFFFFF`) ({colors.canvas}): cards, tables, dialogs, inputs — surfaces that sit *on* the page.
- **Surface** (`#F4F0EB`) ({colors.surface}): section bands, table header rows, disabled fills.
- **Surface Soft** (`#FAF7F3`) ({colors.surface-soft}): zebra rows, quiet grouping.
- **Hairline** (`#E7E1DA`) ({colors.hairline}): default 1px borders and dividers.
- **Hairline Strong** (`#D5CDC4`) ({colors.hairline-strong}): input borders, anything a user must see as an edge.
- **Hairline Dark** (`rgba(251, 248, 244, 0.16)`) ({colors.hairline-dark}): borders on blackcurrant.

### Text

- **Ink** (`#1F1724`) ({colors.ink}): headings and body. 16.4:1 on cream.
- **Charcoal** (`#3A3340`) ({colors.charcoal}): body on busy surfaces.
- **Slate** (`#5B5464`) ({colors.slate}): secondary text, record metadata. 6.9:1.
- **Steel** (`#766E7D`) ({colors.steel}): captions, timestamps, table labels. 4.6:1 — the floor for meaningful text.
- **Muted** (`#9A93A1`) ({colors.muted}): placeholders and disabled only, at 2.8:1. **Never use for information a user needs.**
- **On Dark** (`#FBF8F4`) ({colors.on-dark}): text on blackcurrant, 16.4:1.
- **On Dark Muted** (`#C4BCC9`) ({colors.on-dark-muted}): secondary text on blackcurrant, 9.4:1.

### Semantic

| Role | Text/icon | Soft background | Use |
|---|---|---|---|
| Success | `#2F6F4F` ({colors.success}) | `#E8F3EC` ({colors.success-soft}) | Saved, published, accepted |
| Warning | `#8A5A12` ({colors.warning}) | `#FDF3E2` ({colors.warning-soft}) | Unsaved edits, stale chart revision |
| Danger | `#B3261E` ({colors.danger}) | `#FBEAE8` ({colors.danger-soft}) | Destructive actions, validation errors |
| Info | `#2F5FA8` ({colors.info}) | `#EAF0FA` ({colors.info-soft}) | Neutral notices, read-only notes |

On blackcurrant, swap in the lightened pair: {colors.success-on-dark} `#7FC7A1` (8.8:1) and {colors.danger-on-dark} `#F09A92` (8.1:1).

### Scheduling status

Volunteer scheduling is the one place where colour carries operational meaning, so each state pairs a colour with a **shape and a label** — colour alone never encodes a response.

| State | Colour | Shape | Label |
|---|---|---|---|
| Accepted | {colors.success} | filled circle | Accepted |
| Pending | {colors.accent-honey} | hollow circle | Awaiting reply |
| Declined | {colors.danger} | circle with slash | Declined |
| Open role | {colors.steel} | dashed circle | Unfilled |

---

## Typography

### Font families

**Fraunces** (display) — variable warm serif, `opsz` and `SOFT` axes. Headings, page titles, empty-state titles, marketing. Fallbacks: `Georgia, 'Times New Roman', serif`.

**Inter** (UI) — variable sans. Body, labels, controls, tables, navigation, lyrics. Fallbacks: `-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif`.

**IBM Plex Mono** (chords) — chord symbols, ChordPro source, keys, technical values. Fallbacks: `'SF Mono', Menlo, Consolas, monospace`.

Enable `font-variant-numeric: tabular-nums` on times, durations, counts and tempos so service plans don't shift column width between rows.

### Day scale

| Token | Family | Size | Weight | Line height | Tracking | Use |
|---|---|---|---|---|---|---|
| `{typography.display-xl}` | Fraunces | 56px | 600 | 1.10 | -1.5px | Marketing hero |
| `{typography.display-lg}` | Fraunces | 40px | 600 | 1.15 | -0.8px | Marketing section openers |
| `{typography.heading-1}` | Fraunces | 32px | 600 | 1.20 | -0.4px | Page title ("Song library") |
| `{typography.heading-2}` | Fraunces | 24px | 600 | 1.25 | -0.2px | Section headings |
| `{typography.heading-3}` | Inter | 20px | 600 | 1.30 | 0 | Card and dialog titles |
| `{typography.heading-4}` | Inter | 16px | 600 | 1.40 | 0 | Record names, subsection titles |
| `{typography.body-lg}` | Inter | 18px | 400 | 1.60 | 0 | Lead paragraphs, empty-state copy |
| `{typography.body-md}` | Inter | 16px | 400 | 1.60 | 0 | Primary body — the default |
| `{typography.body-sm}` | Inter | 14px | 400 | 1.50 | 0 | Metadata, table cells, hints |
| `{typography.label}` | Inter | 14px | 500 | 1.40 | 0 | Field labels, active nav |
| `{typography.caption}` | Inter | 13px | 400 | 1.40 | 0 | Timestamps, helper text |
| `{typography.caption-bold}` | Inter | 13px | 600 | 1.40 | 0 | Badge labels |
| `{typography.micro-uppercase}` | Inter | 11px | 600 | 1.40 | 1px | Eyebrows, column headers, app chips |
| `{typography.button-lg}` | Inter | 16px | 600 | 1.20 | 0 | Large and mobile buttons |
| `{typography.button-md}` | Inter | 15px | 600 | 1.20 | 0 | Default buttons |
| `{typography.button-sm}` | Inter | 14px | 600 | 1.20 | 0 | Inline and row actions |
| `{typography.mono-md}` | IBM Plex Mono | 14px | 400 | 1.55 | 0 | ChordPro source, code |

### Chart scale

Chord charts need headroom above each lyric line for the chord row, which is why lyric leading runs far looser than body text.

| Token | Family | Size | Weight | Line height | Use |
|---|---|---|---|---|---|
| `{typography.chart-section}` | Inter | 13px | 600 | 1.40 | Section labels (Verse 1, Chorus), uppercase, 1px tracking |
| `{typography.chart-chord}` | IBM Plex Mono | 15px | 700 | 1.00 | Chord symbols above lyrics |
| `{typography.chart-lyric}` | Inter | 17px | 400 | 1.90 | Lyric lines — leading carries the chord row |
| `{typography.stage-chord}` | IBM Plex Mono | 26px | 700 | 1.00 | Chord symbols in stage mode |
| `{typography.stage-lyric}` | Inter | 28px | 400 | 1.85 | Lyric lines in stage mode |

Stage sizes are a **baseline, not a ceiling**. The chart renderer scales type from 75% to 200% from a user control, persisted per person. Layout must survive 200% without clipping chords or breaking chord-to-syllable alignment.

### Principles

- Fraunces for things people *read as a title*; Inter for everything they *act on*. A button is never a serif.
- Negative tracking on display sizes only; never tighten below {typography.heading-2}.
- 16px is the body floor on functional screens. Volunteers are not all thirty.
- Sentence case everywhere, in every locale — headings, labels, buttons and empty states.
- Never render prose in IBM Plex Mono, and never set a chord in Inter: the mono face is what keeps chord symbols aligned.

---

## Layout

### Spacing

Base unit 4px, 8px primary increment.

| Token | Value | Token | Value |
|---|---|---|---|
| `{spacing.xxs}` | 4px | `{spacing.xl}` | 24px |
| `{spacing.xs}` | 8px | `{spacing.xxl}` | 32px |
| `{spacing.sm}` | 12px | `{spacing.section}` | 48px |
| `{spacing.md}` | 16px | `{spacing.section-lg}` | 72px |
| `{spacing.lg}` | 20px | `{spacing.hero}` | 112px |

Application screens live between {spacing.sm} and {spacing.xxl}. {spacing.section} and above belong to marketing and empty states.

### App shell

- **Sidebar**: 264px fixed on ≥1024px, collapsing to an overlay drawer below. Background {colors.canvas-warm}, right border {colors.hairline}.
- **Header bar**: 64px, background {colors.canvas}, bottom border {colors.hairline}. Holds the page title and the single primary action.
- **Content column**: max-width 1120px, {spacing.xxl} gutters desktop, {spacing.md} mobile.
- **Forms**: max-width 640px. Single column. Never place two text inputs side by side at form width.
- **Reading surfaces**: chord charts and documentation cap at 72ch.

### Grids

- Dashboard cards: 3-up desktop → 2-up tablet → 1-up mobile
- Song library and People: a list, not a grid. Rows beat tiles for scanning names.
- Service plan: a single ordered column with a fixed 72px time gutter
- Stage mode: one column, full bleed, no shell

### Whitespace

Marketing pages breathe at {spacing.hero}. Working screens are deliberately tighter — a worship leader scanning forty songs should see more than six. Density is a feature here; whitespace is spent on *grouping*, not grandeur.

---

## Elevation & depth

Shadows are plum-tinted (`rgba(31, 23, 36, …)`), never neutral grey, so they stay warm against the cream canvas.

| Level | Treatment | Use |
|---|---|---|
| 0 (flat) | No shadow; 1px {colors.hairline} border | Default cards, list rows, table rows |
| 1 (raised) | `rgba(31, 23, 36, 0.05) 0px 1px 2px 0px` | Hovered rows, interactive tiles |
| 2 (card) | `rgba(31, 23, 36, 0.08) 0px 4px 12px 0px` | Dashboard cards, popovers |
| 3 (floating) | `rgba(31, 23, 36, 0.12) 0px 12px 24px -4px` | Dropdowns, the church switcher panel |
| 4 (overlay) | `rgba(31, 23, 36, 0.18) 0px 16px 48px -8px` | Dialogs, mobile drawer |

Scrim for dialogs and drawers: `rgba(31, 23, 36, 0.48)`.

Stage mode uses **no shadows at all** — depth there comes from {colors.brand-blackcurrant-soft} panels on {colors.brand-blackcurrant}. Shadows are invisible on a dark canvas and cost nothing but paint time.

---

## Shapes

| Token | Value | Use |
|---|---|---|
| `{rounded.xs}` | 4px | Chart section labels, checkboxes |
| `{rounded.sm}` | 6px | App chips, key badges, code chips |
| `{rounded.md}` | 10px | **Buttons**, inputs, selects, menu items |
| `{rounded.lg}` | 14px | Cards, list containers, dialogs, drawers |
| `{rounded.xl}` | 20px | Marketing panels, stage chart surface |
| `{rounded.full}` | 9999px | **Status pills and avatars only** |

The pill is load-bearing: in Sundae a pill always means *state* (accepted, pending, draft, published), never *action*. A pill-shaped button would read as a status badge to anyone who has used the scheduling screens.

### Imagery

- People avatars: circular, 32px in rows, 40px in headers, 64px on profiles. Initials on {colors.brand-plum-soft} with {colors.brand-plum-deep} text when no photo exists.
- Church logos: contained, max 40px tall in the switcher, never cropped to a circle.
- Marketing photography: 16:9, {rounded.xl} corners, never full-bleed behind text without a scrim.

---

## Components

States documented: default, pressed/active, disabled, and focus. **Focus is mandatory on every interactive component**: a 2px {colors.brand-plum} ring at 2px offset, which must remain visible on both cream and blackcurrant. Hover is a uniform rule rather than a per-component spec — interactive surfaces darken one step and rows take elevation 1.

### Buttons

Heights: 40px default, 44px on touch viewports, 32px for `-sm`.

**`button-primary`** — the one primary action per screen.
- Background {colors.brand-plum}, text {colors.canvas}, {typography.button-md}, padding `10px 18px`, {rounded.md}.
- Pressed: {colors.brand-plum-deep}. Disabled: {colors.surface} fill, {colors.muted} text, no border.

**`button-secondary`** — the common action everywhere else.
- Background {colors.canvas}, text {colors.ink}, 1px {colors.hairline-strong} border, {typography.button-md}, padding `10px 18px`, {rounded.md}.

**`button-ghost`** — row and toolbar actions.
- Transparent, text {colors.slate}, {typography.button-sm}, padding `6px 10px`, {rounded.md}.

**`button-danger`** — confirms a destructive action, only inside a confirmation dialog.
- Background {colors.danger}, text {colors.canvas}, {typography.button-md}, padding `10px 18px`, {rounded.md}.
- Never the trigger that *opens* the dialog; that trigger is a `button-ghost` with {colors.danger} text.

**`button-on-dark`** — primary action on blackcurrant.
- Background {colors.brand-plum-light}, text {colors.ink}, {typography.button-md}, padding `10px 18px`, {rounded.md}. Brand plum is unusable here.

**`button-link`** — inline textual action.
- Transparent, text {colors.brand-plum-deep}, {typography.label}, underline on hover and focus.

**`button-icon`** — 40px square (44px touch), {rounded.md}, transparent, icon {colors.slate}. Always carries an accessible name.

### Cards

**`card-base`** — background {colors.canvas}, {rounded.lg}, padding {spacing.xl}, 1px {colors.hairline} border, elevation 0.

**`card-dashboard`** — background {colors.canvas}, {rounded.lg}, padding {spacing.xl}, elevation 2, no border. Title {typography.heading-3}, optional app chip top-right.

**`card-record`** — the mobile stand-in for a table row. Background {colors.canvas}, {rounded.lg}, padding {spacing.md}, 1px {colors.hairline} border. Name {typography.heading-4}, one line of metadata {typography.body-sm} {colors.slate}, chevron right.

**`card-featured`** — background {colors.accent-honey-soft}, {rounded.lg}, padding {spacing.xl}, 2px {colors.accent-honey} border. The next service, the active plan. At most one per screen.

**`card-dark`** — background {colors.brand-blackcurrant}, text {colors.on-dark}, {rounded.lg}, padding {spacing.xxl}. Marketing and stage-mode panels.

### Inputs & forms

Every field has a **visible label**. Placeholders are never labels.

**`field`** — the wrapper. Label {typography.label} {colors.ink}, control, then hint {typography.caption} {colors.steel} or error {typography.caption} {colors.danger}, wired through `aria-describedby`.

**`text-input`** — background {colors.canvas}, text {colors.ink}, 1px {colors.hairline-strong} border, {rounded.md}, padding `10px 12px`, height 44px, {typography.body-md}.
- Focused: 2px {colors.brand-plum} border plus the focus ring.
- Invalid: 2px {colors.danger} border and `aria-invalid="true"`.
- Disabled: {colors.surface} fill, {colors.muted} text.
- Read-only: {colors.surface-soft} fill, {colors.charcoal} text, no border change.

**`select`**, **`textarea`** — match `text-input`. Textarea min-height 120px, resizable vertically.

**`checkbox`** / **`radio`** — 20px, 1px {colors.hairline-strong} border, {rounded.xs} / {rounded.full}. Checked: {colors.brand-plum} fill, {colors.canvas} mark.

**`toggle`** — 44×24px track, {rounded.full}. Off {colors.hairline-strong}, on {colors.brand-plum}. Always paired with a text label stating the state.

**`search-field`** — background {colors.canvas}, 1px {colors.hairline-strong} border, {rounded.md}, height 44px, leading search icon {colors.steel}, clear button when filled. Placeholder names what is searchable ("Search by title, writer or lyric").

**`filter-chip`** / **`filter-chip-active`** — {rounded.full}, padding `6px 14px`, {typography.body-sm}. Inactive: {colors.canvas} on 1px {colors.hairline-strong}. Active: {colors.brand-plum-soft} fill, {colors.brand-plum-deep} text, 1px {colors.brand-plum} border, with a remove affordance.

**`form-error-summary`** — background {colors.danger-soft}, 1px {colors.danger} border, {rounded.md}, padding {spacing.md}, `role="alert"`. Lists each error as a link to its field.

Submitting disables the confirming action until the result returns, so a slow connection cannot produce a duplicate record.

### Lists & tables

**`list-toolbar`** — the row above every list: search left, filter chips beside it, result count {typography.body-sm} {colors.steel} right. The primary action sits in the header bar, not here.

**`list-row`** — background {colors.canvas}, bottom border 1px {colors.hairline}, padding {spacing.sm} {spacing.md}, min-height 56px. The record name is a link in {colors.ink} {typography.heading-4}; metadata {colors.slate} {typography.body-sm}. Row actions are `button-ghost`, right-aligned.

**`list-row-selected`** — background {colors.brand-plum-soft}, 3px left border {colors.brand-plum}.

**`table`** — background {colors.canvas}, {rounded.lg}, 1px {colors.hairline} border, overflow hidden. Header row {colors.surface}, {typography.micro-uppercase} {colors.steel}. Cells {typography.body-sm}, padding {spacing.sm} {spacing.md}. Numeric columns right-aligned and tabular.

**`empty-state`** — centred, padding {spacing.section}. Title {typography.heading-3}, body {typography.body-md} {colors.slate}, then a `button-primary` for the first permitted action. Three distinct variants, never collapsed into one: **nothing yet** (offers the first action), **no matches** (offers to clear filters, echoing the search term), **failed to load** (states what failed and offers retry).

**`skeleton-row`** — {colors.surface} blocks at {rounded.sm}, matching real row height so the list does not jump. Announced via `aria-busy`.

### Badges & chips

**`badge-status`** — {rounded.full}, padding `4px 10px`, {typography.caption-bold}, with a 8px status shape before the label. Variants: accepted ({colors.success-soft} / {colors.success}), pending ({colors.accent-honey-soft} / {colors.warning}), declined ({colors.danger-soft} / {colors.danger}), unfilled ({colors.surface} / {colors.steel}).

**`badge-draft`** / **`badge-published`** — {rounded.full}, {typography.caption-bold}. Draft: {colors.surface} / {colors.slate}. Published: {colors.success-soft} / {colors.success}.

**`app-chip`** — {rounded.sm}, padding `2px 8px`, {typography.micro-uppercase}. Text in the app's identity colour on a 10%-opacity tint of the same colour. Identifies which app a record belongs to in cross-app contexts.

**`badge-key`** — the musical key. {rounded.sm}, padding `2px 8px`, {typography.mono-md} 600, {colors.brand-plum-soft} fill, {colors.brand-plum-deep} text. Sharps and flats render as ♯ and ♭, never `#` and `b`.

**`badge-role`** — {rounded.full}, {colors.surface} fill, {colors.charcoal} text, {typography.caption-bold}. Administrator, scheduler, member.

### Navigation

**`church-switcher`** — top of the sidebar, the most important component in the shell. Background {colors.canvas}, 1px {colors.hairline} border, {rounded.md}, padding {spacing.sm}, full sidebar width. Church logo or initials at 32px, name {typography.heading-4} truncated at two lines, chevron. Opens a panel at elevation 3 listing churches with the active one marked by {colors.brand-plum} check and `aria-current`.
- Switching churches warns about unsaved edits and offers to stay, per `docs/contributing/design-guidelines.md`.
- Single-church users still see the church name; only the chevron and panel are suppressed.

**`nav-item`** / **`nav-item-active`** — {rounded.md}, padding {spacing.xs} {spacing.sm}, min-height 40px, {typography.label}. Inactive: {colors.slate} text, app-coloured icon. Active: {colors.brand-plum-soft} fill, {colors.brand-plum-deep} text, 3px left bar {colors.brand-plum}, `aria-current="page"`.

**`nav-section-label`** — {typography.micro-uppercase} {colors.steel}, padding {spacing.sm} {spacing.sm} {spacing.xxs}.

**`mobile-menu-drawer`** — full-height left overlay, 88% viewport width to 320px, background {colors.canvas-warm}, elevation 4 over the scrim. Escape closes it and returns focus to its button.

**`header-bar`** — 64px, background {colors.canvas}, bottom border {colors.hairline}. Page title {typography.heading-1} scaled down to {typography.heading-2} on mobile, with exactly one `button-primary` on the right.

**`breadcrumb`** — {typography.body-sm} {colors.steel}, `/` separators in {colors.muted}, final item {colors.ink} and unlinked.

**`tab`** / **`tab-active`** — underline tabs for sections within a record. Inactive {colors.steel}; active {colors.brand-plum-deep} with a 2px {colors.brand-plum} bottom border.

### Feedback

**`toast`** — bottom-centre on mobile, bottom-right desktop. Background {colors.canvas}, {rounded.lg}, elevation 4, 1px {colors.hairline} border, 4px left bar in the semantic colour, {typography.body-sm}. `role="status"`, dismissible, 6s minimum. Never the only record of an error.

**`inline-notice`** — {rounded.md}, padding {spacing.md}, soft semantic background with a 1px border in the semantic colour, icon plus text. Used for stale chart revisions and read-only notices.

**`dialog`** — background {colors.canvas}, {rounded.lg}, elevation 4, padding {spacing.xl}, max-width 480px, focus trapped, Escape closes. Title {typography.heading-3}, body {typography.body-md}, actions right-aligned with the confirming action last.

**`dialog-destructive`** — same shell, confirmed with `button-danger`. The body **names the church, the record and the consequence** ("Remove Anna Petrov from St Mary's? They lose access to all plans and charts."). The confirm label states the act — **Remove access**, **Delete song** — never "OK". Focus returns to the trigger afterwards.

### Chord charts

The chart renderer is shared by day mode, stage mode and print. One renderer, three surfaces.

**`chart-surface`** — background {colors.canvas}, {rounded.lg}, padding {spacing.xl}, max-width 72ch.

**`chart-toolbar`** — sticky above the chart: key, transpose control, text-size control, stage-mode toggle, print. Background {colors.canvas} with a bottom {colors.hairline}. Every control is keyboard reachable and labelled; nothing in the toolbar is drag-only.

**`chart-section`** — label in {typography.chart-section} {colors.steel} uppercase, with {spacing.lg} above and {spacing.xs} below. Repeats carry a count chip.

**`chart-line`** — a lyric line in {typography.chart-lyric} with chord spans in {typography.chart-chord} {colors.brand-plum-deep} 700, absolutely positioned above their syllable. Chords stay aligned when a line wraps — wrapping must carry the chord row with it.

**`transpose-control`** — a pair of `button-secondary` steppers around the current {badge-key}, with the semitone offset from the stored key shown in {typography.caption} {colors.steel}. State explicitly whether the change affects the view, the service or the arrangement.

**`chart-revision-notice`** — an `inline-notice` in the warning variant when a plan's pinned revision is behind the library, offering to review the newer revision. Never updates a published chart silently.

### Service plans

**`plan-item-row`** — 72px tabular time gutter in {typography.body-sm} {colors.steel}, then item title {typography.heading-4}, type chip, duration, and {badge-key} for songs. Bottom border {colors.hairline}, min-height 56px.

**`plan-section-header`** — background {colors.surface}, {typography.micro-uppercase} {colors.steel}, sticky within the plan while scrolling.

**`plan-item-handle`** — drag affordance for reordering, always backed by keyboard move controls and a "move to position" menu item. Dragging is never the only way to reorder.

**`assignment-row`** — person avatar, name, role, and a `badge-status` for their response. Pending rows expose **Accept** (`button-primary`) and **Decline** (`button-secondary`) at full width on mobile.

---

## Signature surfaces

### Stage mode

A full-screen blackcurrant canvas for playing from, on a phone or tablet in low light with no free hands.

- Background {colors.brand-blackcurrant}, text {colors.on-dark}, chords {colors.brand-plum-light}, section labels {colors.on-dark-muted}.
- Shell, sidebar and chrome are all gone. One translucent control cluster, bottom-right, with a 44px minimum touch target: previous, next, exit, text size.
- Type starts at {typography.stage-chord} and {typography.stage-lyric} and scales to 200%.
- Contrast floor is 7:1, not 4.5:1 — a dim platform is a worse viewing condition than a desk.
- No shadows, no animation beyond a 150ms page change, no auto-advance.
- Exiting returns to the same song in Services or the same result in Songs, per the shared navigation rules.

### Print

Charts and sets are printed weekly. Print is a supported output.

- Force {colors.canvas} background and {colors.ink} text; drop every tint, shadow and border except {colors.hairline} rules.
- Hide the shell, toolbars, search and all actions.
- Chords print in IBM Plex Mono 600 at {colors.ink} — **never a colour that greys out on a mono printer**.
- Keep a section and its first two lines together; never split a chord row from its lyric across a page.
- Repeat the song title, key and date in a running header on every page.
- A full set prints as one document with a page break between items.

### Marketing

- `hero-band` — background {colors.canvas-warm}, {typography.display-xl} headline in Fraunces {colors.ink}, {typography.body-lg} subtitle {colors.slate}, `button-primary` plus `button-secondary`. Warm and light, not a dark developer hero.
- `cta-band` — background {colors.brand-blackcurrant}, text {colors.on-dark}, {rounded.xl}, padding {spacing.section-lg}, with a `button-on-dark`. The single dark band on a marketing page.
- `footer-region` — background {colors.brand-blackcurrant}, padding {spacing.section} {spacing.xxl}, 4-column link grid, headings {typography.label} {colors.on-dark}, links {typography.body-sm} {colors.on-dark-muted}.

---

## Do's and don'ts

### Do
- Keep one `button-primary` per screen, in {colors.brand-plum}
- Use {colors.brand-plum-light} for anything branded on a dark surface — brand plum fails there at 2.0:1
- Reserve {rounded.full} for status pills and avatars
- Pair every status colour with a shape and a text label
- Keep app identity colours on chips and nav icons only
- Set body at 16px and keep {colors.steel} as the floor for meaningful text
- Name the church, the record and the consequence in destructive confirmations
- Give every drag interaction a keyboard and button equivalent
- Design the empty, no-match and error states alongside the populated one
- Test every screen at 200% zoom and with long French labels

### Don't
- Don't make buttons pills — a pill means status in Sundae
- Don't introduce a new accent colour; honey is the only warm highlight and the app palette is closed
- Don't use {colors.accent-honey} behind white text; it carries {colors.ink}
- Don't use {colors.muted} for anything a user needs to read
- Don't put a stark white page background behind the shell; the canvas is cream
- Don't treat stage mode as a dark-theme toggle — it has its own type scale and contrast floor
- Don't set prose in IBM Plex Mono, or chord symbols in Inter
- Don't rely on colour alone for a scheduling response
- Don't put the primary action in the list toolbar; it belongs in the header bar
- Don't let a chart colour fade out in print

---

## Responsive behaviour

Sundae is phone-first in practice: volunteers respond to requests and read charts on phones; coordinators plan on laptops.

| Name | Width | Key changes |
|---|---|---|
| Mobile | < 640px | Single column. Sidebar becomes a drawer. Rows become `card-record`. Page title at {typography.heading-2}. Hero 32px. |
| Tablet | 640 – 1023px | 2-up dashboard cards. Drawer nav persists. Tables scroll horizontally with a sticky first column. Hero 40px. |
| Desktop | 1024 – 1279px | 264px sidebar pinned. 3-up dashboard cards. Full tables. Hero 48px. |
| Wide | ≥ 1280px | 1120px content column centred, sidebar pinned. Full 56px hero. |

### Touch targets
- Minimum 44×44px for every control on touch viewports, including row actions and the chart toolbar
- Inputs 44px tall at every breakpoint
- Stage-mode controls 44px minimum with {spacing.sm} separation, positioned away from the screen edge where a thumb grips the device

### Collapsing
- **Sidebar** → drawer below 1024px; the church name stays visible in the header bar
- **Tables** → `card-record` lists below 640px, keeping the record name and one key detail
- **Service plan** → the time gutter moves inline above the item title on mobile
- **Assignment actions** → full-width stacked buttons below 640px
- **Dialogs** → bottom sheets below 640px, still focus-trapped and Escape-dismissible
- **Chart toolbar** → collapses to key, text size and an overflow menu

---

## Accessibility

Non-negotiable, because a volunteer cannot file a support ticket mid-service.

- WCAG 2.2 AA on day surfaces; 7:1 in stage mode.
- Visible focus on every interactive element: 2px {colors.brand-plum} ring at 2px offset, and {colors.brand-plum-light} on dark.
- Full keyboard operation. Escape closes drawers, dialogs and stage mode, returning focus to the trigger.
- Every drag interaction has a keyboard and single-pointer equivalent, so reordering a set never requires a drag.
- Colour is never the sole carrier of meaning.
- Live regions announce save results, search result counts and scheduling responses.
- Errors preserve input and move focus to the first invalid field.
- Layouts survive 200% zoom and 320px width without horizontal scrolling.
- Respect `prefers-reduced-motion`: transitions drop to 0ms, and nothing animates in stage mode.

### Motion

150ms `ease-out` for state changes, 200ms for drawers and dialogs, 0ms under `prefers-reduced-motion`. Motion confirms an action; it never entertains.

---

## Implementation

The tokens are implemented, not aspirational. They live in Tailwind v4 `@theme` in **`src/packages/ui-web/src/theme.css`**, which the web shell imports from `src/web/src/styles/global.css`. That file is the single source of truth for values; this document is the source of truth for *how to use them*. Change a value there, not here, and update the prose here when the reasoning changes.

Every token in this document is available as a utility class:

| Section | Utilities |
|---|---|
| Colors | `bg-brand-plum`, `text-ink`, `border-hairline`, `bg-canvas-warm`, `text-app-songs` … |
| Type scale | `text-heading-1`, `text-body-md`, `text-chart-lyric`, `text-micro-uppercase` … |
| Families | `font-display` (Fraunces), `font-sans` (Inter), `font-mono` (IBM Plex Mono) |
| Shapes | `rounded-xs` … `rounded-xl`, `rounded-full` |
| Elevation | `shadow-raised`, `shadow-card`, `shadow-floating`, `shadow-overlay` |

A size token cannot carry a family, so a page title is `font-display text-heading-1` and a chord is `font-mono text-chart-chord`.

### Fonts

Fraunces, Inter and IBM Plex Mono are loaded in `src/web/src/libs/Fonts.ts` via `next/font/google`, which **self-hosts the files at build time** — no runtime request reaches a font CDN, which matters for a product handling congregation data in the EU.

The theme does not load fonts itself; it names the custom property it expects for each family and the client defines it:

```css
--font-display: var(--font-fraunces), 'Fraunces', georgia, serif;
```

This is the same injection pattern `@sundae/core` uses for environment values: the package states the contract, the client supplies the platform-specific part. A second client (mobile, or a different web host) satisfies the same three variables however it loads fonts.

All three faces are SIL Open Font License, so they can be self-hosted and redistributed with a fork — which an AGPL project needs.

### Base layer

`theme.css` also sets what should never be opt-in: the cream page background, the 2px plum focus ring on every `:focus-visible` (switching to plum-light inside blackcurrant regions), tabular figures on `<time>` and `[data-numeric]`, and the `prefers-reduced-motion` reset.

### Where code belongs

The theme and accessible controls live in `@sundae/ui-web`; the shell owns navigation, routes, layout, church, permissions and locale; apps own data, translations, workflows and specialised controls; `@sundae/core` holds platform-neutral logic without React or the DOM. Apps consume utility classes and never redeclare the palette.

Controls take translated labels, values and callbacks — fetching and authorisation stay in the app or the shell. Extract shared behaviour on the second use, migrating both screens and testing in the browser.

`@sundae/ui-web` is CSS only today. The first control it gains also needs a `tsconfig.json`, a `check:types` entry in `mise.toml` and `transpilePackages` in `src/web/next.config.ts`.

---

## Iteration guide

1. Change one component at a time, and update its empty, error and read-only states with it.
2. Reference tokens by name in reviews and commits, not raw hex.
3. Run `mise run lint` and `mise run check:types` after edits.
4. Add variants as new named entries rather than extending one component with flags.
5. Default to {typography.body-md} and {colors.ink}; reach for a token only when there is a reason.
6. Verify any new colour-bearing pair against its background before merging.
7. Check each change in day mode, stage mode and print preview.
8. Keep {colors.brand-plum} as the only primary action colour.
9. Check the layout against long English and French labels before merging.
10. Test app and church switching end to end.
11. Update examples, screens and tests together, explaining any difference between apps.

## Known gaps

- Fraunces `SOFT` and `opsz` axis values are not yet fixed; pick them when the first marketing page is built.
- Icon set is not chosen. It needs a 20px/24px optical pair and a licence compatible with AGPL redistribution.
- Chart chord-to-syllable alignment on wrapped lines at 200% needs prototyping before the tokens are final; the chart scale may move.
- Check-Ins cherry and {colors.danger} are close in hue. Revisit when Check-Ins is built, and keep app colours off buttons until then.
- Data-visualisation palette (attendance, serving frequency) is undefined; it is out of scope until after v1.
- Email template tokens are not covered, though invitations and scheduling requests will need them.
