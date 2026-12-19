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
| `./store` | Organization membership lookups |
| `./validations` | Zod schemas shared by forms and server actions |

Better Auth's organization plugin owns these tables. The client hands it this
package's Drizzle tables, which is how `member` and `invitation` can carry the
clearer `organization_` prefix without the plugin noticing.

The package has no DOM: it holds tables, queries and validations only. The web
shell still owns the organization UI and its translation namespaces.
