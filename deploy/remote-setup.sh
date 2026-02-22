#!/usr/bin/env bash
set -euo pipefail

if [[ $# -lt 3 ]]; then
  echo "Usage: $0 <server_host> <server_user> <domain> [tls_email] [db_password]"
  echo "Example: $0 132.226.10.10 ubuntu app.example.com me@example.com"
  exit 1
fi

SERVER_HOST="$1"
SERVER_USER="$2"
DOMAIN="$3"
TLS_EMAIL="${4:-}"
DB_PASSWORD="${5:-$(tr -dc 'A-Za-z0-9' </dev/urandom | head -c 32)}"

SSH_TARGET="${SERVER_USER}@${SERVER_HOST}"

echo "==> Remote bootstrap: ${SSH_TARGET}"

ssh -o StrictHostKeyChecking=accept-new "$SSH_TARGET" "DOMAIN='$DOMAIN' TLS_EMAIL='$TLS_EMAIL' DB_PASSWORD='$DB_PASSWORD' bash -s" <<'REMOTE'
set -euo pipefail

if [[ -z "${DOMAIN:-}" ]]; then
  echo "DOMAIN is required"
  exit 1
fi

sudo apt-get update
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y \
  nginx ufw fail2ban certbot python3-certbot-nginx \
  docker.io docker-compose

sudo systemctl enable docker
sudo systemctl restart docker

sudo mkdir -p /var/www/younseok/current
sudo chown -R www-data:www-data /var/www/younseok

sudo tee /etc/nginx/sites-available/younseok >/dev/null <<NGINX
server {
    listen 80;
    listen [::]:80;
    server_name ${DOMAIN};

    root /var/www/younseok/current;
    index index.html;

    location / {
        try_files \$uri \$uri/ /index.html;
    }

    location ~* \\.(?:css|js|mjs|map|jpg|jpeg|gif|png|svg|ico|webp|woff2?)\$ {
        expires 7d;
        add_header Cache-Control "public, no-transform";
    }
}
NGINX

sudo ln -sfn /etc/nginx/sites-available/younseok /etc/nginx/sites-enabled/younseok
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t
sudo systemctl enable nginx
sudo systemctl restart nginx

sudo ufw allow OpenSSH
sudo ufw allow 80/tcp
sudo ufw allow 443/tcp
sudo ufw --force enable

sudo systemctl enable fail2ban
sudo systemctl restart fail2ban

sudo install -d -m 0755 /opt/younseok-db
sudo install -d -m 0755 /var/backups/younseok-db

sudo tee /opt/younseok-db/.env >/dev/null <<ENVVARS
POSTGRES_DB=younseok
POSTGRES_USER=younseok
POSTGRES_PASSWORD=${DB_PASSWORD}
ENVVARS

sudo tee /opt/younseok-db/docker-compose.yml >/dev/null <<COMPOSE
services:
  postgres:
    image: postgres:16-alpine
    container_name: younseok-postgres
    restart: unless-stopped
    environment:
      POSTGRES_DB: \${POSTGRES_DB}
      POSTGRES_USER: \${POSTGRES_USER}
      POSTGRES_PASSWORD: \${POSTGRES_PASSWORD}
    ports:
      - "127.0.0.1:5432:5432"
    volumes:
      - /opt/younseok-db/data:/var/lib/postgresql/data
COMPOSE

sudo docker-compose --env-file /opt/younseok-db/.env -f /opt/younseok-db/docker-compose.yml up -d

sudo tee /usr/local/bin/younseok-db-backup >/dev/null <<'BACKUP'
#!/usr/bin/env bash
set -euo pipefail

ENV_FILE="/opt/younseok-db/.env"
BACKUP_DIR="/var/backups/younseok-db"
TS="$(date +%Y%m%d-%H%M%S)"

# shellcheck disable=SC1090
source "$ENV_FILE"

mkdir -p "$BACKUP_DIR"
docker exec younseok-postgres pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > "$BACKUP_DIR/${POSTGRES_DB}-${TS}.sql.gz"
find "$BACKUP_DIR" -type f -name '*.sql.gz' -mtime +14 -delete
BACKUP

sudo chmod +x /usr/local/bin/younseok-db-backup

sudo tee /etc/cron.d/younseok-db-backup >/dev/null <<CRON
30 3 * * * root /usr/local/bin/younseok-db-backup
CRON

if [[ -n "${TLS_EMAIL:-}" ]]; then
  sudo certbot --nginx --agree-tos --redirect --non-interactive -m "$TLS_EMAIL" -d "$DOMAIN"
fi
REMOTE

echo "==> Bootstrap complete"
echo "DB name: younseok"
echo "DB user: younseok"
echo "DB password: $DB_PASSWORD"
echo "DB host from server: 127.0.0.1"
echo "DB port: 5432"

if [[ -z "$TLS_EMAIL" ]]; then
  echo "TLS not issued yet. Re-run with email once DNS A record points to server."
fi
