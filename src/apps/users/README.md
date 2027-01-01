# @sundae/app-users

Accounts, sessions and sign-in. Everything else in Sundae hangs off a user.

This is a **platform app**: its definition sets `required`, so every deployment
offers it whether or not `sundae.config.ts` names it, and no church can switch
it off.

| Entry point | Holds |
| --- | --- |
| `./db` | `user`, `session`, `account` and `verification` |
| `./queries` | Account lookup and workspace preferences |
| `./definition` | The `AppDefinition` the registry reads |
| `./locales` | The `Users`, `SignIn`, `SignUp` and `UserProfile` namespaces |
| `./ui` | `UsersAuthProvider`, `useUsersAuth` and the page metadata builders |
| `./ui/web` | Sign-in, sign-up, sign-out, the avatar and the profile |
| `./validations` | Zod schemas shared by forms and server actions |

Better Auth owns these tables; keep their names and columns in sync with its
[core schema](https://www.better-auth.com/docs/concepts/database#core-schema).
The user row also holds `last_organization_id` and `last_church_id`. These
preferences help the client choose a landing page across sign-ins. Each tab
gets its workspace from the URL and checks membership independently.

The forms never import an auth library. A client mounts `UsersAuthProvider`
with its own sign-in, sign-up, verification and sign-out calls, and links go through
`@sundae/design-system/navigation`. Routes stay in the client: `src/web/src/app`
keeps thin wrappers around `./ui` and `./ui/web`.
