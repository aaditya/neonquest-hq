# NeonQuest HQ — Armagetron Advanced + Node RPG layer
#
# Two-stage build:
#   1) build  — install deps, generate Prisma client, compile TypeScript
#   2) final  — codefossa/armagetronad base + bundled Node runtime + our dist
#
# Platform note: codefossa/armagetronad is amd64-only. The `platform:` field
# in docker-compose.yml pins build + runtime to linux/amd64, so we deliberately
# do NOT use `FROM --platform=linux/amd64` here. Hardcoding the platform in a
# FROM line trips both BuildKit's FromPlatformFlagConstDisallowed lint and the
# docker-language-server check.

# ============================================================================
# Stage 1: build the Node app on Alpine (latest LTS, fast, small)
# ============================================================================
FROM node:lts-alpine AS build
WORKDIR /build

# The final image runs on Fedora (codefossa/armagetronad). We need both
# Prisma engines to target rhel-openssl-3.0.x:
#   * Query engine  — declared via binaryTargets in prisma/schema.prisma,
#                     downloaded by `prisma generate` below.
#   * Schema engine — used by `prisma migrate deploy` at container start,
#                     downloaded by npm's prisma postinstall. Steer it with
#                     the PRISMA_CLI_BINARY_TARGETS env var.
ENV PRISMA_CLI_BINARY_TARGETS=rhel-openssl-3.0.x

COPY package.json package-lock.json* ./
RUN npm install --no-audit --no-fund

COPY tsconfig.json ./
COPY prisma ./prisma
COPY src ./src

RUN npx prisma generate
RUN npm run build

# Trim devDependencies for the final image (keeps prisma + @prisma/client
# because they live in `dependencies` so prisma migrate deploy can run at boot).
RUN npm prune --omit=dev

# ============================================================================
# Stage 2: armagetron + node runtime
# ============================================================================
FROM codefossa/armagetronad:latest

USER root

# Install Node LTS into the Fedora-based final image. The build stage's
# Node is Alpine/musl and can't run here, so we drop in a glibc-linked tarball
# from nodejs.org. Bump NODE_VERSION to the latest 22.x (or 24.x) LTS release
# when you want to refresh; the URL pattern is stable.
ARG NODE_VERSION=22.11.0
RUN dnf install -y curl tar xz \
    && curl -fsSL "https://nodejs.org/dist/v${NODE_VERSION}/node-v${NODE_VERSION}-linux-x64.tar.xz" \
       | tar -xJ -C /opt \
    && ln -s "/opt/node-v${NODE_VERSION}-linux-x64/bin/node" /usr/local/bin/node \
    && ln -s "/opt/node-v${NODE_VERSION}-linux-x64/bin/npx" /usr/local/bin/npx \
    && dnf clean all

# Our Node bundle
WORKDIR /app/nq
COPY --from=build /build/dist ./dist
COPY --from=build /build/node_modules ./node_modules
COPY --from=build /build/prisma ./prisma
COPY --from=build /build/package.json ./package.json

# Logs directory: Winston writes here, bind-mounted by docker-compose so the
# file is visible on the host. Pre-create with permissive ownership since
# codefossa switches to tronuser (uid 1000) before our script runs.
RUN mkdir -p /app/nq/logs && chown -R 1000:1000 /app/nq/logs && chmod 755 /app/nq/logs

# Armagetron config
COPY arma-cfg/settings_custom.cfg /app/server/server/settings/settings_custom.cfg
COPY arma-cfg/server_info.cfg     /app/server/server/settings/server_info.cfg
COPY arma-cfg/script.cfg          /app/server/server/settings/script.cfg
COPY arma-cfg/everytime.cfg       /app/server/server/settings/everytime.cfg
COPY arma-cfg/styles/             /app/server/server/settings/styles/

# The wrapper Armagetron's SPAWN_SCRIPT invokes
COPY docker/rpg_wrapper.sh /app/server/server/scripts/rpg_wrapper.sh
RUN chmod +x /app/server/server/scripts/rpg_wrapper.sh

# Entrypoint: run migrations, then hand off to Armagetron
COPY docker/entrypoint.sh /app/entrypoint.sh
RUN chmod +x /app/entrypoint.sh

EXPOSE 4534/udp

ENTRYPOINT ["/app/entrypoint.sh"]
