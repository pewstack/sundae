# Planner

Planner is optional. Each church can set defaults for each kind of service and share a dated plan with everyone who has access.

## Set up your church

1. Read the [migration guide](/self-hosting#planner-migration) before upgrading an existing deployment. Add `'planner'` to `settings.apps` in `sundae.config.ts` and rebuild.
2. Open **Churches**, select a church and set **Church time zone**. A new church takes its time zone from the organization when available and uses UTC otherwise.
3. Choose **Enable Planner** for the selected church. New churches start with Planner off even when the deployment offers it.
4. Under **Roles & permissions**, grant read access to plans. To create or edit service types, also grant write access to **Service types**. Church administrators already have both. Other Planner permissions are preserved for upgrades and later features.
5. Go to the workspace and choose **Planner → Service types → New service type**. Give the type a unique name within this church, then set the local time, time zone and venue.

Changing a church time zone affects new service types. Changing a service type leaves existing schedules intact. If two people edit the same type, the second save reports a conflict. Copy your changes before refreshing.

Readers see the time and venue of an accessible service for each type. Types without an accessible service can therefore be missing from a reader’s list. Existing restrictions on service types and assignments still apply.

## Create and share a plan

Under **Planner → Services**, choose **New plan**, a service type and a date. The type supplies the initial time, venue and time zone. You can give the plan a title, record readings and notes, or add starts, rehearsals, arrivals, setup and teardown. Keep at least one service on the plan date. Times use the service time zone. A time skipped by a daylight saving change cannot be saved.

Choose **Create plan** when the details are ready for readers. Each save is immediately visible to people with access. **Copy link** gives you a stable link to the current plan. It does not grant access or send invitations. Everyone who can open the plan can read the notes.

Use **Edit plan → Save changes** to update it. An open plan refreshes while visible, except while a dialog is open. If someone else saves first, your edits stay in the dialog. Copy them, close the dialog and refresh before applying them to the new version.

## Find or archive a plan

**Agenda** lists plans by date. **Calendar** marks days with scheduled events, including rehearsals on another day. Choose a marked date and open an event to see the whole plan. Use **Plan dates** and **Service type** to narrow either view.

**Archive plan** removes the plan from upcoming and past results. Its link still works for people with archive access. To bring it back, choose **Archived** under **Plan dates**, open the plan and choose **Restore plan**. Restoration preserves the previous cancellation status.

### Permissions

All actions require **Service plans** read access and the relevant church membership. Roles can grant creation, editing and archiving separately.

| Task | Additional permission |
| --- | --- |
| Create a plan | Plan creation write |
| Edit plan details and times | Service plans write |
| Archive a plan | Plan status write |
| Open an archived plan | Archived plans read |
| Restore a plan | Archived plans read and Plan status write |

Existing restrictions on service types and assignments still apply. People limited to assigned services have read-only access. For upgraded plans with assignments, completed services or Live records, this release preserves the existing schedule while allowing changes to the title and other details.

## Demo

When Planner is offered, the demo adds **Sunday worship** at 10:00 UTC in the sanctuary of each sample church. The next Sunday includes a band rehearsal at 09:00 and a service plan for **The good Samaritan**. Sign in as the sample editor to change one church’s defaults independently of the other.
