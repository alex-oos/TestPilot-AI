#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
umask 077
destination="${1:?Specify an absolute backup directory outside the repository}"
[[ "$destination" = /* ]] || exit 2
mkdir -p "$destination"
docker compose stop backend
trap 'docker compose start backend' EXIT
docker compose run --rm --no-deps -T backend tar -C /app -czf - data uploads > "$destination/testpilot-$(date +%Y%m%d-%H%M%S).tar.gz"
