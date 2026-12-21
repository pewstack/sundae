# Planner

Use **Planner** to prepare a service, schedule volunteers, rehearse it and share the approved order with your church. One plan can cover several service times on the same day. Members can follow the order on a phone or print a copy for the lectern or sound desk.

::: info Pilot status
The web app is ready for the [four-service pilot](./roadmap.md#pilot). Field testing and the Planner 1.0 release are pending.
:::

## Set up your church

Ask the operator to [offer Planner](../../self-hosting.md) in this deployment. An administrator can then open **Organization → Churches**, select the church and choose **Enable Planner**. Under **Users**, give each participant access to that church. Return to the church settings, select the appropriate role, expand **Planner** and save the role after changing its permissions.

| Person | Church permissions |
| --- | --- |
| Reader | **Service plans → Read** opens service types and published plans. |
| Volunteer | **Service plans → Read** also opens **My schedule** for personal requests and unavailable dates. |
| Coordinator | Add **Volunteer scheduling → Write** to an editor to manage positions, assign members, send requests and see responses and conflicts. |
| Editor | **Service plans → Read and write** also opens drafts, service type editing and templates. |
| Publisher | Give an editor **Plan publishing → Write** to approve orders and change the status of published plans. |
| Musician | To open charts, also enable [Songs](../songs/index.md) and grant **Song library → Read**. Only people maintaining the library need write access there. |

Check the church in the header before editing or sharing. The same person can have different permissions in another church. A link never grants access.

## Prepare Sunday

1. Open **Planner → Plans**. Choose **New service type** and enter a name such as Sunday worship, the usual start time, venue and church time zone. You can edit these defaults under **Service types**. Existing schedules keep their times and venues.
2. Choose **New plan**, select the date and add a title, theme, scripture and notes. Confirm the venue and time zone. Add service times, rehearsals and arrivals. Give each a label if helpful. For a Sunday service, a Wednesday rehearsal goes on the preceding Wednesday.
3. Choose **Save draft**. Other editors can now open it. Find a plan by service type under **Upcoming**, **Past** or **Archived**. On a phone, choose a plan and use **Back to plans** to return.
4. Choose **Edit order → Add item**. Use headings for sections of worship, a general item for a welcome or baptism, a scripture reading for a passage, or a song or unfilled song slot. Enter a person or role, duration in minutes or minutes and seconds, transition cue and any notes.
5. For a baptism at 11:30 only, clear 10:00 under **Include at**. Select each service time to check the start and finish. Only items in **Service** count toward the target length. **Before the service** counts back from the start. **After the service** begins at the finish.
6. Drag a title within its section or focus a move arrow and press Enter. Use the item’s options to repeat or remove it. Choose **Save order** when done. Applying an item edit alone leaves the order unsaved.

Times use the plan’s time zone even on a device elsewhere. To remove a service time, first reassign or remove items that occur only then. An item set to all times also appears at times you add later.

## Schedule volunteers {#scheduling}

A coordinator can staff an upcoming draft without publishing the order. The picker lists current church members with **Service plans → Read**, including administrators with inherited access. It shows account names only. Check with an administrator if a name is missing or ambiguous. People and Songs are optional.

1. Open a draft. Under **Volunteers**, enter a position such as *Keys*, choose all services or one start time and select **Add position**. Add one position per person needed. A position includes every rehearsal and arrival on this plan.
2. Select a member and choose **Assign**. Check any conflicts before choosing **Send request**. Assignment alone leaves the request unsent. Sending puts it in the volunteer’s **My schedule** immediately, even when email is unavailable.
3. Refresh the plan to see replies. Use **Send reminder** on a pending request. A reminder updates the volunteer’s inbox. After a reminder, wait 24 hours before sending another. There are no automatic reminders.
4. Open **Unfilled positions** to review upcoming services in this church. This includes unsent, pending, declined and lost-access assignments until someone accepts. Select a row to open the plan. To cover a decline, select another member, choose **Replace volunteer**, then send a new request. The old request disappears and can no longer be answered.
5. To release someone, choose **No volunteer → Clear assignment**. Clear pending and accepted assignments before changing dates, times, lengths or venue. Tell volunteers directly about withdrawals or cancellations. Reassign and request fresh replies after a change. Cancelled services remain marked in **My schedule** and cannot receive replies. Archiving hides requests. Restoring or reinstating a plan can reopen requests.

### Answer on a phone

Open **Planner → My schedule** in the right church. Read the position, local times, venue and any warnings. Choose **Accept** or **Decline** once. If your answer changes, contact the coordinator. Only the assigned account can answer. A request leaves the unpublished title, theme, labels, order, notes, charts and other volunteers private. **View published plan** opens the latest approved copy, which may have different times. Check with the coordinator if they disagree.

Under **Unavailable dates**, add each full day you cannot serve. Use the remove button beside a date when you become available again. Dates apply in each plan’s time zone. Coordinators see conflict flags on assigned positions. Your list of dates stays private. Adding a date does not decline an assignment.

Conflicts are warnings. Planner compares assignments in the same church, including rehearsals and arrivals on other dates. Coordinators see conflicts before sending. Volunteers see conflicts between requests they have received. Declined, cancelled and archived assignments do not count. An event ending as the next starts is fine. Set **Length (min)** on each time in **Edit plan**. The defaults are 60 minutes for services and rehearsals and 15 for arrivals. The order’s target and item durations are separate.

### Email and recovery

[Configure email](../../self-hosting.md#email) for optional delivery. The message uses the coordinator’s interface language and links to **My schedule**. It contains no plan details or sign-in token. The member must sign in and still have access. Removing membership closes access to old requests, even after rejoining. Disabling Planner also closes the pages and actions.

| Latest delivery | What to do |
| --- | --- |
| In app only | Email is unconfigured. Ask volunteers to check **My schedule**. |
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

## Approve, share and print

**All plan and item notes become visible to readers when published**, including technical and music notes. Keep confidential information elsewhere.

1. Choose **Member preview**. Review the changes, all times and the order for each service. Choose **Back to draft** to correct it, or **Publish plan** and confirm. Check the publisher and time.
2. Choose **Share plan** and copy the link or the summary and link. If clipboard access is unavailable, copy the selected text manually. Share it yourself with authorized members. Publishing alone sends no notifications.
3. Choose **Print full order** from the published view. Check the date, status, time zone and page breaks in print preview. The printout includes all service times, even from the Music tab. For each item the time before the arrow identifies the service and the time after it gives the item start. Print individual charts in [Songs](../songs/index.md#read-or-print-your-part).
4. After rehearsal choose **Open draft**, change the key and save. **View published plan** still shows the previous order. Review the change under **Member preview** and choose **Republish plan**. The same member link now opens the new version. Tell players to refresh, check **Latest changes** and replace outdated paper copies. An open Stage chart stays on the rehearsed version until refreshed.

## Reuse or withdraw a plan

Use **More actions** beside the plan title.

- **Copy plan** makes a separate draft, including plan notes, on a different date. Rehearsals and arrivals move with it. Local times stay the same across daylight saving changes. If a clock change skips a time, choose a valid time or date.
- **Save as template** keeps the service type, venue, time zone, schedule, order and item notes. It omits the date, title, theme, scripture and plan notes. Under **Templates**, choose **Use template** and a date. Editing the new draft leaves the original and the template intact.
- **Cancel service** marks the member copy cancelled immediately while keeping pending edits private. **Reinstate service** reverses this. **Archive plan** disables the member link. Under **Archived**, choose **Restore plan** to reopen the last publication. Review the status before directing members back.

## Recover work and understand limits

- **Newer version or failed save.** Keep the editor open. Copy out your changes, then check the saved plan in another tab. Close the editor, refresh and reapply only missing changes. Planner has no automatic draft recovery for unsaved edits.
- **Wrong publication.** Correct the draft, review it and republish. Planner keeps the current draft and latest publication. It has no publication history to roll back. Ask the operator about [database recovery](../../self-hosting.md#restore) for lost records.
- **Unavailable plan or chart.** Check the account, church, membership, enabled apps and role permissions. Ask the publisher whether the plan is published or archived. Refresh after access changes. An open tab rechecks access periodically and on focus. A printed copy cannot be revoked.
- **Connection problems.** Saving, loading charts and verifying access require a connection. Bring an up-to-date authorized printout if connectivity is uncertain.
- **Scope.** A plan supports 48 schedule entries, 100 positions and 200 order items. Scheduling covers accounts in this church. Cross-church conflict detection, contacts without logins, rotations and calendar subscriptions are outside this release.

See the [Planner roadmap and release checks](./roadmap.md) for what remains before release.
