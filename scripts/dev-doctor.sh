#!/usr/bin/env bash
set -euo pipefail

PORT="5173"
URL="http://127.0.0.1:${PORT}"

echo "[doctor] checking listener"
if lsof -iTCP:"$PORT" -sTCP:LISTEN -nP; then
  echo "[doctor] listener ok"
else
  echo "[doctor] no listener on $PORT"
  exit 1
fi

echo "[doctor] checking HTTP"
STATUS="$(curl -s -o /dev/null -w "%{http_code}" "$URL" || true)"
if [[ "$STATUS" == "200" ]]; then
  echo "[doctor] http ok: $URL"
else
  echo "[doctor] http failed: status=$STATUS"
  exit 1
fi
