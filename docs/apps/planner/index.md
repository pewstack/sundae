# Planner

Use **Planner** to prepare a service, schedule volunteers, rehearse it and share the approved order with your church. One plan can cover several service times on the same day. Members can follow the order on a phone or print a copy for the lectern or sound desk.

::: info Pilot status
The web app is ready for the [four-service pilot](./roadmap.md#pilot). Field testing and the Planner 1.0 release are pending.
:::

## Set up your church

Ask the operator to [offer Planner](../../self-hosting.md) in this deployment. An administrator can then open **Organization → Churches**, select the church and choose **Enable Planner**. Under **Users**, give each participant access to that church. Return to the church settings, select the appropriate role, expand **Planner** and save the role after changing its permissions.

Under **Organization → Churches**, open your church, choose **Church time zone** and select **Save time zone**. This requires **Church settings → Write**. New churches start with the organization’s time zone, or UTC if none is set. Check this setting for existing churches. It sets today’s date for Overview and Music history and the default for new service types. Changing it leaves existing service types and schedules intact.

| Person | Church permissions |
| --- | --- |
| Reader | **Service plans → Read** opens service types and published plans. |
| Volunteer | **Service plans → Read** also opens **My schedule** for personal requests and unavailable dates. |
| Coordinator | Add **Volunteer scheduling → Write** to an editor to manage positions, assign members, send requests and see responses and conflicts. |
| Editor | **Service plans → Read and write** also opens drafts, service type editing and templates. |
| Publisher | Give an editor **Plan publishing → Write** to approve orders and change the status of published plans. |
| Musician | To open charts, also enable [Songs](../songs/index.md) and grant **Song library → Read**. Only people maintaining the library need write access there. |

Check the church in the header before editing or sharing. The same person can have different permissions in another church. Plan links require sign-in. Treat the [private calendar URL](#calendar) as a secret.

## Prepare Sunday

1. Open **Planner → Plans**. Choose **New service type** and enter a name such as Sunday worship, the usual start time and venue. Confirm the **Service time zone**. You can edit these defaults under **Service types**. Existing schedules keep their times and venues.
2. Choose **New plan**, select the date and add a title, theme, scripture and notes. Confirm the venue and time zone. Add service times, rehearsals and arrivals. Give each a label if helpful. For a Sunday service, a Wednesday rehearsal goes on the preceding Wednesday.
3. Choose **Save draft**. Other editors can now open it. Find a plan by service type under **Upcoming**, **Past** or **Archived**. On a phone, choose a plan and use **Back to plans** to return.
4. Choose **Edit order → Add item**. Use headings for sections of worship, a general item for a welcome or baptism, a scripture reading for a passage, or a song or unfilled song slot. Enter a person or role, duration in minutes or minutes and seconds, transition cue and any notes.
5. For a baptism at 11:30 only, clear 10:00 under **Include at**. Select each service time to check the start and finish. Only items in **Service** count toward the target length. **Before the service** counts back from the start. **After the service** begins at the finish.
6. Drag a title within its section or focus a move arrow and press Enter. Use the item’s options to repeat or remove it. Choose **Save order** when done. Applying an item edit alone leaves the order unsaved.

Times use the plan’s time zone even on a device elsewhere. To remove a service time, first reassign or remove items that occur only then. An item set to all times also appears at times you add later.

## Plan several weeks {#multi-week}

Open **Planner → Overview**. Choose **From**, **Through** and a service type, then **Apply filters**. The first visit shows four weeks from today in the church time zone. You can include past services and select up to 366 calendar days. The arrows move one whole period. **Compare with previous period** adds the preceding period of equal length with a label on each earlier service. Select a date and time to open its plan. On small screens the columns stack in date order.

![Planner Overview shows three Sundays with music ready and one volunteer still to confirm for each service.](./overview.png)

Readers see the latest publication for each visible plan. Editors see current drafts, including changes awaiting review. Archived plans are absent. A cancellation is marked on its own column. **Sermon series** and **Season** narrow the visible columns within these dates. The date and service filters determine the scope for workload, rotations and copying. All service times stay together on the plan’s local date, even if the church and service are in different time zones.

In **Edit plan**, enter a series, season, speaker and worship leader. These are text fields shared by all times on the plan. Use consistent names to group dates, including existing plans. Names entered here will appear on publication. Use volunteer positions to request and track a commitment separately.

- **Opening song** shows the first song slot in the service itself. An unfilled first slot stays missing even when the next song has a title. The scripture row shows the readings for that time, falling back to the plan’s scripture.
- **Music** counts selected songs, keys and unfilled slots across all sections for this time. **Incomplete** means no songs or at least one unfilled slot. **Draft** means every slot is filled but a key is missing. **Ready** means all selections have keys. This says nothing about rehearsal or publication. Manual songs count too. Chart counts appear only with Songs access.
- Only a coordinator sees coverage. Each required position counts once at each applicable service. Only a current member’s acceptance fills it. An assignment or outstanding request still needs confirmation.

### Create a series or season

1. Choose **Plan multiple services**. Start with service type defaults for a single time or choose a saved template for multiple times, rehearsals, an order and open positions.
2. Enter the first date, interval in weeks, and either the number of dates or an inclusive end date. Add the series and season. For a fortnightly series enter 2. A batch supports up to 52 dates within a year.
3. Choose **Review dates**. Check local times, venue and the time zone, then add a separate theme and scripture to each new week. An existing date of this service type is skipped, including cancelled and archived plans. Skips count toward the chosen number. If a scheduled local time falls in a daylight saving gap, adjust the source schedule or split the range. Repeated clock times follow PostgreSQL’s time zone rules.
4. Choose **Create drafts**. Review any template charts that became manual songs. Plans are independent after creation. Editing a week has no effect on the others. If the review is stale, review again before saving. Creation and rotation never publish orders or send requests.

### Copy part of an order

Include both dates in Overview, then choose **Copy selected items**. Select the source and destination, check the items you want and append them. The destination keeps its existing items and target length. Copies appear at the end of their respective sections in source order. The original, publications and assignments stay unchanged.

An all-times item stays all-times. Specific times require matching local clocks in the same time zone. A linked leader requires one matching position by name and service scope at the destination. Create that position first if necessary. A pinned item keeps the exact revision and key. If a pin is unavailable for reuse, a link is ambiguous, a version has changed or the order would exceed 200 items, nothing is appended. Resolve the mismatch or select fewer items.

### Rotate volunteers and review workload

As a coordinator, filter the dates and service type in Overview. **Volunteer workload** includes prior services in that range and lists active assignments, pending requests and acceptances separately. A person serving twice on one date has two assignments and one service day. Frequency is distinct service days divided by the number of weeks in the inclusive range, including partial weeks. Declines, lost access, archived plans and cancellations are excluded.

Choose **Rotate volunteers** after adding positions or creating plans from a staffed template. Pick the position and service time. An interval of 1 uses every matching upcoming plan, 2 uses every other one. Select people in turn order. The sequence repeats until the end of the range. Review each proposed date. Occupied or ambiguous positions keep their turn and are skipped, including declines and lost access. Reassign them individually if needed.

**Availability conflict** can refer to an arrival or rehearsal on a different day. Coordinators see the warning without the member’s list of dates. Overlaps include existing duties and proposed assignments in this church. Review the warnings with the volunteers. **Assign volunteers** saves unsent assignments only. Open each plan for any corrections and choose **Send request** when ready. Each rotation is a one-time batch. Later dates need a new review.

## Schedule volunteers {#scheduling}

A coordinator can staff an upcoming draft without publishing the order. The picker lists current church members with **Service plans → Read**, including administrators with inherited access. It shows account names only. Check with an administrator if a name is missing or ambiguous. People and Songs are optional.

1. Open a draft. Under **Volunteers**, enter a position such as *Keys*, choose all services or one start time and select **Add position**. Add one position per person needed. A position includes every rehearsal and arrival on this plan. Requests stay active until the last applicable duty ends, even if a rehearsal falls after the service date.
2. Select a member and choose **Assign**. Check any conflicts before choosing **Send request**. Assignment alone leaves the request unsent. Sending puts it in the volunteer’s **My schedule** immediately, even when email is unavailable.
3. Refresh the plan to see replies. Use **Send reminder** on a pending request. A reminder updates the volunteer’s inbox. After a reminder, wait 24 hours before sending another. There are no automatic reminders.
4. Open **Unfilled positions** to review upcoming services in this church. This includes unsent, pending, declined and lost-access assignments until someone accepts. Select a row to open the plan. To cover a decline, select another member, choose **Replace volunteer**, then send a new request. The old request disappears and can no longer be answered.
5. To release someone, choose **No volunteer → Clear assignment**. Clear pending and accepted assignments before changing dates, times, lengths or venue. Once all duties for the position end or the service is cancelled, choose **Clear assignment** directly in the draft. Clearing a request does not reinstate a cancelled service. Tell volunteers directly about withdrawals or cancellations. Reassign and request fresh replies after a change. Cancelled services remain marked in **My schedule** and cannot receive replies. Archiving hides requests. Restoring or reinstating a plan can reopen requests.

### Answer on a phone

Open **Planner → My schedule** in the right church. Read the position, local times, venue and any warnings. Choose **Accept** or **Decline** once. If your answer changes, contact the coordinator. Only the assigned account can answer. A request leaves the unpublished title, theme, labels, order, notes, charts and other volunteers private. **View published plan** opens the latest approved copy, which may have different times. Check with the coordinator if they disagree.

Under **Unavailable dates**, add each full day you cannot serve. Use the remove button beside a date when you become available again. Dates apply in each plan’s time zone. Coordinators see conflict flags on assigned positions. Your list of dates stays private. Adding a date does not decline an assignment.

Conflicts are warnings. Planner compares assignments in the same church, including rehearsals and arrivals on other dates. Coordinators see conflicts before sending. If a warning changes while the plan is open, refresh the plan and review the current warnings before sending. Volunteers see conflicts between requests they have received. Declined, cancelled and archived assignments do not count. An event ending as the next starts is fine. Set **Length (min)** on each time in **Edit plan**. The defaults are 60 minutes for services and rehearsals and 15 for arrivals. The order’s target and item durations are separate.

### Subscribe to your private calendar {#calendar}

1. In **My schedule** choose **Create private link** and copy the URL immediately. In a trusted calendar client choose the option to subscribe by URL. Importing a downloaded file gives a single snapshot. Refresh timing depends on the client.
2. Check the calendar for your accepted services and rehearsals in **this church**. Events include the position, venue, time and length. A shared rehearsal appears once for multiple accepted positions. Events use UTC and display in the calendar’s time zone. The feed omits arrivals, unconfirmed requests, other people, unavailable dates, plan titles, labels, orders, notes and charts. Ended, withdrawn, cancelled and archived events disappear on refresh.
3. Treat the URL like a password. Anyone who has it, including a calendar provider, can read this limited feed without signing in. Keep it out of group calendars, chat, logs, screenshots and reports. The server stores only a hash and cannot display a lost link again.
4. **Replace private link** immediately disables the old URL. Update every subscribed device. **Revoke link** disables the feed. Also remove the subscription from each client, which may retain cached events. Loss of access suspends refreshes. Removing and recreating membership invalidates the old subscription. If the URL may have leaked, revoke it even if Planner will be temporarily disabled.

**Operator setup.** Apply migration `0006_planner_multi_week` with the full migration history. Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS origin at build and runtime. Allow calendar clients to reach `GET /api/planner/calendar.ics` with its query string intact through the reverse proxy. Exclude this route from caching, redirects to sign-in, access logs, request recording and analytics. Never log query strings. The app checks the deployment offer, church activation, original membership and current read permission on every refresh. Invalid and revoked links return 404. A valid subscription with no current commitments returns an empty calendar. Both responses are private and non-cacheable. No email integration, People installation or scheduled job is required.

### Email and recovery

You can always respond in **My schedule** without verifying an email address. When email is configured and your address is unverified, choose **Send verification email** in **My schedule** and open the link in your inbox. The link expires in one hour. If it expires, reload **My schedule** to request a new one. Signing up and signing in do not send verification emails.

Planner checks the current account address before each request, retry and reminder. Verification enables future email notifications across your account. Earlier requests stay in the app. If you change your address, verify the new one to receive email again.

**Operator setup.** Apply migration `0008_planner_delivery_retry` after the earlier migrations before deploying this version. It records when a retry starts so delayed email results cannot overwrite a newer attempt.

[Configure email](../../self-hosting.md#email) for optional delivery. The message uses the coordinator’s interface language and links to **My schedule**. It contains no plan details or sign-in token. The member must sign in and still have access. Removing membership closes access to old requests, even after rejoining. Disabling Planner also closes the pages and actions.

| Latest delivery | What to do |
| --- | --- |
| In app only · Email address unverified | Ask the volunteer to check **My schedule**. If email is configured, they can verify their address there. |
| In app only · Email not configured | Ask volunteers to check **My schedule**. |
| Accepted by email provider | The provider accepted the message. Only a reply confirms participation. |
| Email failed | The request is still in the app. **Retry email** reuses the same delivery key for up to 23 hours. For an interrupted send, refresh after two minutes. After 24 hours you can send a separate reminder if the request is still pending. Check the provider log first when delivery is uncertain. |

### Link an order item to a position

Under **Edit order**, edit the item and select **Leader position**. Choosing a position for one service limits the item to that time. A linked item shows the position until someone accepts, then shows the accepted leader’s name. Review the name before publication. Later replacements change the draft only. Republish to update the member copy. Switch back to **Enter a person or role** to unlink before removing a position.

**Copy plan** and **Save as template** preserve required positions, their service times and item links. Each new draft starts with open positions. Assignments, responses and delivery records stay behind. No requests are sent. Review any manually typed names in free text.

## Rehearse with or without Songs

Without Songs, enter the song title and key yourself. **Music** and **Stage mode** still show the order, keys and cues. A manual entry has no chart.

With Songs access, choose **Edit order → Add from library**. Search by title or lyrics and choose an arrangement. You can also use **Add to plan** in Songs for one of the next 20 available plans. **Import collection** appends a copy to every service time. Import once, since importing again appends another set. Later collection edits leave this plan alone.

- Edit each appearance separately. Repeat a song to play it first in G and later in D. Check the preview and choose **Apply changes → Save order**.
- A library edit leaves the rehearsed version in place. To adopt a revision, select it under **Arrangement and version**, review the preview, choose **Use this version**, apply and save the order. Republish to update members.
- Select your service time and open **Music**. Check the arrangement, revision and sounding key. Capo is personal to that appearance. Chord visibility and text size follow your account in this church. They do not change another player’s part.
- In **Stage mode**, use Left and Right for items, including spoken cues. Up and Down move between chart sections. Page Up and Page Down scroll. Escape returns to Music.
- Archiving a library song keeps its chosen revision playable in the existing plan for musicians with access. Losing Songs access hides charts while retaining titles, keys and the order. A copy or template can turn unavailable charts into manual songs. Check them before rehearsal.

## Prepare a song for this service {#sequence}

In **Edit order**, open one appearance of a library song. Under **Section order**, select the chart sections in performance order. For example, choose verse, chorus, verse and chorus twice. The first selection starts a custom sequence. **Undo last section** removes one entry and **Restore chart order** returns to the source. Check the preview and save both the item and the order.

- **Transition to next song** is a cue on the outgoing song. It follows that appearance through moves and repeats. Review it when changing the order or limiting the next item to one service. Use the existing **Transition cue** for an entrance. Both cues work for manual songs.
- **Reference recording** and **Rehearsal resource** each take one HTTPS link for this appearance. Open them from the order or Music. Check the displayed host and the provider’s sharing permissions. Sundae never fetches or embeds the content. A link may itself grant access. Avoid secret URLs and check the printed copy before distributing it.
- Rehearsal and Stage follow the saved sequence, including repeats. The printed order shows section numbers from the original chart. A custom sequence can have up to 64 entries and 200,000 characters of rendered section text. Changing the pinned revision in the editor resets the sequence and links. Review them before republishing.
- The library and other appearances keep their own arrangements. Copies and templates preserve sequence and links when the chart remains available. A manual fallback omits both. Readers need Songs access to see the sequence, links and chart. The title, key and transition remain in the order.

### Recall a leader’s key

Coordinators can pick a church account under **Song leader**. This credits the leader without sending a volunteer request. An accepted **Leader position** also identifies a leader. For an exact match to the same member and arrangement, Planner shows the last confirmed key and date when that key differs and the mode still matches. Choose **Use** to change this appearance or **Keep** to dismiss the suggestion. Save the order and publish when ready.

A new revision of the same arrangement retains its history. A different arrangement, free-text name, unaccepted position or skipped song provides no match. Copies and templates clear account links and their names. Recheck manually typed names, which carry over as text. Personal capo settings and changes in Songs never confirm a performance.

## Mark a service completed {#completion}

Completion is optional. An editor with **Plan publishing → Write** opens **View published plan** once a service time has started. Refresh if the plan was already open. The publisher also needs Songs access if the published order or the saved report for that time contains library songs. A manual order can be confirmed without Songs.

1. Choose **Mark service completed** beside the correct time. Check the published songs for that time, including repeats. Mark each omitted appearance **Skipped**.
2. Correct keys and leaders. Coordinators can select current accounts. Use **Add from library** for any extra songs or **Add unlisted song** for a manual entry. A typed title or name never links to a library song or member by spelling alone.
3. Choose **Confirm performances**. All unskipped rows on this report are confirmed. Repeat separately for any other service times. Until confirmation, passing a start time only moves an appearance from upcoming to scheduled.
4. To fix a report, choose **Correct completed service**. Save the corrected list, or use **Undo completion** and confirm removal to withdraw the whole report for that time. A stale correction is rejected. Refresh and review the latest report before editing again.

The report replaces the previous confirmation for that time. The published order, drafts and source charts stay unchanged. A later publication leaves the report as recorded. Undo completion before publishing a change to the completed date, time or time zone. Restore an archived plan or reinstate a cancellation to correct the report. Copies and templates never include confirmations.

## Read music history {#music-history}

Enable both apps and grant **Service plans → Read and write** and **Song library → Read**. Open **Planner → Music history**, the **Music history** button on a library chart in Songs, or the same button while editing a pinned song. Review published appearances across revisions and arrangements in this church. When there is more than one arrangement, use **Arrangement** to narrow the counts and dates to one arrangement across its revisions. Expand **Past appearances, keys and leaders** for the date, service time, arrangement, key, leader and evidence. Use the service link in Planner to open the approved order.

| Measure | Evidence |
| --- | --- |
| Last scheduled and scheduled count | Each appearance in the latest approved order after its start, including skipped songs. Each repeat and service time counts separately. |
| Last performed and performed count | Only confirmed, unskipped appearances, including songs added on the day. Planned and actual keys can differ. |
| Upcoming | Published appearances whose service starts are still ahead. |
| Newly introduced | First recorded performance falls in the displayed 90 days. |
| Out of rotation | At least one confirmed performance, all before the displayed 90 days. |

Counts use the service date and the displayed inclusive range ending today in the church time zone. Last dates cover the available history. Missing confirmations can make rotation incomplete. Drafts, cancelled plans, unlisted songs and archived library songs are excluded. Archiving a completed plan keeps the evidence for confirmed times without linking to the archived plan. This view does not measure licensing, streaming or recording usage.

**Operator setup.** Apply migration `0007_planner_music` after the earlier migrations. Existing publications supply scheduled evidence immediately. No existing service is marked completed automatically. There is no background job, media storage or external music API to configure.

## Approve, share and print

**All plan and item notes become visible to readers when published**, including technical and music notes. Keep confidential information elsewhere.

If a draft adds, changes or removes a song’s section order, reference recording or rehearsal resource, a publisher with Songs access must review and publish it. Other changes can still be published without Songs access.

1. Choose **Member preview**. Review the changes, all times and the order for each service. Choose **Back to draft** to correct it, or **Publish plan** and confirm. Check the publisher and time.
2. Choose **Share plan** and copy the link or the summary and link. If clipboard access is unavailable, copy the selected text manually. Share it yourself with authorized members. Publishing alone sends no notifications.
3. Choose **Print full order** from the published view. Check the date, status, time zone and page breaks in print preview. The printout includes all service times, even from the Music tab. For each item the time before the arrow identifies the service and the time after it gives the item start. Print individual charts in [Songs](../songs/index.md#read-or-print-your-part).
4. After rehearsal choose **Open draft**, change the key and save. **View published plan** still shows the previous order. Review the change under **Member preview** and choose **Republish plan**. The same member link now opens the new version. Tell players to refresh, check **Latest changes** and replace outdated paper copies. An open Stage chart stays on the rehearsed version until refreshed.

## Reuse or withdraw a plan

Use **More actions** beside the plan title.

- **Copy plan** makes a separate draft, including plan notes, on a different date. Rehearsals and arrivals move with it. Local times stay the same across daylight saving changes. If a clock change skips a time, choose a valid time or date.
- **Save as template** keeps the service type, venue, time zone, schedule, order and item notes. It omits the date, title, series, season, theme, speaker, worship leader, scripture and plan notes. Under **Templates**, choose **Use template** and a date. Editing the new draft leaves the original and the template intact.
- **Cancel service** marks the member copy cancelled immediately while keeping pending edits private. **Reinstate service** reverses this. **Archive plan** disables the member link. Under **Archived**, choose **Restore plan** to reopen the last publication. Review the status before directing members back.

## Recover work and understand limits

- **Newer version or failed save.** Keep the editor open. Copy out your changes, then check the saved plan in another tab. Close the editor, refresh and reapply only missing changes. Planner has no automatic draft recovery for unsaved edits.
- **Wrong publication.** Correct the draft, review it and republish. Planner keeps the current draft and latest publication. It has no publication history to roll back. Ask the operator about [database recovery](../../self-hosting.md#restore) for lost records.
- **Unavailable plan or chart.** Check the account, church, membership, enabled apps and role permissions. Ask the publisher whether the plan is published or archived. Refresh after access changes. An open tab rechecks access periodically and on focus. A printed copy cannot be revoked.
- **Connection problems.** Saving, loading charts and verifying access require a connection. Bring an up-to-date authorized printout if connectivity is uncertain.
- **Scope.** A plan supports 48 schedule entries, 100 positions and 200 order items. Scheduling covers accounts in this church. Cross-church conflict detection and contacts without logins are outside this release.

See the [Planner roadmap and release checks](./roadmap.md) for what remains before release.
