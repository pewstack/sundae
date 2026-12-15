# mobile

Placeholder for the React Native (Expo) client. Nothing is scaffolded yet.

When it lands it becomes a workspace alongside `src/web/`, consuming the same
`@sundae/core` package, the same `@sundae/app-*` packages and the same
`sundae.config.ts`. Keep it a sibling of `src/web/` rather than a folder inside
it: the two clients share code through `src/apps/` and `src/packages/`, never
through each other.

See the "Adding a client" section of the repository `README.md`.
