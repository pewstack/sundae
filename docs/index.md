# Sundae

Sundae is an open source alternative to Planning Center, built for churches. It covers the church management work a church does every week: scheduling, people and volunteers, services, check-ins and calendars.

It is a community-driven effort to build a modular platform churches and ministries are free to use, written by software engineers who carry hands-on responsibilities in ministry themselves.

Churches differ, so Sundae is modular by design. Administration belongs to the platform: one account can belong to several churches, and each organization manages its own members and roles. Product apps are optional — a deployment lists what it offers in `sundae.config.ts`, and each church chooses from that list. [Planner](./apps/planner/index.md) and [Songs](./apps/songs/index.md) work separately or together. See the [Planner roadmap](./apps/planner/roadmap.md) for current limits and pending field checks.

Every domain is an app, users and organizations and churches included. Each is a package owning its own tables, logic, translations and UI, carried by a platform-neutral framework. Clients are interchangeable surfaces on top: the web client exists today, a mobile client is planned, and both read the same apps, framework and configuration.

See the [development roadmap](/roadmap) for the proposed path to v1.

New to the project? Start with [Local setup](/local-setup), see how the pieces fit in [Architecture](/architecture), or learn how to extend it under [Contributing](/contributing/adding-an-app).

Explore [First Light in Storybook](https://pewstack.github.io/sundae/design-system/) or [contribute a component](/contributing/components).

Sundae is licensed under the AGPL-3.0.
