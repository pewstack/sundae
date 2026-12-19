# @sundae/app-churches

Churches and what a church runs. A church sits below an organization and owns
its members, its roles, its apps and every app's data. One organization runs
as many churches as it likes, and a user may belong to several of them within
the same organization.

This is a **platform app**: its definition sets `required`, so every deployment
offers it whether or not `sundae.config.ts` names it, and no church can switch
it off.

| Entry point | Holds |
| --- | --- |
| `./db` | `church`, `church_member`, `church_role` and `church_app` |
| `./definition` | The `AppDefinition` the registry reads |
| `./locales` | The `Churches` namespace |
| `./permissions` | The resources this app lets a role be granted |
| `./queries` | Church access, church creation, role storage and per-church app enablement |
| `./roles` | The built-in role names, how a role is resolved and what it grants |
| `./ui/web` | The church dashboard, its list, its create form and its app list |
| `./validations` | Zod schemas shared by forms and server actions |

## Roles

Two roles are built in: `admin`, holding everything the church's running apps
declare, and `member`, holding nothing until it is configured. Anything else is
a custom role the church defines in `church_role`, in the same grant shape an
organization role uses, so one editor and one rule serve both levels.

Membership is per church, so belonging to the organization grants nothing on
its own — except to its owner and admins, who resolve as church admins
everywhere their organization runs a church and so cannot be locked out.
`resolveChurchRole` is where that rule lives.

A grant is narrowed to the apps the church actually runs, so a permission for
an app it switched off decides nothing while leaving the stored grant intact
for when the app comes back.

The UI takes the client's server actions as props, and the app list and role
editor receive each app's labels already translated, since an app's catalogue
belongs to the package that owns it. Routes stay in the client:
`src/web/src/app` keeps thin wrappers around `./ui/web`. This app has no
portable UI yet, so it ships no `./ui`.
