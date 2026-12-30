# Planner

Planner is optional. This release lets a church define the usual start time, time zone and venue for each kind of service. Dated services and orders will follow separately.

## Set up your church

1. Add `'planner'` to `settings.apps` in `sundae.config.ts` and rebuild.
2. Open **Churches**, select a church and set **Church time zone**. A new church takes its time zone from the organization when available and uses UTC otherwise.
3. Choose **Enable Planner** for the selected church. New churches start with Planner off even when the deployment offers it.
4. Under **Roles & permissions**, grant **Service types** read access to view the defaults. Add write access to create or edit them. Church administrators already have both.
5. Go to the workspace and choose **Planner → Service types → New service type**. Give the type a unique name within this church, then set the local time, time zone and venue.

Changing the church time zone affects new service types. Existing types keep their own time zones. If two people edit the same type, the second save reports a conflict. Copy your changes before refreshing.

## Demo

When Planner is offered, the demo adds **Sunday worship** at 10:00 UTC in the sanctuary of each sample church. Sign in as the sample editor to change one church’s defaults independently of the other.
