#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PID_FILE="$ROOT_DIR/.vite-dev.pid"
PORT="5173"

if [[ -f "$PID_FILE" ]]; then
  PID="$(cat "$PID_FILE")"
  if kill -0 "$PID" >/dev/null 2>&1; then
    kill "$PID" >/dev/null 2>&1 || true
    sleep 0.2
  fi
  rm -f "$PID_FILE"
fi

pkill -f "vite --host --port 5173 --strictPort" >/dev/null 2>&1 || true

PIDS="$(lsof -tiTCP:"$PORT" -sTCP:LISTEN -nP || true)"
if [[ -n "$PIDS" ]]; then
  for pid in $PIDS; do
    kill "$pid" >/dev/null 2>&1 || true
  done
  sleep 0.3
fi

if lsof -iTCP:"$PORT" -sTCP:LISTEN -nP >/dev/null 2>&1; then
  echo "[down] failed to stop server on $PORT"
  lsof -iTCP:"$PORT" -sTCP:LISTEN -nP
  exit 1
fi

echo "[down] dev server stopped"
