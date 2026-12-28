# =============================================================================
# Chestlist v4 — Single-Container Polyglot Dockerfile (Render Free Tier ₱0/mo)
# Stage 1: Compiles Dart 3 AOT binary (~12 MB, ~25 MB RAM)
# Stage 2: Builds Node 22 + React 19 SPA + Hono v4 ESM bundle
# Stage 3: Minimal runtime running both on same-origin loopback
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
RUN dart compile exe bin/server.dart -o /build/dart-engine

# --- Stage 2: Node 22 Web & API Build ----------------------------------------
FROM node:22-slim AS node-builder
WORKDIR /app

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

COPY package*.json ./
COPY packages/ packages/
COPY apps/ apps/

RUN if [ -f package.json ]; then npm ci --include=dev && npm run build; else mkdir -p dist apps/api/dist; fi

# --- Stage 3: Minimal Dual-Runtime Production Image --------------------------
FROM node:22-slim AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    PORT=3000 \
    DART_ENGINE_HOST=127.0.0.1 \
    DART_ENGINE_PORT=4001 \
    DART_ENGINE_URL=http://127.0.0.1:4001

# Required shared libs for Dart AOT binary + healthcheck curl
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*

# Copy compiled Dart 3 AOT binary + Dart runtime shared libraries if needed
COPY --from=dart-builder /build/dart-engine /app/bin/dart-engine

# Copy Node production artifacts
COPY --from=node-builder /app/dist /app/dist
COPY --from=node-builder /app/apps/api/dist /app/apps/api/dist
COPY --from=node-builder /app/package*.json ./

COPY docker/entrypoint.sh /app/docker/entrypoint.sh
RUN chmod +x /app/bin/dart-engine /app/docker/entrypoint.sh

USER node
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD curl -fsS http://127.0.0.1:${PORT}/api/health || exit 1

ENTRYPOINT ["/app/docker/entrypoint.sh"]
