# Planner

Planner is optional. This release lets a church define the usual start time, time zone and venue for each kind of service. Dated services and orders will follow separately.

## Set up your church

1. Read the [migration guide](/self-hosting#planner-migration) before upgrading an existing deployment. Add `'planner'` to `settings.apps` in `sundae.config.ts` and rebuild.
2. Open **Churches**, select a church and set **Church time zone**. A new church takes its time zone from the organization when available and uses UTC otherwise.
3. Choose **Enable Planner** for the selected church. New churches start with Planner off even when the deployment offers it.
4. Under **Roles & permissions**, grant read access to plans. To create or edit service types, also grant write access to **Service types**. Church administrators already have both. Other Planner permissions are preserved for upgrades and later features.
5. Go to the workspace and choose **Planner → Service types → New service type**. Give the type a unique name within this church, then set the local time, time zone and venue.

Changing a church time zone affects new service types. Changing a service type leaves existing schedules intact. If two people edit the same type, the second save reports a conflict. Copy your changes before refreshing.

Readers see the time and venue of an accessible service for each type. Types without an accessible service can therefore be missing from a reader’s list. Existing restrictions on service types and assignments still apply.

## Demo

When Planner is offered, the demo adds **Sunday worship** at 10:00 UTC in the sanctuary of each sample church. Sign in as the sample editor to change one church’s defaults independently of the other.
