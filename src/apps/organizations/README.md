# @sundae/app-organizations

Organizations, their members, their roles and invitations. An organization is
the tenant a church belongs to, and a user may belong to as many organizations
as they are invited to.

This is a **platform app**: its definition sets `required`, so every deployment
offers it whether or not `sundae.config.ts` names it, and no church can switch
it off.

| Entry point | Holds |
| --- | --- |
| `./db` | `organization`, `organization_member`, `organization_invitation`, `organization_role` |
| `./definition` | The `AppDefinition` the registry reads |
| `./locales` | The `Organization` and `AcceptInvitation` namespaces |
| `./permissions` | The resources this app lets a role be granted |
| `./queries` | Organization membership, ownership transfer and role storage |
| `./roles` | The built-in role names and what they mean |
| `./ui` | The invitation page metadata builder |
| `./ui/web` | The organization dashboard, member roles, the role editor and the invitation form |
| `./validations` | Zod schemas shared by forms and server actions |

## Roles

Three roles are built in and are the whole fixed vocabulary:

| Role | Grants | Editable |
| --- | --- | --- |
| `owner` | Everything the deployment declares, plus deleting the organization and handing it on | No |
| `admin` | Everything except delete and transfer | No |
| `member` | Nothing until an admin configures it | Yes |

Exactly one owner per organization, enforced by a partial unique index.
Handing an organization on goes through `transferOrganizationOwnership`, which
demotes and promotes inside one transaction.

Anything else — a director, a coordinator — is a **custom role** the tenant
creates, holding an explicit set of permissions built from the resources each
app declares. Custom roles and the configured `member` row live in
`organization_role`. They are written through `./queries` rather than Better
Auth's role endpoints, which refuse any name a built-in role already uses;
reading is unaffected, since dynamic access control merges each row into the
role of the same name.

## Better Auth

Better Auth's organization plugin owns the tenancy tables. The client hands it
this package's Drizzle tables, which is how `member` and `invitation` can carry
the clearer `organization_` prefix without the plugin noticing, and declares
the access control in `src/web/src/libs/OrganizationAccess.ts` — the one place
the auth library meets the resources the apps declare.

The UI never imports an auth library. A client passes the current
organizations, the active one, its roles and the calls that change them,
keeping the reactive hooks on its side. Routes stay in the client:
`src/web/src/app` keeps thin wrappers around `./ui` and `./ui/web`.
