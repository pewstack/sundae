# Sundae

Sundae is an open source alternative to Planning Center, built for churches. It covers the church management work a church does every week: scheduling, people and volunteers, services, check-ins and calendars.

Sundae is not a vibe-coded clone. It is a deliberate, community-driven effort to build a modular platform that churches and ministries are free to use. It is written by software engineers who use AI responsibly and who carry hands-on responsibilities in ministry themselves.

Churches differ, so Sundae is modular by design:

- **Features are apps.** People, Services, Check-Ins, Calendar and the like are separate packages. A church runs only the ones it lists in `sundae.config.ts`. We start simple, with the core apps only. Because the platform is modular, the intention is to grow into more areas over time, but only when it can be done right: deliberately and at a high quality.
- **Logic is written once.** Validations, the platform database schema and the configuration contract live in a platform-neutral core that any client can reuse.
- **Clients are interchangeable surfaces.** The web client exists today and a mobile client is planned, both reading the same core, apps and configuration.

New to the project? Start with [Getting started](/getting-started), see how the pieces fit in [Architecture](/architecture), or learn how to extend it under [Contributing](/contributing/adding-an-app).

Explore [First Light in Storybook](https://pewstack.github.io/sundae/design-system/) or [contribute a component](/contributing/components).

Sundae is licensed under the AGPL-3.0.
