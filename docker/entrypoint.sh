#!/usr/bin/env bash
set -euo pipefail

# Generate an ephemeral per-boot shared secret between Hono (apps/api) and Dart (services/dart-engine)
if [ -z "${INTERNAL_ENGINE_SECRET:-}" ]; then
  export INTERNAL_ENGINE_SECRET="$(node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))")"
fi

export DART_ENGINE_HOST="${DART_ENGINE_HOST:-127.0.0.1}"
export DART_ENGINE_PORT="${DART_ENGINE_PORT:-4001}"
export DART_ENGINE_URL="http://${DART_ENGINE_HOST}:${DART_ENGINE_PORT}"

DART_PID=""
NODE_PID=""

cleanup() {
  echo "[chestlist-v4] Shutting down services..."
  if [ -n "${NODE_PID}" ] && kill -0 "${NODE_PID}" 2>/dev/null; then
    kill -TERM "${NODE_PID}" 2>/dev/null || true
    wait "${NODE_PID}" 2>/dev/null || true
  fi
  if [ -n "${DART_PID}" ] && kill -0 "${DART_PID}" 2>/dev/null; then
    kill -TERM "${DART_PID}" 2>/dev/null || true
    wait "${DART_PID}" 2>/dev/null || true
  fi
}

trap cleanup SIGTERM SIGINT

echo "[chestlist-v4] Starting Dart 3 AOT engine on ${DART_ENGINE_URL}..."
/app/bin/dart-engine &
DART_PID=$!

# Wait up to 10s for Dart engine loopback health
for _ in $(seq 1 40); do
  if curl -fsS "${DART_ENGINE_URL}/health" >/dev/null 2>&1; then
    echo "[chestlist-v4] Dart 3 AOT engine ready."
    break
  fi
  if ! kill -0 "${DART_PID}" 2>/dev/null; then
    echo "[chestlist-v4] Dart 3 AOT engine exited unexpectedly." >&2
    exit 1
  fi
  sleep 0.25
done

if [ -f /app/apps/api/dist/server.mjs ]; then
  echo "[chestlist-v4] Starting Hono v4 gateway on port ${PORT:-3000}..."
  node /app/apps/api/dist/server.mjs &
  NODE_PID=$!
  wait -n "${DART_PID}" "${NODE_PID}"
  EXIT_CODE=$?
  cleanup
  exit "${EXIT_CODE}"
else
  echo "[chestlist-v4] Hono bundle not present yet; keeping Dart 3 engine running."
  wait "${DART_PID}"
fi
