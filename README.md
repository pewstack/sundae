<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/web/public/brand/sundae-on-dark.svg">
    <img alt="Sundae" src="src/web/public/brand/sundae.svg" width="210">
  </picture>
</h1>

[![Coverage](https://raw.githubusercontent.com/pewstack/sundae/badges/coverage.svg)](https://github.com/pewstack/sundae/actions/workflows/CI.yml)
[![Try the online demo](https://img.shields.io/badge/demo-try_it_online-6366f1)](https://sundae-demo.gingernest.com/)

Sundae is an open source alternative to Planning Center, built for churches. It covers the church management work a church does every week: scheduling, people and volunteers, services, check-ins and calendars.

Sundae is not a vibe-coded clone. It is a deliberate, community-driven effort to build a modular platform that churches and ministries are free to use. It is written by software engineers who use AI responsibly and who carry hands-on responsibilities in ministry themselves.

We start simple, with the core apps only. Because the platform is modular, the intention is to grow into more areas over time, but only when it can be done right: deliberately and at a high quality.

## Documentation

See the [development roadmap](docs/roadmap.md) for the proposed path to v1. Getting started, architecture and contributing guides are in the [documentation](https://pewstack.github.io/sundae/), sourced from [`docs/`](docs). Explore the [First Light design system](https://pewstack.github.io/sundae/design-system/) in Storybook.

With [mise](https://mise.jdx.dev) and Docker installed, `mise run dev` starts the web app at `http://localhost:3000` together with PostgreSQL and S3-compatible storage. Open the [Mailpit inbox](docs/local-setup.md#local-email) at `http://localhost:8025` to read development emails. [Storybook](docs/contributing/components.md) runs on the host with `mise run dev:storybook`, at `http://localhost:6006`. See [local setup](docs/local-setup.md) for the Docker-free alternative.

## License

AGPL-3.0. See [LICENSE](LICENSE). Built on [Next.js Boilerplate](https://github.com/ixartz/Next-js-Boilerplate); portions derived from it remain under the MIT license, see [LICENSE-MIT](LICENSE-MIT).
