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
| `./locales` | The `Churches` namespace |
| `./queries` | Church access, church creation and per-church app enablement |
| `./ui/web` | The church dashboard, its list, its create form and its app list |
| `./validations` | Zod schemas shared by forms and server actions |

The UI takes the client's server actions as props, and the app list receives
each app's name already translated, since an app's catalogue belongs to the
package that owns it. Routes stay in the client: `src/web/src/app` keeps thin
wrappers around `./ui/web`. This app has no portable UI yet, so it ships no
`./ui`.
