#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <server_host> <server_user> <backup_file.sql.gz>"
  echo "Example: $0 132.226.10.10 ubuntu ./younseok-20260221-033000.sql.gz"
  exit 1
fi

SERVER_HOST="$1"
SERVER_USER="$2"
BACKUP_FILE="$3"
SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"

if [[ ! -f "$BACKUP_FILE" ]]; then
  echo "Backup file not found: $BACKUP_FILE"
  exit 1
fi

scp "$BACKUP_FILE" "$SSH_TARGET:/tmp/younseok-restore.sql.gz"
ssh "$SSH_TARGET" "sudo sh -lc 'set -e; source /opt/younseok-db/.env; gunzip -c /tmp/younseok-restore.sql.gz | docker exec -i younseok-postgres psql -U \"\$POSTGRES_USER\" -d \"\$POSTGRES_DB\"; rm -f /tmp/younseok-restore.sql.gz'"

echo "Restore complete"
