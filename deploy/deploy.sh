#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <server_host> <server_user>"
  echo "Example: $0 132.226.10.10 ubuntu"
  exit 1
fi

SERVER_HOST="$1"
SERVER_USER="$2"
SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"
APP_NAME="younseok"
TS="$(date +%Y%m%d%H%M%S)"
REMOTE_TMP="/tmp/${APP_NAME}-${TS}"
REMOTE_RELEASE="/var/www/${APP_NAME}/releases/${TS}"
REMOTE_CURRENT="/var/www/${APP_NAME}/current"

echo "==> Building app"
npm ci
npm run build

echo "==> Uploading dist to ${SSH_TARGET}:${REMOTE_TMP}"
ssh -o StrictHostKeyChecking=accept-new "$SSH_TARGET" "mkdir -p '$REMOTE_TMP'"
rsync -az --delete dist/ "$SSH_TARGET:$REMOTE_TMP/"

echo "==> Activating release ${TS}"
ssh "$SSH_TARGET" "sudo mkdir -p /var/www/${APP_NAME}/releases && sudo mv '$REMOTE_TMP' '$REMOTE_RELEASE' && sudo ln -sfn '$REMOTE_RELEASE' '$REMOTE_CURRENT' && sudo chown -R www-data:www-data /var/www/${APP_NAME} && sudo nginx -t && sudo systemctl reload nginx"

echo "==> Deploy complete"
echo "Current release: $REMOTE_RELEASE"
