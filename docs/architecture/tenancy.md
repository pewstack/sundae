# Tenancy

An organization groups the churches it runs, and a church owns its members, apps and data. Nothing is limited to one of each: a user belongs to as many organizations as they are invited to, and to as many churches within one organization as they are given.

| Table | Owner | Holds |
| --- | --- | --- |
| `user`, `session`, `account`, `verification` | `@sundae/app-users` | Better Auth's core schema and the user's last workspace selection |
| `organization`, `organization_member`, `organization_invitation` | `@sundae/app-organizations` | Better Auth's organization plugin, under clearer table names |
| `organization_role` | `@sundae/app-organizations` | Custom roles a tenant defines, and the grant its default `member` carries |
| `church` | `@sundae/app-churches` | A church within an organization, with its own slug and time zone |
| `church_member` | `@sundae/app-churches` | Membership and role in one church; belonging to the organization grants nothing |
| `church_role` | `@sundae/app-churches` | Custom roles one church defines, in the same grant shape |
| `church_app` | `@sundae/app-churches` | Which optional apps that church runs, with the audit trail of who switched them on |

The church switcher lists accessible churches across organizations, while the Churches page lists only churches the user can open in the current organization. With one accessible church, the header shows its name as text. An organization-level link keeps its original scope and offers a button to open the church. With one organization, Preferences offers a direct creation button in place of the organization switcher.

A new church takes its time zone from the organization, falling back to UTC if the preference is missing or unsupported. Later changes to the organization leave existing churches alone. Anyone with `churches.settings` write access can open **Churches**, select a church and change its **Church time zone**.

## URLs

The URL selects the scope. Locale prefixes come first, as in `/fr/acme/north`.

| URL | Scope |
| --- | --- |
| `/acme` | Acme's organization settings |
| `/acme/churches`, `/acme/users`, `/acme/permissions` | Acme's directory — never under a church |
| `/acme/north/…` | North's workspace, one segment per product app it runs |
| `/acme/churches/{churchId}` | North's own settings, reachable without switching to it |
| `/account` | Personal settings, in every workspace |

A church with no app of its own redirects to its settings page.

Slugs are generated from names. A numeric suffix avoids addresses that are taken and routes that are reserved. A church slug that collides with an organization section gets a `~` prefix, so `/acme/~users` opens the church named `Users` and `/acme/users` opens the directory.

## Where people land

Signed-out visitors at `/` go to `/sign-in`. Signed-in users without an organization start at `/onboarding`, where they can follow an invitation or create an organization, then add a first church and choose its apps. They can also defer church setup and open the organization's settings. The page derives the current step from membership and church access, so refreshing after creation keeps the organization.

For a returning user with one organization, `/` opens the saved church if it is still accessible. Otherwise it opens the only accessible church, shows the Churches page for a choice of several, or opens the organization home if there are none. Access includes churches granted through an administrative role. With several organizations, the app restores the saved workspace, or shows the chooser at `/organization` when the saved organization is unavailable.

An explicit switch or creation saves `last_organization_id` and `last_church_id` together on the user. Choosing an organization alone clears the saved church. Direct links, prefetches and automatic choices leave the preference unchanged. The app verifies access before resolving saved IDs to current slugs.

Better Auth identifies the user. The server resolves slugs against their current memberships, checks church access within that organization and passes explicit identifiers to permission checks and writes. The church settings page can target a different church in the same organization without changing the selection, and server actions verify the target again when saving.

## Roles and permissions

Every permission is declared as code. An app lists the resources it owns in `src/permissions/`, each namespaced to the app and separating `read` from `write`, and the catalog folds them into the one vocabulary a deployment can grant. Declaring a resource is all it takes: it becomes grantable and appears in front of whoever edits a role.

Two levels hold roles, and the roles are deliberately few:

| Level | Built in | Configurable |
| --- | --- | --- |
| Organization | `owner`, `admin`, `member` | `member`, plus any custom role |
| Church | `admin`, `member` | `member`, plus any custom role |

An owner and an admin hold everything declared, derived rather than stored, so neither falls behind a newly declared resource. Everything below them is a grant: a set of resources and the actions allowed on each, evaluated by plain containment in `allows`. The same shape and the same rule serve both levels, so one editor covers either.

Organization `owner` and `admin` resolve as church `admin` in every church their organization runs, so nobody can be locked out of a church their tenant owns. No other organization role reaches downward; a church is entered through `church_member`.

A church grant is narrowed to the apps that church runs, so a permission for an app it switched off decides nothing while the stored grant survives switching it back on.
