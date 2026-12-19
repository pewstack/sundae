# @sundae/app-churches

Churches and what a church runs. A church sits below an organization and owns
its members, its apps and every app's data.

This is a **platform app**: its definition sets `required`, so every deployment
offers it whether or not `sundae.config.ts` names it, and no church can switch
it off.

| Entry point | Holds |
| --- | --- |
| `./db` | `church`, `church_member` and `church_app` |
| `./definition` | The `AppDefinition` the registry reads |
| `./store` | Church access, church creation and per-church app enablement |
| `./validations` | Zod schemas shared by forms and server actions |

The package has no DOM: it holds tables, queries and validations only. The web
shell still owns the church UI and the `Churches` translation namespace.
