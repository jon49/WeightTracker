#!/usr/bin/env bash
# Runs the native client's tests against a real, throwaway ImageBase server:
# the account calls in native/core/server_test.v (deleting an account). The
# server runs on an empty data dir that is deleted afterwards, so no real data
# is read or written. Needs sqlite3 on PATH and what ../ImageBase builds with.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
IMAGEBASE="$(cd "${IMAGEBASE:-$ROOT/../ImageBase}" && pwd)"
PORT="${WEIGHT_TEST_PORT:-4013}"
DATA="$(mktemp -d)"

(cd "$IMAGEBASE" && source tasks/goose-env.sh && make build >/dev/null)

"$IMAGEBASE/server/imagebase" --data "$DATA" --address "localhost:$PORT" --dev \
  >"$DATA/server.log" 2>&1 &
SERVER=$!
trap 'kill $SERVER 2>/dev/null; wait $SERVER 2>/dev/null; rm -rf "$DATA"' EXIT

for _ in $(seq 50); do
  curl -s -o /dev/null "http://localhost:$PORT/api/healthcheck" && break
  sleep 0.2
done

cd "$ROOT/native"
WEIGHT_TEST_SERVER="http://localhost:$PORT" WEIGHT_TEST_DB="$DATA/imagebase.db" \
  "${V:-v}" -stats test core
