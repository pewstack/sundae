# Planner

Use **Services** to [find a service](#find-a-plan) and **Compare weeks** to [compare plans](#multi-week). Open a plan to [prepare the order](#prepare-sunday), [schedule volunteers](#scheduling), [rehearse](#rehearse-with-or-without-songs), [publish and print](#approve-share-and-print) or [run a service with Live](#live). Volunteers [answer requests in My schedule](#answer-a-request-and-set-availability).

::: info Pilot status
The web app is ready for the [four-service pilot](./roadmap.md#pilot). Field testing and the Planner 1.0 release are pending.
:::

## Set up your church

Ask the operator to [offer Planner](../../self-hosting.md). An administrator can then enable **Planner** under **Organization → Churches** and give people church access under **Users**. In the church’s **Roles & permissions**, select a role, expand **Planner**, set permissions and choose **Save role**.

Start with **Service plans → Read** for every Planner role. This lets members view published plans, print orders, answer requests and manage their own availability and calendar. Add **Drafts → Read** only for people who may see unpublished notes, times, orders and archived plans. They can preview changes without being able to edit or publish.

| To let someone… | Add these permissions |
| --- | --- |
| Edit an existing plan’s details, notes and times | **Drafts → Read and Write** |
| Read and edit private coordinator notes | **Drafts → Read** and **Private coordinator notes → Write** |
| Create, copy or repeat plans, including from templates | **Drafts → Read** and **Plan creation → Write** |
| Edit the order, copy items across weeks or add songs | **Drafts → Read** and **Order of service → Write** |
| Manage the private [media library](#media) | **Drafts → Read** and **Media library → Write**. Add edit permission for each attachment destination. |
| Save shared templates | **Drafts → Read** and **Plan templates → Write** |
| Set service types and defaults | **Drafts → Read** and **Service types → Write** |
| Review and publish a plan | **Drafts → Read** and **Plan publishing → Write** |
| Cancel, reinstate, archive or restore a plan | **Drafts → Read** and **Plan status → Write**. Published plans also require **Plan publishing → Write**. |
| See team assignments, conflicts, openings and workload | **Drafts → Read** and **Volunteer scheduling → Read** |
| See backstage cues, reply and review actual times | **Live production → Read** |
| Direct a service and take over from another device | **Live production → Read and Write** |
| Record or correct performances on a published plan | **Service reports → Write** |
| Review scheduled and performed songs, keys and leaders | **Music history → Read** and **Song library → Read** |

With **Drafts → Read** and **Volunteer scheduling → Read**, choose which team duties to delegate. **Volunteer positions → Write** lets someone add, regroup and remove positions and set team and position call times. **Volunteer scheduling → Write** lets them assign, clear and rotate volunteers and adjust an individual’s attendance. **Volunteer requests → Write** lets them send requests, reminders and retries. Grant just the last of these three to someone who follows up on assignments made by another coordinator.

For narrower scheduling access, start with the same three read permissions. Give **Assignments for teams you lead → Write** for assigning, adjusting attendance, clearing and rotating, or **Requests for teams you lead → Write** for sending, reminding and retrying. Each applies only to linked positions on teams the person actively leads. A delegate with only these scheduling grants sees staffing for the teams they actively lead. They can see draft dates and details. Their team duties do not unlock the draft order, private notes or other teams’ assignments. Leave church-wide scheduling and editorial grants unchecked for a team delegate.

**Ministry teams → Write** allows someone with those read permissions to manage all the church’s rosters, leaders, roles and service links. Reserve it for trusted managers who can choose leaders, including themselves. Marking someone as a leader grants no Planner permissions by itself.

[Songs](../songs/index.md) has its own permissions. Musicians who need charts and rehearsal links need **Song library → Read**. Adding library music to plans also requires order editing access.

Church admins and organization owners and admins have all permissions. Review each role if you want to narrow its access.

Check the church in the header before editing or sharing. Permissions can differ by church. Member links require sign-in. Keep your [private calendar URL](#calendar) secret.

Under **Organization → Churches**, check **Church time zone** and choose **Save time zone** (requires **Church settings → Write**). New churches start with the organization’s time zone or UTC. This sets today in Services, Compare weeks and Music history and the default for new service types. Existing schedules keep their time zones.

## Limit plan access

Church administrators and organization owners and administrators can open **Service types → Plan access**. Choose a Planner member. Clear **All service types**, select one or more types and choose **Save access**. A Sunday coordinator with draft, creation, order and publication permissions can now create, edit and publish Sunday plans. Add another type to cover that service too. These limits narrow the current church role and stay with the account in this church. Administrators always have full access.

- The selection applies to Services, Compare weeks, search, templates, scheduling, reports, Songs destinations and history, Live, file links and calendars. Moving an existing plan requires access to both types. During a move, have someone with access to both the draft and published types republish the order.
- Restricted coordinators can edit permitted types with the existing service type grant. Creating types, managing the shared media library and maintaining the church team directory require unrestricted access. Team-wide communication rules require access to every service type linked to that team. Use plan requests for a particular service instead.
- Choose **Assigned plans only** for a volunteer. This suspends draft, management, backstage, signup and reporting privileges. A pending or accepted request opens an active published plan when at least one assigned service is also on the approved timetable. Linked positions require active membership, qualification and a current service link. An unsent assignment, a declined invitation or a substitute offer gives no order access. Volunteers still receive personal scheduling details before publication and can answer requests. Their existing commitments remain in My schedule and accepted duties in their calendar within the selected service types.
- To restore the church role, select **All service types**, clear **Assigned plans only** and save. Changing access does not cancel duties or recall downloads and paper copies.

## Categorized notes

1. As an administrator, open **Service types → Note categories**, choose **New category**, give it a name and select plans, order items or both. Save up to 100 categories. Select an existing category to rename or archive it. Existing notes retain their labels and audience. Restore the category to use it again.
2. On a saved draft, choose **Add note** above the order or under an item. Select a category, choose **Visible to**, enter the note and save. The plan editor manages plan notes and the order editor manages item notes. Use **Edit note** to change or remove one. Removing an item also removes its notes from the draft.
3. **All plan readers** shares the note when published. A team note goes to active members of that team while it is linked to the service type. Each reader still needs plan access. Editors responsible for that note and publishers can review it in the draft. Removing someone from the team withdraws that team’s notes from their next read, including on an existing member link.
4. **Private to coordinators** requires the private notes permission. These notes stay in the draft, outside member preview, publication, printouts, Live and messages. Private-only changes need no republication. Republish other note changes to update the approved copy.
5. The original notes, music, technical and transition fields still go to all readers on publication. Keep sensitive information in categorized notes. Categorized notes stay with their original plan and item. Copies, repeats and templates omit them.

## Find a plan

1. In **Services**, choose **Agenda** for a list or **Calendar** to browse by day. In either view, use **Plan dates** to select **Upcoming**, **Past** or, with draft read access, **Archived**. Filter by **Service type** or enter a **Title or series** and press Enter. In **Agenda**, choose **Search plans** to reveal the search field. If nothing matches, choose **Clear filters**.
2. In **Calendar**, expand a service type to see its plans or select a marked day for an agenda of service starts, rehearsals, arrivals, setup and teardown across all results. Each event appears on its local date. An empty day leaves the list available. On a phone, use the date button, then choose an event or **Show plans**.
3. Open a row or choose an agenda service to select its start time. The date arrows move between plans of the same type. Toggle **Plan information** for times, notes, details, resources and, for coordinators, team counts.

**By keyboard**, Tab to the calendar. Left and Right move by day, Up and Down by week. Home and End jump to the first and last day of the week. Page Up and Page Down move by month, or by year with Shift.

On desktop, press Enter on a marked day to focus the first matching plan, even on a later page. Press Enter again to open it. Focus moves to **Services** (**Back to services**). Use it to restore your filters, month, groups, scroll position and row focus. On a tab, Left and Right move between tabs. With unsaved edits, press Enter to switch.

Search text, series and season stay out of shared links. Back restores recent filters from an encrypted cookie for your current session and church. Older filters drop out as the cookie fills.

## Prepare Sunday

1. In **Services**, choose **New service type** for your first service. Enter the name, usual start, venue and **Service time zone**. Change defaults later under **Service types**.
2. Choose **New plan → One date** or use the plus beside a service type in **Calendar**. Under **Start from**, choose **Blank plan** for the service type’s defaults, **Previous plan** or **Template**. Check the service date and add an optional title.
3. Expand **More details and schedule** to check the venue and time zone. Add services, rehearsals, arrivals, setup and teardown with lengths and optional labels. Keep at least one service on the plan date. Use **Start date** to put another service on Saturday evening or Monday morning. Two days can have the same start time. All dates move with the plan. A signed day offset in a picker or template is relative to the plan date.
4. Add the series, season, theme, scripture, speaker, worship leader and notes you want at every time. Typing a name sends no request. Choose **Create draft** to share the plan with people who have draft access. For later changes, choose **More actions → Edit plan**, then **Save draft**.

### Build the order

On **Order**, select a title or choose **Add item** for a heading, general item, scripture reading, song or unfilled song slot. Set the section, duration in minutes or minutes and seconds (such as `3:30`), leader and entrance cue. **More options** holds notes, [music placement](#place-songs-and-find-gaps) and rehearsal links. Expand **Notes** on a row for cues and details.

Under **Include at**, keep **All service times, including future times** for shared items. Choosing individual times limits the item to those starts, even if you select every current time.

Choose **Save changes** once. Wait for **Changes saved to draft** before the next edit. A key change affects only that appearance in the draft. Repeats and the approved order keep their keys.

- Drag a title within its section or focus it and press Alt+Up or Alt+Down. Planner announces the new position and returns focus to the moved item. To cross sections, edit **Section**.
- The row’s options also offer moves, **Repeat item** and **Remove item**. Each move, repeat or confirmed removal saves immediately to the draft. Focus follows the repeat or moves to a neighboring item after removal.
- Use **Order columns** to show or hide length, key and leader. Use **Edit target length** to set a goal in minutes, or clear the field to remove it. Choose **Save changes**.

### Compare service times

Each item appears once. Read down a start-time column or use **Service time** when only one column fits or there are more than four times. A dash means the item is excluded at that time. Select a column heading to carry that time into Music.

For example, start with two 50-minute services at 09:00 and 11:00. Add an eight-minute baptism after 42 minutes and clear **09:00** under **Include at**. Check **Estimated finish** before saving.

| Order | 09:00 | 11:00 |
| --- | --- | --- |
| Baptism | — | 11:42 |
| Closing song | 09:42 | 11:50 |
| End of service | 09:50 | 11:58 |

**Before the service** counts back from the start. Only **Service** contributes to the total and time over or under target. **After the service** starts at the finish. Times use the plan’s time zone, with dates shown when the order crosses midnight.

### Close an edit or recover a conflict

Tab to a title and press Enter. On desktop, focus moves to the editor heading. Shift+Tab leads back to the order. On a phone, focus stays inside the full-screen editor. Saving or closing restores the information panel and returns focus to the title or starting control.

- If you press Escape, choose **Cancel**, switch items or leave with unsaved edits, choose **Keep editing** or **Discard changes**. Earlier saves stay intact.
- If saving fails, keep the editor open to preserve your entries. Validation moves focus to the first invalid field. Reconnect if needed. Reloading can lose unsaved work.
- If someone saved first, choose **Review latest draft**. Compare their values with yours. **Reapply changes** keeps your values where edits conflict. If they removed the item, use **Add as a new item** to recreate it. Neither action saves yet.
- Check the chart version, key and times before choosing **Save changes**. If someone changed the pinned chart and you lack Songs access, Planner keeps the latest chart and key alongside your other edits. You can still choose a different key.
- If another editor archived the plan, your unsaved order edit stays in the open tab while you retain access. Choose **Restore plan** if available, or ask someone with permission to restore it and choose **Refresh** in the editor. Review and reapply your changes before saving.

## Share files and backing tracks {#media}

Open **Services → Media library** to upload a file or search by title or filename. Each church has its own library. **Rename asset** changes the private title for all versions. **Upload new version** adds a separate file. Earlier drafts, templates and publications keep their original versions.

- On **Service types**, choose **Attach recurring file** for a production guide or other resource used at every service of that type. Requires service type editing.
- In a draft, choose **Attach to plan** for that date’s slides or run sheet. Requires draft writing.
- On a saved order item, choose **Attach to item** for a clip, cue sheet or backing track. Requires order editing.

Choose **All plan readers** or restrict the file to a position before selecting **Attach file**. A recurring file can use a linked ministry role across plans. A plan or item file can use a particular place on that plan. Use **Change attachment** to choose a different version or audience, or **Detach** to remove the link. Review each plan and publish it to share the changes, including changes to recurring files. Library managers can access all versions. Publishers can review the files on active drafts without browsing the library.

Members open the published plan. Volunteers can follow **Open published order** from **My schedule**. Position files require a pending or accepted request for a matching service and current membership. Team positions also require an active, qualified volunteer and a linked team. Clearing or declining an assignment, cancelling or archiving a service, or withdrawing a file on republication removes that route to access. A version shared in another active publication remains available to its audience there. Restrict every use of a private file. Existing downloads stay on the recipient’s device.

**Preview file** opens PDFs, images, audio and video when supported by the browser. Choose **Download** for other codecs, slides and production documents. The limit is 256 MiB per file. Examples include PDF, JPEG, PNG, GIF, WebP, MP3, AAC, WAV, FLAC, M4A, MP4, MOV, WebM, PowerPoint, Keynote, ProPresenter, Word, spreadsheets, text and ZIP archives. Only upload files you have permission to share.

Plan copies, templates and repeated plans keep file versions and remap item and position links. **Compare weeks** copies the selected items’ files with them. A missing or ambiguous position prevents the copy. Removing an item removes its draft links. Detach position files before deleting that position. **Delete version** permanently removes an unused version, including its library entry if it was the last version. Any reference from a service type, draft, template or publication protects the file, including references in archived plans.

## Approve, share and print

People with draft read access see **Draft** before first publication, **Published** when the draft matches the approved copy and **Unpublished changes** when they differ. People without draft access always see the latest publication. Cancellation and staffing counts are separate.

::: warning Check who can see each note
Everyone who can open the published plan sees the order, times and original plan and item notes, including music, technical and transition notes. They also see [categorized notes](#categorized-notes) marked **All plan readers**. Only active members of a linked team see that team’s notes. Notes marked **Private to coordinators** stay in the draft. Charts require Songs access.
:::

1. Choose **Member preview**. Focus moves to **Review changes**. Check all times, cues, linked leaders and keys. Preview and the member copy omit Teams. Choose **Back to draft** to correct anything.
2. A publisher chooses **Publish plan** or **Republish plan**. Before confirming, select **Notify invited and confirmed volunteers** if you want to send a notice. Notifications are off by default. Adding, changing or removing a section sequence or rehearsal link requires Songs access to publish. If the plan or a leader changed during review, refresh and review again.
3. Check the publisher and time. Select a service time, then **Share plan → Copy link** or **Copy summary and link**. If needed, copy the selected text manually. Share only with authorized members.
4. After rehearsal, choose **Open draft**, change a song from D to E and save. **More actions → View published plan** still shows D. Return to the draft, review **Member preview**, then confirm **Republish plan**. The same link now shows E. Ask players to refresh open charts, read **Latest changes** and replace old printouts.

For an approved paper copy, open the published plan. From **Order** or **Music**, choose **Print full order**. Check the date, time zone, publication details and page breaks in A4 or Letter preview.

When team notes are visible, **Print for** defaults to **All plan readers**. Select one team to include its notes alongside shared notes, or **Me and all my teams** for all team notes you can see. Check the recipient before distributing paper copies.

Every time prints, with one row per item, leaders, keys, cues and notes, even with columns hidden. For more than four times, read each line as service start → item start. Controls and private scheduling details stay off the page. Print individual charts in [Songs](../songs/index.md#read-or-print-your-part).

## Run a service with Live {#live}

Open a plan from **Services** or **Compare weeks**, choose **Live** and check **Published service time**. Even from a draft, Live uses the approved times and order. Each start runs independently. Arrivals, rehearsals, setup and teardown are excluded. Headings are labels, so the director advances through the other items in their before, service and after sections.

1. Publish the order and check the first two items. For a practice run, use a separate plan. Each published service time has one run and ending it is final.
2. On each display, sign in and open **Live** for the same start. Open **Confidence monitor** for the platform or **Backstage monitor** for the crew. Each opens in its own tab. Choose **Full screen** if supported. Check the screen before projecting it.
3. On the director’s device, choose **Start service** when the first item begins. **Next item** advances, **Previous item** goes back and the arrow beside an item jumps to it. A forward jump marks intervening unvisited items as skipped. **Skip item** marks the current item skipped and advances. Skipping the final item asks for confirmation and ends the run.
4. **Pause** stops timing. You can still select another item. Choose **Resume** to count time again. Reaching zero shows overtime and leaves the director in control. Estimated finish uses the current time in the service time zone and the remaining planned time, including after-service items.
5. Use **Send backstage cue** to highlight an instruction for the current item. The crew can **Reply backstage** in Live. The most recent 30 messages are kept for the run. Anyone with backstage access in this church can see them during the run. Keep sensitive information elsewhere.
6. Confirm **End service**. In **Timing review**, compare planned and actual durations, skipped items and items never reached. Actual time includes every visit and excludes pauses. Use [service reports](#completion) separately to confirm which songs were performed.

**Choose the right screen.** All plan readers can follow the current and next titles and timing on the confidence monitor. It receives no messages, item notes or cues. The backstage monitor adds entrance cues, technical notes, transitions and production communication. The plan itself can contain published notes. Project only the dedicated confidence monitor. [Stage mode](#rehearse-with-or-without-songs) still lets musicians page through their own charts independently.

**Reconnect or hand over.** The server keeps time if a device drops offline. Visible screens normally update about every two seconds. A late arrival joins at the current item. A disconnected screen hides the last state and reconnects automatically. After a reload or to switch directors, choose **Take control** and confirm. The previous controller becomes a follower. If another command won, check the current item before acting again. Keep a printed order available for network outages.

**Changes during a service.** Starting freezes that time’s published order, including its durations and cues. A later publication changes unstarted services. Publishing a moved or removed start closes its original run. Backstage users can select its earlier **Timing review** in the time list. Cancelling or archiving a plan closes active runs and hides Live until the plan is reinstated or restored. Returning to the same start preserves the finished review.

## Schedule volunteers {#scheduling}

A coordinator can staff a draft before publication. Open **Teams**, or select a team in **Plan information** to focus that group across all times. **Filter by service time** narrows the board to a service or call. Each position counts once across the plan and once at each time it covers. **Plan information → Times** shows confirmed and required positions by time. Select a count to open the roster for that start or call. Only coordinators see these counts.

### Ministry teams

1. Open **Planner → Ministry teams → New team**. Name the team, select one or more service types and choose **Save changes**. You can also prepare a team before linking it to any services.
2. Choose **Add position**. For example, give *Vocals* a **Default number needed** of 2. New plans for each linked type start with two separate open places across all service times. Each counts toward coverage. Keep the combined defaults within the plan limit of 100.
3. Choose **Add member**. Pick a church account with Planner read access and select each position they can fill. Check **Team leader** for each person who coordinates this team. A leader can coordinate without filling a position.
4. To pause a member, edit their entry and clear **Active member**. They keep their qualifications but drop out of candidate lists and lose delegated scheduling access. Removing a church or organization membership removes its team entries. Add returning members explicitly.

Changing defaults or names leaves existing plans and templates intact. Unlinking a service type stops new assignments, requests and acceptances for that team on that type. Likewise, an inactive or no longer qualified volunteer can still decline a pending request. Accepted assignments stay on the schedule and count toward coverage while the account retains access. Review these commitments with the volunteer and clear or replace them as needed. Restore any missing service links before reusing a template or copying a plan, or remove the affected positions from the source plan.

### Choose who attends each call

1. In **Edit plan**, set **Who attends by default** for each rehearsal, arrival, setup or teardown. Rehearsals and arrivals start with everyone scheduled. Setup and teardown start with only the people selected in **Teams**.
2. In **Teams**, open a linked position and expand **Call times for** its ministry team. Choose **Attending** or **Not attending** for each exception and **Save times**. These defaults also apply to places added to this team on this plan later.
3. In **Position times**, choose the service starts and adjust calls for that place. For example, invite the entire band to rehearsal and only the drummer to setup.
4. After assigning someone, use **Volunteer attendance** for an individual exception. Save and review any warnings before sending. Replacing or clearing the volunteer removes these exceptions.

**Use default** shows what the person would inherit. An individual selection takes precedence over the position, then the ministry team, then the plan. Set attendance rules before sending invitations. To move a service or call while keeping the same attendance rules, [reschedule the plan](#reschedule). Members see the published timetable and any approved leaders. Team rules, replies and individual exceptions stay private. Check **My schedule** for your own duties.

### Fill an opening

1. Choose **Add position** or the plus beside a team. Select a ministry team and **Add missing default positions** to fill gaps, or choose one position to add a single place. Choose **All service times**, one start or **Choose several starts**. All service times includes future starts. An explicit selection stays limited to those starts. For a one-off position, enter a name and optional team label. Existing text labels stay independent even when their names match a ministry team.
2. Open the position. **Find a volunteer** searches current church accounts with Planner read access, including administrators. For a linked position it lists only active team members qualified for that role. **Last scheduled** shows the most recent past date with an accepted assignment here. Check ambiguous names with an administrator.
3. Select someone under **Available** or **Conflicts**. Discuss warnings with them and tick **I’ve reviewed these conflicts** if prompted. If availability or the assignment changes, **Refresh** and review again.
4. Choose **Assign volunteer** to save without contacting anyone. **Send request** puts it in **My schedule** immediately, even if email fails.

Press Enter on a position, then Tab to search and into the list. Use arrows to move among people and Space to select or acknowledge a warning. Escape in the picker returns focus to the position.

| Status | What to do |
| --- | --- |
| **Open** | Choose a volunteer. The open count includes vacancies and declined places reopened for signup. |
| **Assigned · unsent** | Review the assignment and send when ready. |
| **Pending** | Wait for a reply or use **Send reminder** when available. |
| **Confirmed** | A current member accepted. Only this counts toward coverage. |
| **Declined** | The volunteer said no. Find a replacement. |
| **Access lost** | The assignment no longer has an eligible account. Clear it or replace the volunteer. |

For example, assign Grace to the last opening and the open count drops to zero. Coverage stays at 8 of 9 after **Send request** and reaches 9 of 9 when she accepts. **Refresh** to see replies.

**Unfilled positions** shows unconfirmed positions with duties remaining, grouped by the month of the plan date. Use the month arrows to change months and **Next page** for more positions in the same month. Conflict warnings include duties on other pages and in other months. Select a row to open it in Teams.

### Suggest volunteers for one or more plans {#automatic}

1. Open a draft’s **Teams** tab for one plan, or go to **Services → Compare weeks** and check the dates you want. Choose **Auto-schedule**. The Teams review covers all starts on that plan, even when the board is filtered to one time. Compare weeks follows your dates, service type, series and season across pages and excludes the previous period.
2. Select up to 24 plans and optionally narrow the review to one team. Choose **Suggest volunteers**. You need assignment permission for the team. Delegated leaders see suggestions only for teams they actively lead.
3. Review each numbered place, including the calls and service starts in the plan’s time zone. Choose another available volunteer or **Leave open**. Planner recalculates the other places around your choices. Check the revised proposals and any preference warnings before applying.
4. Choose **Assign volunteers**. Planner checks the review again before saving the whole batch as unsent assignments. If the review is stale, refresh and make a new review. Filling a position closes its signup sheet. [Review and send requests](#messages) separately.
5. To reverse the batch, choose **Undo assignments** on the same screen before navigating away or starting another batch. Only the original coordinator can undo it. All affected plans must still be unchanged, and the assignments must remain unsent with a future service. Undo restores earlier declines and signup sheets together. After a later change, open individual positions to make corrections.

Compare weeks fills open places on linked ministry teams with a future service. The single-plan Teams review also offers replacements for declines. It leaves custom positions, existing assignments, invitations and confirmations alone. Cancelled and archived plans are excluded. It checks active qualifications, unavailable dates, blocks, shared conflicts, other duties and the [monthly limits](#availability) for both the person and the team. Each new proposed duty counts in later checks, including on other plans.

After your choices, Planner starts with the places that have the fewest options. It favors preferred weeks, service starts and confirmed household preferences, then lighter workloads and earlier **Last scheduled** dates. **Service days** counts distinct local dates already scheduled or proposed within four weeks either side of the first service start.

Each suggestion explains what gave that volunteer priority over the next match, whether several people tied or whether only one qualified person was available. A gap explains whether the place lacks eligible members, available time or room within a monthly limit. You can leave a gap open for signup or discuss a manual exception.

### Open a signup sheet {#signup}

1. In **Teams**, select an open or declined ministry position and choose **Open for signup**. You need permission to assign volunteers to that team. Repeat for each place you want to offer. Custom positions and labels have no qualification list and stay under coordinator control.
2. Volunteers with Planner read access can see eligible places under **My schedule → Browse open positions**, even before publication. Review the venue, local service times and calls. **Sign up** confirms all the listed times immediately. The first successful signup takes the place. If it changed while you were looking, refresh your schedule.
3. Choose **Close signup** in **Teams** to remove an offer. Filling the place, changing its duties or venue, switching service types, cancelling or archiving the plan also closes it. If someone declined, their reply remains visible until the assignment changes. **Suggested replacements** lists qualified alternatives without warnings. You can still review conflicts and assign someone directly.

Signup and substitute searches require a future service start and active team membership with the right qualification. Planner checks availability again when you confirm, including calls, overlaps, serving preferences and shared conflicts. A volunteer who just declined the position is excluded. Ask a coordinator to review exceptions.

#### Decide what happens after a decline

With both assignment and request permissions for the team, open **My schedule → Team conversations and settings**, select the team and expand **Reminders and templates**. Under **When someone declines or withdraws**, choose one option and save.

- **Keep signup closed** leaves the decision to a coordinator. This is the default for new and existing teams.
- **Reopen for signup** lists the position for other eligible volunteers.
- **Reopen and notify eligible volunteers** also sends an inbox notice. Email and push follow the team message preferences and require the [notification worker](../../self-hosting.md#planner-notifications).
- **Invite the best available replacement or reopen signup** sends one request automatically, using the team’s request text. The person must still accept. Planner skips anyone with a conflict, preference warning or earlier decline for that place in the same sequence. If the next person declines, Planner looks again. When nobody qualifies it opens signup without sending another invitation.

The policy applies to future replies while its author retains permission. Changes to reminder text by a request coordinator leave the policy in place.

### Change a team, leader or schedule

- **Change team → Save team** changes a custom label with its times, assignment, reply and order links intact. A ministry position keeps its team link. To switch teams, add the correct position, update order links and clear and remove the old one.
- In **Order**, select **Leader position** on an item. The position must cover every start selected for the item. Extending an item beyond the position’s starts breaks the link. After acceptance, the draft shows the leader’s name when available. Republish to update members.
- **Replace volunteer** starts a new unsent assignment. **Clear assignment** reopens the position. Both withdraw the old request and prevent replies. Tell affected volunteers directly.
- Before removing a service time, move or remove items that use only that time. Change **Position times** for any position tied to that start or remove the open position. Unlink items with **Enter a person or role** if necessary. Removing a rehearsal, arrival, setup or teardown clears the rules for that call. See also [completed services](#completion).

### Reschedule an assigned plan {#reschedule}

To move a plan with active assignments, you need **Drafts → Write** and access to assign every affected position. For pending and confirmed volunteers you also need permission to send requests. Team grants cover only the teams you actively lead. These changes do not require publication permission.

1. Choose **More actions → Edit plan**. Change the plan date to shift all days together, or change the date, clock or length of just one service, rehearsal, arrival, setup or teardown. Check the time zone and venue. Keep a service on the plan date. Times are local to the chosen zone. Planner rejects a skipped spring hour. For a repeated autumn hour it uses PostgreSQL’s standard-time interpretation. Lengths are elapsed minutes.
2. Choose **Save draft**. If the change affects active assignments, **Review time change** compares the current and proposed duties for each position. Look for availability, overlap and preference warnings. Expand **Keep existing replies** to see unaffected assignments. Someone excused from a moved rehearsal keeps their response. Use **Back** to revise your edits.
3. Leave **Ask affected confirmed volunteers to reply again** checked to return those positions to pending. They stop counting toward coverage and leave private calendars until accepted. Clear the checkbox to keep their confirmations and update their calendar events in place. A pending invitation always needs a reply.
4. Review the requests and any updates that keep a confirmation. Check the recipients, message and total before you save and send. Each changed invitation gets one inbox notification, even when one volunteer fills several positions. Unsent assignments stay private. If nobody needs a notification, choose **Save without notifying**. The draft, replies and notifications change together. Invited and confirmed volunteers whose duties changed see their new times in **My schedule** immediately. Their inbox notice lists the position, venue, local times, time zone and durations. Email and push use the [notification worker](../../self-hosting.md#planner-notifications) and their settings. Affected substitute offers and signup links close. A changed declined position reopens without sharing the new schedule with the former volunteer. Planner keeps the prior assignment and response in its private history.
5. Check coverage in **Teams**, follow up on conflicts, then **Member preview** and publish separately. The previously approved timetable and leader credits stay visible to members until republication. A changed duty gets a new request ID, so a reply from an old screen cannot overwrite the new schedule. Reminders use the new duties. Calendar clients choose when to refresh.

If a reply, permission or conflict changes while you review, refresh the plan and review the current assignments before applying. Restore archived plans and reinstate cancelled plans first. A volunteer must remain eligible, with a remaining duty before and after the change. Clear or replace an ineligible assignment. Copy a past plan for a new service. [Undo completion](#completion) before moving, removing or changing the length of a completed service.

### Answer a request and set availability

In **Planner → My schedule**, find the request under **Needs your reply**. Check the team, position, venue, local times and warnings. Only the assigned account can **Accept** or **Decline** a pending request. To give up a confirmed place, choose **Withdraw acceptance**, optionally enter a reason and choose **Confirm withdrawal**. Declines and withdrawals notify coordinators. An optional reason of up to 500 characters is visible in the position to people with assignment or request access. Planner leaves it out of messages, calendar events and signup sheets. Requests stay visible through the last duty, even a rehearsal after the service.

**My schedule** shows up to 20 requests per page. Overlap warnings include requests on other pages. Your private calendar includes accepted duties across all pages.

Requests keep draft titles, labels, orders, notes, charts and other volunteers private. **Open published order** opens the latest approved copy. Check with the coordinator if its times differ.

#### Ask someone to cover a confirmed position

1. Choose **Find a substitute** on your confirmed ministry duty. Select an available teammate under **Suggested replacements** and choose **Request substitute**. The list shares names only. Check ambiguous names with your coordinator.
2. You stay on the schedule while the request is pending. **Cancel substitute request** lets you ask someone else. Withdrawing your own acceptance also cancels the invitation.
3. The invited teammate opens **My schedule → Needs your reply** and finds the position marked **Request to cover**. They review the times and choose **Accept** or **Decline**. Individual attendance exceptions stay with the original volunteer. A refusal leaves the original acceptance intact.
4. Confirmation transfers the position, updates both schedules and calendar feeds, and notifies the original volunteer and coordinators. Calendar apps choose when to fetch the updated feed. A published order keeps its approved leader until the plan is republished.

#### Unavailable dates and serving preferences {#availability}

Use **Add date** for a whole day in each plan’s time zone. Existing dates keep this behavior. To change one, choose **Edit** and check the time zone before saving.

1. Choose **Add range or recurring time**. Enter the first and last dates, inclusive, and choose a time zone. For a single day, leave **Through** empty. For a weekly or every-other-week pattern, the first date sets the weekday and an empty end date keeps it running.
2. Select **Part of the day** for specific hours. An earlier end time carries into the next day, including after the last date. A duty starting exactly when the block ends is clear. During a clock change, both occurrences of a repeated hour count and skipped minutes never match.
3. Choose **Save changes**. Edit or remove an entry to change the whole pattern. A changed schedule or preference can add a warning to an existing request. Your replies and assignments stay intact.

Open **Serving preferences** to set a monthly maximum for this church and individual teams you serve on. Leave a limit empty for no cap or enter zero to exclude all service dates from automatic scheduling. Monthly limits block automatic proposals and replacements. Manual assignments and rotations show warnings so you can review exceptions. Multiple roles or starts on one local service date count once. Rehearsals and other calls count toward availability conflicts only. Coordinators see counts that include unsent assignments and proposed rotations. Your personal warnings use requests you have received.

Choose preferred weeks of the month (1–7, 8–14, 15–21, 22–28, 29–31) and add preferred service starts in the plan’s local time. An empty list accepts any week or time. All selected service starts must fit. Coordinators see warning categories and can review exceptions. They cannot see your list of dates, limits or preferred times. If another device changed your settings, refresh and check them before saving again.

#### Household preferences

In **Household**, select **Serve together** or **Serve separately** and choose **Create invitation code**. Share the code privately with one other person in this church. They choose the same preference, enter the code and select **Request link**. Refresh to see their name and choose **Confirm link** within 24 hours of creating the code. Each person can revoke the link. To switch preferences, revoke it and agree again.

A confirmed link compares each service start on the same plan. Serving together flags a missing partner and serving separately flags a shared start. The warning leaves the partner’s identity private. A link never assigns the other person. Losing Planner access stops the comparison and a new membership requires a new link.

#### Across churches

**All my churches** shows your upcoming pending and accepted duties in time order, including calls and overlaps across pages. Each row uses the service time zone. Only you can see this combined list. Switch to the relevant church to reply. **This church** returns to the local requests and settings. Calendar subscriptions remain church-specific.

**Cross-church availability** starts off. Enable conflict warnings separately in each church you want to include. Between enabled churches, accepted duties and unavailable times can trigger the same **Availability conflict** as a local block. Simple whole days use the source church’s time zone for this comparison. Staff receive no other church name, location, role, time, reply or link. Pending requests stay private. Disable warnings in a church to stop sharing both ways on the next read. Leaving and rejoining requires fresh consent.

**Overlapping assignment** compares duties in this church, including calls on other days. Coordinators see unsent assignments too. Volunteers see only requests they received. Declines, cancellations, archived plans, shared calls on the same plan and back-to-back times cause no overlap.

Set **Length (min)** in **Edit plan** for each duty. Defaults are 60 minutes for services, rehearsals, setup and teardown and 15 for arrivals. Order durations and targets are separate.

### Subscribe to your private calendar {#calendar}

1. In **My schedule**, choose **Create private link** and copy the URL immediately. It appears once. Subscribe by URL in a trusted calendar app. Importing a file gives a single snapshot.
2. Check your accepted service starts and calls in this church. Events include the position, venue, time and length. A shared call appears once. Older arrivals remain off the calendar until you explicitly set attendance for them. Your calendar displays times in its own zone and controls refresh timing. Unconfirmed requests, other people, unavailable dates and plan content stay private. Ended, withdrawn, cancelled and archived events disappear on refresh.
3. Treat the URL like a password. Anyone with it can read the feed without signing in. Keep it out of shared calendars, chat, logs and screenshots. **Replace private link** disables the old URL immediately. Update every device.
4. If the link leaks, choose **Revoke link**. Remove the subscription from each device to clear cached events. Loss of access suspends refreshes. Removing and recreating membership invalidates the old subscription.

::: details Calendar setup for operators
Set `NEXT_PUBLIC_APP_URL` to the canonical HTTPS origin at build and runtime. Forward `GET /api/planner/calendar.ics` with its query string intact. Exclude the route from sign-in redirects, caching, access logs, request recording and analytics. Never log query strings.

Verify that revoked and invalid links return 404 and a valid subscription without commitments returns an empty calendar. Both responses must remain private and uncached. Check [backup and recovery](../../self-hosting.md#restore) before restoring subscriptions.
:::

### Send requests and messages {#messages}

In a plan’s **Teams** tab, open **Requests and messages**. For several dates, go to **Services → Compare weeks**, check up to 24 plans and choose **Review requests** below the table. Choose a team or all teams, verify the dates and choose **Review recipients**. Compare weeks uses the filtered dates in the current period and excludes comparison dates. The action covers all service times on the selected plans. Choose a specific team to use its template.

- **Request replies from unsent assignments** groups eligible assignments by person. Read the dates and acknowledge any conflicts. Add an optional note. **Send message** creates individual requests in **My schedule** and queues one email per volunteer across those dates. A changed assignment, plan or warning requires a fresh review.
- To follow up, choose everyone invited or just pending, confirmed or declined volunteers. This sends your message without changing anyone’s reply. Unsent assignments stay private.
- **Volunteer requests** covers the whole church. **Requests for teams you lead** limits sending and settings to active leadership of the selected ministry. Both require scheduling and draft read access. Team labels alone grant no access.

In **My schedule → Messages**, open **Recent notifications** to follow replies and changes. **Team conversations and settings** opens a private chat for active members. Choose a team and **Post to team chat**. Use **Refresh chat** for the latest 60 posts. A new member sees messages sent while they belong to the team. A coordinator can also send a message to every active member, including those without a scheduled position. Keep sensitive information out of messages. Recipients can receive the text by email.

### Configure reminders and alerts

1. Under **Team conversations and settings**, select a team or **Positions outside ministry teams**. Open **Reminders and templates**. Save reusable text for bulk requests, automatic reminders and team messages. Your text appears in the language you write it in.
2. Enter minutes before a service or rehearsal, up to 10,080 (one week). Zero leaves that reminder off. Planner uses the plan’s time zone and the volunteer’s actual attendance, including multi-day schedules and individual exceptions. Pending and confirmed volunteers receive reminders. The [scheduler](../../self-hosting.md#planner-notifications) must be running.
3. Set a separate lead time for unfilled and unconfirmed positions. Church request coordinators and active team leaders with scheduling access receive alerts and replies, including declines. Open **Teams** from the alert to resolve a gap. If the person who saved a rule loses authority, an authorized leader must save it again.
4. When publishing or cancelling a plan, tick **Notify invited and confirmed volunteers** to send a notice. A republication flags key, arrival or cue changes. Open the approved plan for details. Ordinary draft edits stay private. [Rescheduling](#reschedule) sends separate notices for the affected assignments, even before publication.

In **Notification settings**, choose your language and which categories reach email and registered devices. Email requires a verified address. Chat alerts start off. Requests use each enabled channel. For push, use a private device and select **Enable on this device**. On iPhone or iPad, add Planner to your Home Screen, open it there and allow notifications. Lock screens show a generic message. Disable the device or remove all registrations before sharing it. Access and preferences are checked again before delivery. A message accepted by a provider cannot be recalled.

### Email and recovery

You can reply in **My schedule** without email. If [email is configured](../../self-hosting.md#email), choose **Send verification email** there and open the link within an hour. Reload to request another. Verify a changed address for future notifications. Earlier requests stay in the app.

Individual requests and reminders use your saved notification language or the coordinator’s language and link to **My schedule** without plan details. Volunteers must sign in and retain access. Rejoining after removal does not recover old requests.

- **In app only** means email is unconfigured or the address is unverified. An email provider can accept a message while the volunteer’s reply is still pending.
- For a failed or skipped message, use **Retry email** when offered within 23 hours of the original attempt. For an interrupted send, refresh after two minutes. If email is paused, wait until the displayed time in the plan’s time zone, then **Refresh**. Check with the operator if delivery is uncertain.
- If the recipient address or message changes, including the schedule link, Planner stops the retry. Use **Send reminder** when it becomes available. A blocked retry leaves the original reminder time in place.
- For a pending request, **Send reminder** updates My schedule. After a reminder or failed delivery, wait 24 hours from the latest attempt, including retries. Automatic service and rehearsal reminders have separate team settings.

## Plan several weeks {#multi-week}

Open **Services → Compare weeks**. The table starts with four weeks from today in the church time zone. People with draft read access see drafts. Everyone else sees approved plans. Each plan has its own column with its local date and all service times. Cancelled plans carry a label. Archived plans are absent.

### Choose dates and rows

- Select **Service type**. In **Filters**, set **From** and **Through** (up to 366 days inclusive), then **Apply filters**. The arrows beside the range move a whole period. **Compare with previous period** adds the preceding period of equal length.
- Scroll within the table for up to 12 plans per page. Use **Previous page** and **Next page** for more dates. On a phone, use **Previous plan** and **Next plan** to see one column at a time.
- Collapse **Plan**, **Music** or **Teams** independently. Use **Rows** to show series, season, theme or worship leader, or hide readiness or positions. Use consistent series and season names in **Edit plan** to make filtering easier.

Open **Saved views** to keep the date range, previous-period option, service type, series, season, visible rows and expanded sections for your account in this church. Enter a name, choose **Save current view**, then choose the name to reopen it on any device. The view always reads current data and permissions. Selections and pending edits stay out of the saved view. Use the trash button and **Confirm deletion** to remove a view or lineup.

**Select the dates before a batch.** Check the box beside each plan date. The actions below the table use up to 24 checked plans across pages, within the current period and filters. Earlier comparison dates, cancelled plans and plans with no future service are read-only here. Changing filters clears the selection. Workload includes dates hidden by **Sermon series** or **Season**. **Plan multiple services** uses the dates you enter in its own form.

### Staff a month {#staff-month}

1. Filter to a service type and month. Use **Plan multiple services** to [create missing drafts](#create-a-series-or-season). Expand **Teams** and show **Positions** under **Rows**. You need permission to assign volunteers, either church-wide or for a team you currently lead.
2. Beside **Open**, choose **Assign volunteer**. Pick a person, check their service times, calls and preferences, then confirm. You can fill custom positions individually. For linked positions, only active qualified members are eligible.
3. To change weeks, drag the **Move volunteer** button beside an unsent assignment to an open position in another plan. On a keyboard or phone, activate **Move volunteer**, use **Next plan** or **Previous plan** if needed, then activate **Move here**. Check the original assignment and destination before confirming. **Cancel move** or closing the review leaves both weeks alone.
4. To reuse a whole team, check plans of one service type and choose **Team lineups**. Name a lineup, choose a team and pick a different qualified person for every default place. **Save lineup** stores it for you in this church. Choose the saved name to review the checked dates. Planner matches the team, position and numbered place on each plan. Missing, ambiguous, occupied or unavailable places are skipped. Check the list, then choose **Assign volunteers**. If team defaults or qualifications change, review the team and save a new lineup.
5. Use [Auto-schedule](#automatic) for remaining openings. Review each suggested person or leave a place open. Verify the dates below the table, then choose [Review requests](#messages). Review recipients and dates before sending. Each person gets one consolidated message for the selected assignments.

The matrix checks service access, availability, overlapping duties and monthly limits when you review and again when you save. Filling a place closes its signup offer. An assignment stays unsent. Pending requests, acceptances and declines keep their responses. Open the position link in **Teams** to manage an existing request. A move either updates both plans or leaves both alone. If a plan or the review changes, refresh and review again.

### Follow a cell to its plan

Tab to a link and press Enter. Where times differ, choose the line for your service. Opening a cell saves nothing. To follow the approved service, choose [Live](#live) and verify the published start. **Compare weeks** (**Back to week comparison**) above the plan title restores your filters, rows and scroll position and focuses the same link when available.

| Select | Destination |
| --- | --- |
| Date, speaker or scripture | The plan. A start time or service-specific reading opens Order at that time. |
| Song or empty slot | The matching order. Order editors can open the item editor and see **Add song** on empty slots. |
| **Music readiness** | Music for that time, or Order if there are no songs or the plan is cancelled. |
| Position or **Open** | That position in Teams for coordinators. Identically named positions have separate links. |
| **Confirmed across the plan** | Teams for the whole plan, even when position rows are hidden. Choose a time-specific count to narrow it. |

A dash means there is no corresponding item or position. If a linked item or position has disappeared, check the plan before selecting another.

### Place songs and find gaps

**Opening song** is the first song or unfilled slot in **Service** at each time. Other unmarked songs appear under **Additional songs**, including those before or after the service.

- In **Order**, edit a song or unfilled slot in **Service**. Under **More options → Placement in week comparison**, choose **Response** or **Closing**. Each placement can occur once per service time. For different closing songs, give each its own time under **Include at**.
- **Add song** opens an existing slot. Change **Item type** to **Song** and enter a title and key, or use **Add from library**. Choose **Save changes**. Filling the slot keeps its placement. Repeating an item clears placement on the repeat.
- **Music readiness** counts manual and library songs across all sections at that time. **Incomplete** means no songs or an unfilled slot. **Draft** means every slot is filled but a key is missing. **Ready** means all slots are filled and keyed. Chart counts require Songs access.

### Create a series or season

1. In **Compare weeks**, choose **Plan multiple services**, or choose **New plan → Multiple dates**. Under **Start from**, choose **Blank plan** for a single service time and the current ministry team defaults. Choose **Previous plan** or **Template** to reuse multiple times, rehearsals, an order and open positions.
2. Set the first date, interval in weeks and number of dates or inclusive end date. Add the series and season. Choose up to 52 future dates within a year.
3. Choose **Review dates**. Check times, time zone, venue and any charts that will become manual songs. Add a theme and scripture per new date. Existing dates of the same type count toward the total but are skipped, including cancelled and archived plans. If a clock change skips a time, adjust the schedule or split the range.
4. Choose **Create drafts**. Each plan is independent. No orders are published or requests sent. If the review is stale, review again.

### Copy part of an order

Check both plans in the table. Both must match the date range and filters. They can be on different pages. Choose **Copy selected items**, then select a plan under **Copy from** to load its items. Choose **Append to**, check the items and choose **Append items**. Copies go to the end of each section in source order. The destination keeps its target and existing items. Publications and assignments stay unchanged.

Shared items stay shared. Specific times need matching local clocks, day offsets and time zones. Leader links require the same service scope. A ministry position matches by team, role and numbered place, even after a rename. A custom position needs one exact label and name match. Pinned songs keep their revision and key. If a chart is unavailable, a match fails, placements overlap, a plan changed or the order would exceed 200 items, nothing is appended. Resolve the issue and repeat the selection.

### Rotate volunteers and review workload

**Volunteer workload** below the table counts unsent assignments, pending requests and acceptances separately. Two positions on one date count as one service day. Frequency divides distinct service days by weeks in the range, including partial weeks. Past dates count. Declines, lost access, archived plans and cancellations are excluded.

1. Check the plan dates and choose **Rotate volunteers**. Match the service type, team, position and selected starts. Review the actual dates and calls on each plan. For a ministry team, choose the numbered place to rotate and select from qualified active members. Set the interval to 1 for every matching plan with duties remaining or 2 for every other one. Select people in turn order.
2. Choose **Review dates**. Occupied or ambiguous positions keep their turn but are skipped, including declines and lost access. Check availability, household preferences, monthly limits and overlaps with existing and proposed duties. A warning keeps the volunteer’s turn in the rotation. Review it with them before committing.
3. **Assign volunteers** saves unsent assignments for this batch only. Open each position to make corrections and [send requests together](#messages) when ready.

## Rehearse with or without Songs

For a manual song, choose **Order → Add item**, set **Item type** to **Song**, enter a title and key and choose **Save changes**. **Music** appears on active plans containing a song. Choose **Service time** to follow that order, keys and cues. Manual songs have no chart.

With Songs access, choose **Add item → Add from library**. Search by title or lyrics and choose an arrangement. Check the key and **Save changes**. From Songs, **Add to plan** offers the next 20 eligible plans. **Import collection** in Order appends a copy to every service time. Import once to avoid duplicates. Later collection edits leave the plan unchanged.

- In Music, check the arrangement, pinned version and sounding key. Capo is personal to the appearance. Chord visibility and text size follow your account in this church.
- In **Stage mode**, Left and Right move between items, including spoken cues. Up and Down move between chart sections. Page Up and Page Down scroll. Escape returns to Music.
- Library edits and archival leave pinned versions playable with Songs access. Losing access hides charts, sequences and rehearsal links while retaining titles, keys and cues. Copies and templates keep sequences and links for available charts. Check for manual songs where a chart was unavailable.

## Prepare a song for this service {#sequence}

Open one appearance in **Order**. **Review versions and chart** lets you preview another revision without adopting it. To switch, choose **Use this version**. Changing the chart resets the section sequence and links. Review them before **Save changes** and republish when ready.

- Under **Section order**, select sections in performance order. Select again to repeat. **Undo last section** removes one entry and **Restore chart order** resets the sequence. Music and Stage follow it. Print shows the original section numbers. A sequence allows 64 entries and 200,000 characters of chart text.
- Use **Entrance cue** for the start and **Transition to next song** on the outgoing song. Both work on manual songs. Review transitions after moving, repeating or restricting items to one service.
- Under **More options**, add one trusted HTTPS link each for **Reference recording** and **Rehearsal resource**. Open them from **Resources**, the item’s **Notes** or Music. Check external sharing permissions. Full URLs can appear in print. Avoid secret links.

### Recall a leader’s key

Order editors with scheduling and song library read access can select a **Song leader** without sending a request. A confirmed **Leader position** can also identify the musician. With music history access, you can review a suggested key and date when the same member last performed this arrangement in a different key of the same mode. Choose **Use** or **Keep** with the displayed key, then **Save changes**.

A new revision keeps the arrangement’s history. Another arrangement, a typed name, an unconfirmed position or a skipped song supplies no match. Personal capo settings never confirm a performance.

## Mark a service completed {#completion}

Once a service starts, people with **Service reports → Write** can report from the published plan. From a draft, choose **More actions → View published plan**. Refresh if it was already open. Reporting is optional. It requires Songs access if the approved order or existing report for that time includes a library song.

1. Choose **Mark service completed** for the right time. Mark each omitted appearance **Skipped**, including individual repeats.
2. Correct keys and leaders. People with scheduling read access can select current accounts. Choose **Add from library** or **Add unlisted song** for extras. Typed titles and names stay unlinked.
3. Choose **Confirm performances** to record all unskipped rows. Repeat for each service time. Reports leave drafts, publications and charts unchanged.
4. Choose **Correct completed service** to replace a report, or **Undo completion → Remove performance record** to withdraw it. Refresh and review if someone else changed it first.

Republishing preserves reports. Undo completion before changing the service date, time, length or time zone or removing that service time. Restore an archived plan or reinstate a cancelled one before correcting its report.

## Read music history {#music-history}

With **Music history → Read** and **Song library → Read**, open **Music history** from Planner or a chart in Songs. Order editors can also use **Review versions and chart** on a pinned item. Search by title or filter by **Repertoire** in Planner. Choose **Arrangement** to narrow a song’s history across revisions. Expand **Past appearances, keys and leaders** to compare scheduled and actual keys. Service links in Planner open the approved order.

Songs, arrangements, past appearances and upcoming appearances have separate page controls. Expand **Upcoming** to see future dates. Paging through appearances leaves the totals unchanged and lets you look back beyond the 90-day summary.

| Measure | What counts |
| --- | --- |
| Scheduled | Each appearance in the latest approved order once the service starts, including skips. Repeats and service times count separately. |
| Performed | Confirmed, unskipped appearances, including additions on the day. |
| Upcoming | Published appearances with a future start. |
| Newly introduced | First recorded performance in the displayed 90 days. |
| Out of rotation | At least one confirmed performance, all before those 90 days. |

Recent counts cover 90 days through today in the church time zone. Last dates cover available history. Missing confirmations can affect rotation. Drafts, cancelled plans, unlisted songs and archived library songs are excluded. Archived plans retain evidence for confirmed times without a plan link.

## Reuse or withdraw a plan

Open **More actions** on the draft.

- **Copy plan** creates a separate draft on a different date, including plan notes. Every start and call moves with it. Local times stay the same across daylight saving changes. Adjust any time a clock change skips.
- **Save as template** keeps the service type, venue, time zone, schedule, order and item notes. It omits date, title, series, season, theme, speaker, worship leader, scripture and plan notes. Under **Templates**, choose **Use template** and a date.

Copies, templates and repeated drafts preserve team names, ministry links, numbered places, selected starts, team and position call defaults, leader position links and song placements. Personal attendance exceptions stay with the original volunteer. New drafts start with open positions and no requests, replies or performance reports. Direct song leader credits are cleared. Check names entered as text.

### Cancel, archive or restore

These actions require **Plan status → Write**. Published plans also require **Plan publishing → Write**. Tell volunteers directly about changes.

- **Cancel service** immediately marks the member copy and personal requests cancelled. Pending draft edits stay private and volunteers cannot reply. **Reinstate service** removes the cancellation.
- **Archive plan** disables the member link and hides requests. In **Services**, open **Agenda** or **Calendar** and choose **Plan dates → Archived**. Open the plan and choose **More actions → Restore plan** to reopen its last publication, if any. Restoration preserves cancellation. Check the status and remaining requests before sharing again. Restoring or reinstating can reopen requests.

## Recover work and understand limits

- **Connection lost** — Keep the tab open and choose **Keep editing** if prompted. Planner hides the workspace until it can verify access again. It rechecks on reconnect, on focus and periodically. Unsaved changes to an order, plan or batch stay in the tab only. Reloading, closing the tab or losing access can erase them. Bring an up-to-date authorized printout if connectivity is uncertain.
- **Newer version** — [Review and reapply order edits](#close-an-edit-or-recover-a-conflict). In other dialogs, keep a copy of your changes, close, refresh and re-enter only missing changes.
- **Wrong publication** — Correct the draft, review and republish. Planner keeps the latest publication only. Ask the operator about [database recovery](../../self-hosting.md#restore) for lost records.
- **Missing plan or chart** — Check your account, church, permissions, enabled apps and publication or archive status. Refresh after access changes. Printed copies cannot be revoked.
- **Plan limits** — Allow up to 48 schedule entries, 100 positions and 200 items. Scheduling covers accounts and conflicts within this church.

See the [Planner roadmap and release checks](./roadmap.md) for what remains before release.
