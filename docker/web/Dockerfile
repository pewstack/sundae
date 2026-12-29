# syntax=docker/dockerfile:1

# One file for both stacks, so the development container and the deployed
# image never drift apart.

FROM node:26-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
RUN npm install --global corepack@latest \
  && corepack enable
RUN apt-get update \
  && apt-get install --no-install-recommends --yes ca-certificates curl git \
  && rm -rf /var/lib/apt/lists/*
WORKDIR /app

# Manifests only, so the production build reinstalls the workspace when the
# lockfile changes rather than on every edit to a component.
FROM base AS manifests
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY src/web/package.json ./src/web/
COPY src/libs/package.json ./src/libs/
COPY src/design-system/package.json ./src/design-system/
COPY src/apps/churches/package.json ./src/apps/churches/
COPY src/apps/counter/package.json ./src/apps/counter/
COPY src/apps/organizations/package.json ./src/apps/organizations/
COPY src/apps/planner/package.json ./src/apps/planner/
COPY src/apps/songs/package.json ./src/apps/songs/
COPY src/apps/users/package.json ./src/apps/users/

# The source tree and every `node_modules` arrive as mounts at runtime, so this
# stage carries no dependencies: anything installed here would be shadowed by
# the volumes. The entrypoint installs once into them instead.
FROM base AS development
# Keep the store inside the dependency volume. Hard links cannot cross mounts,
# so a store in the image layer would make pnpm rebuild `node_modules` on every
# start; this way the first install primes the volume and later ones are a no-op.
ENV npm_config_store_dir=/app/node_modules/.pnpm-store
COPY docker/web/entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh
EXPOSE 3000
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]

# Builds the standalone server. The production image below copies its
# migration tooling from this stage, and the compose file's `tools` service
# runs ad-hoc scripts against it directly.
FROM manifests AS builder
RUN pnpm install --frozen-lockfile
COPY . .
# `next.config.ts` imports `Env`, which validates on import. The server-side
# values here are placeholders; the production container supplies the real ones
# at runtime.
ENV NEXT_OUTPUT_STANDALONE=true
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV BETTER_AUTH_SECRET=build-only-secret-replaced-at-runtime-0123456789
# Nothing is uploaded during a build, and the `file` driver asks for no bucket
# credentials to stand in for. The deployment sets the driver it wants at run time.
ENV STORAGE_DRIVER=file
# `NEXT_PUBLIC_*` values are inlined everywhere they're referenced, including
# server-side code, so a published image cannot carry a real domain: every
# self-hosted deployment needs its own. The placeholder below stands in for
# NEXT_PUBLIC_APP_URL instead, and entrypoint.prod.sh swaps it for the real
# value the deployment sets at container start, so one built image works for
# any domain.
ARG NEXT_PUBLIC_APP_URL=http://app-url-placeholder.invalid
ARG NEXT_PUBLIC_LOGGING_LEVEL=info
ARG NEXT_PUBLIC_SENTRY_DISABLED=true
ENV NEXT_PUBLIC_APP_URL=$NEXT_PUBLIC_APP_URL
ENV NEXT_PUBLIC_LOGGING_LEVEL=$NEXT_PUBLIC_LOGGING_LEVEL
ENV NEXT_PUBLIC_SENTRY_DISABLED=$NEXT_PUBLIC_SENTRY_DISABLED
RUN pnpm --filter @sundae/web exec next build

FROM base AS production
ENV NODE_ENV=production
ENV PORT=3000
ENV HOSTNAME=0.0.0.0
COPY --from=builder --chown=node:node /app/src/web/.next/standalone ./
COPY --from=builder --chown=node:node /app/src/web/.next/static ./src/web/.next/static
COPY --from=builder --chown=node:node /app/src/web/public ./src/web/public
# Lets the entrypoint bring the schema up to date itself, so a redeploy never
# depends on a separate step being run alongside it. Installed into its own
# prefix rather than `/app`: an `npm install` run against the app's own
# node_modules, which Next's standalone output already populated, prunes it
# back down to what a plain install would produce and drops dependencies the
# server needs, like `pg`. `drizzle.config.ts` imports `drizzle-kit`, and
# `drizzle-kit migrate` in turn requires `drizzle-orm` and a Postgres driver
# alongside it; keep all three versions in sync with the root package.json's
# devDependencies.
RUN npm install --prefix /app/.migrate drizzle-kit@0.31.11 drizzle-orm@0.45.4 pg@8.23.1 --no-save \
  && chown -R node:node /app/.migrate
COPY --from=builder --chown=node:node /app/migrations ./.migrate/migrations
COPY --from=builder --chown=node:node /app/drizzle.config.ts ./.migrate/drizzle.config.ts
COPY --chown=node:node docker/web/migrate.mjs ./.migrate/migrate.mjs
COPY docker/web/entrypoint.prod.sh /usr/local/bin/entrypoint.prod.sh
RUN chmod +x /usr/local/bin/entrypoint.prod.sh
# Where `STORAGE_DRIVER=file` writes. Created here and owned by the user the
# server runs as, so a named volume mounted over it inherits that ownership
# instead of arriving as root's.
RUN mkdir -p /data/storage && chown node:node /data/storage
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD curl --fail http://localhost:3000/ || exit 1
ENTRYPOINT ["/usr/local/bin/entrypoint.prod.sh"]
