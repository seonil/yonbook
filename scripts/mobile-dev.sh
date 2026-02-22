#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
PORT="5173"
LOCAL_URL="http://localhost:${PORT}"

cd "$ROOT_DIR"

if ! lsof -iTCP:"$PORT" -sTCP:LISTEN -nP >/dev/null 2>&1; then
  echo "[mobile] dev server not running. starting..."
  npm run up >/dev/null
fi

STATUS="$(curl -s -o /dev/null -w "%{http_code}" "http://127.0.0.1:${PORT}" || true)"
if [[ "$STATUS" != "200" ]]; then
  echo "[mobile] server is not healthy on port $PORT (status=$STATUS)"
  exit 1
fi

echo "[mobile] server ready"
echo "- local:   ${LOCAL_URL}"

IPS=()
for IFACE in en0 en1; do
  IP="$(ipconfig getifaddr "$IFACE" 2>/dev/null || true)"
  if [[ -n "$IP" ]]; then
    IPS+=("$IP")
  fi
done

if [[ ${#IPS[@]} -eq 0 ]]; then
  IP_FALLBACK="$(ifconfig | awk '/inet / {print $2}' | grep -v '^127\.' | head -n 1 || true)"
  if [[ -n "$IP_FALLBACK" ]]; then
    IPS+=("$IP_FALLBACK")
  fi
fi

if [[ ${#IPS[@]} -eq 0 ]]; then
  echo "[mobile] no LAN IP found. check Wi-Fi connection."
  exit 1
fi

echo "[mobile] phone access URLs"
for IP in "${IPS[@]}"; do
  echo "- http://${IP}:${PORT}"
done

echo "[mobile] checklist"
echo "1) Mac/Phone must be on the same Wi-Fi"
echo "2) Open URL with http (not https)"
echo "3) If not reachable, turn off VPN on both devices"
