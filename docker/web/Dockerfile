# syntax=docker/dockerfile:1

# One file for both stacks, so the development container and the deployed
# image never drift apart.

FROM node:24-bookworm-slim AS base
ENV PNPM_HOME=/pnpm
ENV PATH=$PNPM_HOME:$PATH
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable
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

# Builds the standalone server, and carries drizzle-kit and the migration
# history so the production stack's `migrate` service can reuse this stage.
FROM manifests AS builder
RUN pnpm install --frozen-lockfile
COPY . .
# `next.config.ts` imports `Env`, which validates on import. The server-side
# values here are placeholders; the production container supplies the real ones
# at runtime.
ENV NEXT_OUTPUT_STANDALONE=true
ENV DATABASE_URL=postgresql://build:build@localhost:5432/build
ENV BETTER_AUTH_SECRET=build-only-secret-replaced-at-runtime-0123456789
ENV S3_STORAGE_ENDPOINT=http://localhost:8333
ENV S3_STORAGE_ACCESS_KEY_ID=build-only-access-key
ENV S3_STORAGE_SECRET_ACCESS_KEY=build-only-secret-key
# `NEXT_PUBLIC_*` values are inlined into the client bundle, so these are build
# inputs rather than runtime settings and the deployment must pass its own URL.
ARG NEXT_PUBLIC_APP_URL=http://localhost:3000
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
USER node
EXPOSE 3000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s --retries=5 \
  CMD curl --fail http://localhost:3000/ || exit 1
CMD ["node", "src/web/server.js"]
