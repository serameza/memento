#!/usr/bin/env bash
# Writes .env with random secrets (once), then builds and starts Memento.
set -euo pipefail
cd "$(dirname "$0")"

command -v docker >/dev/null || { echo "Docker is required: https://docs.docker.com/get-docker/" >&2; exit 1; }
docker compose version >/dev/null 2>&1 || { echo "Docker Compose v2 is required." >&2; exit 1; }
docker info >/dev/null 2>&1 || {
  echo "Docker is not running, or your user may not use it. Start it, or see https://docs.docker.com/engine/install/linux-postinstall/" >&2
  exit 1
}

if [ -f .env ]; then
  echo ".env already exists: keeping it."
else
  url="${MEMENTO_URL:-http://localhost:${APP_PORT:-3000}}"
  secret() { od -An -N32 -tx1 /dev/urandom | tr -d ' \n'; }
  umask 077
  sed \
    -e "s|^NEXTAUTH_URL=.*|NEXTAUTH_URL=${url%/}|" \
    -e "s|^APP_PORT=.*|APP_PORT=${APP_PORT:-3000}|" \
    -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(secret)|" \
    -e "s|^NEXTAUTH_SECRET=.*|NEXTAUTH_SECRET=$(secret)|" \
    -e "s|^MASTER_ENCRYPTION_KEY=.*|MASTER_ENCRYPTION_KEY=$(secret)|" \
    -e "s|^CRON_SECRET=.*|CRON_SECRET=$(secret)|" \
    .env.example > .env
  echo ".env written for ${url%/}"
fi

docker compose up -d --build
echo
echo "Memento starts in a minute or two at $(sed -n 's/^NEXTAUTH_URL=//p' .env)"
echo "Open it and create your account: the first account is the administrator."
