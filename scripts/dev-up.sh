#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LOG_FILE="/tmp/younseok_vite.log"
PID_FILE="$ROOT_DIR/.vite-dev.pid"
PORT="5173"
URL="http://127.0.0.1:${PORT}"

if lsof -iTCP:"$PORT" -sTCP:LISTEN -nP >/dev/null 2>&1; then
  STATUS="$(curl -s -o /dev/null -w "%{http_code}" --max-time 2 "$URL" || true)"
  if [[ "$STATUS" == "200" ]]; then
    echo "[up] dev server already running on port $PORT"
    lsof -iTCP:"$PORT" -sTCP:LISTEN -nP
    exit 0
  fi

  echo "[up] stale listener detected on $PORT, cleaning up"
  PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN -nP || true)"
  if [[ -n "$PIDS" ]]; then
    for pid in $PIDS; do
      kill "$pid" >/dev/null 2>&1 || true
      sleep 0.2
      kill -9 "$pid" >/dev/null 2>&1 || true
    done
  fi
fi

cd "$ROOT_DIR"
nohup npm run dev >"$LOG_FILE" 2>&1 &
PID=$!
echo "$PID" > "$PID_FILE"

for _ in {1..40}; do
  if lsof -iTCP:"$PORT" -sTCP:LISTEN -nP >/dev/null 2>&1; then
    break
  fi
  sleep 0.25
done

if ! lsof -iTCP:"$PORT" -sTCP:LISTEN -nP >/dev/null 2>&1; then
  echo "[up] failed to start dev server"
  tail -n 80 "$LOG_FILE" || true
  exit 1
fi

STATUS="$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 "$URL" || true)"
if [[ "$STATUS" != "200" ]]; then
  echo "[up] listener started but HTTP check failed: status=$STATUS"
  tail -n 80 "$LOG_FILE" || true
  exit 1
fi

echo "[up] dev server started"
lsof -iTCP:"$PORT" -sTCP:LISTEN -nP

echo "[up] URLs"
rg "Local:|Network:" "$LOG_FILE" || true
