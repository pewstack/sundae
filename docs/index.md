# Sundae

Sundae is an open source alternative to Planning Center, built for churches. It covers the church management work a church does every week: scheduling, people and volunteers, services, check-ins and calendars.

Sundae is not a vibe-coded clone. It is a deliberate, community-driven effort to build a modular platform that churches and ministries are free to use. It is written by software engineers who use AI responsibly and who carry hands-on responsibilities in ministry themselves.

Churches differ, so Sundae is modular by design:

- **Administration belongs to the platform.** One account can belong to several churches. Each organization manages its own members and roles.
- **Product apps are optional.** A deployment chooses which apps to run in `sundae.config.ts`. The roadmap proposes separate Songs, Services and People apps that work together when enabled.
- **Logic is written once.** Validations, the platform database schema and the configuration contract live in a platform-neutral core that any client can reuse.
- **Clients are interchangeable surfaces.** The web client exists today and a mobile client is planned, both reading the same core, apps and configuration.

See the [development roadmap](/roadmap) for the proposed path to v1 and the first tasks contributors can pick up.

New to the project? Start with [Getting started](/getting-started), see how the pieces fit in [Architecture](/architecture), or learn how to extend it under [Contributing](/contributing/adding-an-app).

Sundae is licensed under the AGPL-3.0.
