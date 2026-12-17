#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
if [[ ! -f .env ]]; then
    ( set -o noclobber
      printf 'JWT_SECRET_KEY=%s\nTESTPILOT_ADMIN_PASSWORD=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 18)" > .env )
    echo "New database credentials saved in deploy/scripts/docker/.env"
fi
docker compose config --quiet
docker compose up -d --build --wait
docker compose exec -T gateway nginx -s reload
docker compose ps
