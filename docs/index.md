# Sundae

Sundae is an open source alternative to Planning Center, built for churches. It covers the church management work a church does every week: scheduling, people and volunteers, services, check-ins and calendars.

Sundae is not a vibe-coded clone. It is a deliberate, community-driven effort to build a modular platform that churches and ministries are free to use. It is written by software engineers who use AI responsibly and who carry hands-on responsibilities in ministry themselves.

Churches differ, so Sundae is modular by design:

- **Administration belongs to the platform.** One account can belong to several churches. Each organization manages its own members and roles.
- **Product apps are optional.** A deployment lists the apps it offers in `sundae.config.ts`. Each church chooses which of those apps to run. [Planner](./apps/planner/index.md) and [Songs](./apps/songs/index.md) work separately or together. See the [Planner roadmap](./apps/planner/roadmap.md) for current limits and pending field checks.
- **Every domain is an app.** Users, organizations and churches are packages like any other, each owning its own tables, logic, translations and UI. A platform-neutral framework holds only what carries them.
- **Clients are interchangeable surfaces.** The web client exists today and a mobile client is planned, both reading the same apps, framework and configuration.

See the [development roadmap](/roadmap) for the proposed path to v1.

New to the project? Start with [Local setup](/local-setup), see how the pieces fit in [Architecture](/architecture), or learn how to extend it under [Contributing](/contributing/adding-an-app).

Explore [First Light in Storybook](https://pewstack.github.io/sundae/design-system/) or [contribute a component](/contributing/components).

Sundae is licensed under the AGPL-3.0.
