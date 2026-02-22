#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 2 ]]; then
  echo "Usage: $0 <server_host> <server_user> [local_port]"
  echo "Example: $0 132.226.10.10 ubuntu 5433"
  exit 1
fi

SERVER_HOST="$1"
SERVER_USER="$2"
LOCAL_PORT="${3:-5433}"

echo "SSH tunnel open: localhost:${LOCAL_PORT} -> ${SERVER_HOST}:5432"
echo "Use: psql postgresql://younseok:<password>@localhost:${LOCAL_PORT}/younseok"
ssh -N -L "${LOCAL_PORT}:127.0.0.1:5432" "${SERVER_USER}@${SERVER_HOST}"
