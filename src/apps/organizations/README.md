# @sundae/app-organizations

Organizations, their members, invitations and teams. An organization is the
tenant a church belongs to.

This is a **platform app**: its definition sets `required`, so every deployment
offers it whether or not `sundae.config.ts` names it, and no church can switch
it off.

| Entry point | Holds |
| --- | --- |
| `./db` | `organization`, `organization_member`, `organization_invitation`, `team`, `team_member` |
| `./definition` | The `AppDefinition` the registry reads |
| `./locales` | The `Organization` and `AcceptInvitation` namespaces |
| `./queries` | Organization membership lookups |
| `./ui` | The invitation page metadata builder |
| `./ui/web` | The organization dashboard, member roles and the invitation form |
| `./validations` | Zod schemas shared by forms and server actions |

Better Auth's organization plugin owns these tables. The client hands it this
package's Drizzle tables, which is how `member` and `invitation` can carry the
clearer `organization_` prefix without the plugin noticing.

The UI never imports an auth library. A client passes the current
organizations, the active one and the calls that change them, keeping the
reactive hooks on its side. Routes stay in the client: `src/web/src/app` keeps
thin wrappers around `./ui` and `./ui/web`.
