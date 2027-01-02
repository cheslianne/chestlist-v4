# syntax=docker/dockerfile:1
# =============================================================================
# Chestlist v4 — Single-Container Polyglot Dockerfile (Render Free Tier ₱0/mo)
# Stage 1: Compiles Dart 3 AOT binary (~7.7 MB, ~25 MB RAM, glibc Linux x64)
# Stage 2: Builds React 19 + Modern CSS SPA & compiled Hono v4 ESM bundle
# Stage 3: Minimal Debian runtime (node:22-slim) running both on loopback
# =============================================================================

# --- Stage 1: Dart 3 AOT Build -----------------------------------------------
FROM dart:stable AS dart-builder
WORKDIR /build

COPY packages/chestlist_dart/pubspec.* packages/chestlist_dart/
COPY services/dart-engine/pubspec.* services/dart-engine/

WORKDIR /build/packages/chestlist_dart
RUN dart pub get

WORKDIR /build/services/dart-engine
RUN dart pub get

WORKDIR /build
COPY packages/chestlist_dart/ packages/chestlist_dart/
COPY services/dart-engine/ services/dart-engine/

WORKDIR /build/services/dart-engine
RUN mkdir -p build && dart compile exe bin/server.dart -o /build/dart-engine

# --- Stage 2: Node 22 Web & API Build ----------------------------------------
FROM node:22-slim AS node-builder
WORKDIR /app

COPY package.json package-lock.json ./
COPY packages/domain/package.json ./packages/domain/package.json
COPY packages/design-system/package.json ./packages/design-system/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/web-svelte/package.json ./apps/web-svelte/package.json
RUN npm ci

COPY tsconfig*.json ./
COPY packages/domain ./packages/domain
COPY packages/design-system ./packages/design-system
COPY apps ./apps

ARG VITE_SUPABASE_URL=""
ARG VITE_SUPABASE_ANON_KEY=""
ARG VITE_SPOTIFY_CLIENT_ID=""
ARG VITE_ENABLED_OAUTH_PROVIDERS=""
ARG VITE_SIGNUPS_OPEN="false"
ARG VITE_ENABLE_DEMO_MODE="false"

ENV VITE_SUPABASE_URL=$VITE_SUPABASE_URL \
    VITE_SUPABASE_ANON_KEY=$VITE_SUPABASE_ANON_KEY \
    VITE_SPOTIFY_CLIENT_ID=$VITE_SPOTIFY_CLIENT_ID \
    VITE_ENABLED_OAUTH_PROVIDERS=$VITE_ENABLED_OAUTH_PROVIDERS \
    VITE_SIGNUPS_OPEN=$VITE_SIGNUPS_OPEN \
    VITE_ENABLE_DEMO_MODE=$VITE_ENABLE_DEMO_MODE

RUN npm run build

# --- Stage 3: Minimal Dual-Runtime Production Image (Debian glibc) -----------
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DART_ENGINE_HOST=127.0.0.1 \
    DART_ENGINE_PORT=4001 \
    DART_ENGINE_URL=http://127.0.0.1:4001

RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json ./
COPY packages/domain/package.json ./packages/domain/package.json
COPY packages/design-system/package.json ./packages/design-system/package.json
COPY apps/api/package.json ./apps/api/package.json
COPY apps/web/package.json ./apps/web/package.json
COPY apps/web-svelte/package.json ./apps/web-svelte/package.json
RUN npm ci --omit=dev && npm cache clean --force

COPY --from=dart-builder /build/dart-engine /app/bin/dart-engine
COPY --from=node-builder /app/dist ./dist
COPY --from=node-builder /app/apps/api/dist ./apps/api/dist
COPY docker/entrypoint.sh /app/docker/entrypoint.sh

RUN chmod +x /app/bin/dart-engine /app/docker/entrypoint.sh

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

ENTRYPOINT ["/app/docker/entrypoint.sh"]
