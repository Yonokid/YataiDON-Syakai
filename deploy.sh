#!/usr/bin/env bash
# Upload costumes (gitignored, served from /srv/static/syakai-costumes), then deploy hiroba + syakai
# together from GitHub (push first). Needs the "hiroba" host in ~/.ssh/config.
set -euo pipefail
cd "$(dirname "$0")"
rsync -az --chmod=D755,F644 public/costumes/ hiroba:/srv/static/syakai-costumes/
exec ../hiroba/deploy.sh
