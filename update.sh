#!/usr/bin/env bash
# Get the latest code from GitHub and publish Calm to its website folder.
# Usage (in WHM Terminal):  /opt/calm/update.sh
set -e
cd "$(dirname "$0")"

if [ ! -f .env ]; then
  echo "✗ No settings file yet. Run:  cp .env.example .env && nano .env"
  exit 1
fi
# shellcheck disable=SC1091
source .env

if [ -z "$DOCROOT" ] || [ ! -d "$DOCROOT" ]; then
  echo "✗ DOCROOT in .env isn't a folder: '$DOCROOT'"
  echo "  Find it with:  ls -d /home/*/public_html/calm.simonhannabuss.co.uk"
  exit 1
fi

if [ "$CALM_UPDATED" != "1" ]; then
  echo "1/4  Getting the latest code..."
  git pull --ff-only
  # Run the freshly pulled copy of this script, in case it changed.
  CALM_UPDATED=1 exec "$0" "$@"
fi

echo "2/4  Building the app (takes a minute)..."
rm -rf dist
NODE_MAJOR="$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null || echo 0)"
if [ "$NODE_MAJOR" -ge 20 ]; then
  npm ci --no-audit --no-fund >/tmp/calm-build.log 2>&1 && npm run build >>/tmp/calm-build.log 2>&1
else
  # No Node on the server: build inside a temporary container (Podman), like Tools.
  docker run --rm -v "$PWD":/app:Z -w /app docker.io/library/node:22-alpine \
    sh -c "npm ci --no-audit --no-fund && npm run build" >/tmp/calm-build.log 2>&1
fi || { echo "✗ The build failed. See:  tail -40 /tmp/calm-build.log"; exit 1; }
[ -f dist/index.html ] || { echo "✗ The build made no dist/index.html. See /tmp/calm-build.log"; exit 1; }

echo "3/4  Publishing to $DOCROOT ..."
# Keep the folder's owner (the cPanel user), so the web server can read the files.
OWNER="$(stat -c '%U:%G' "$DOCROOT")"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.well-known' dist/ "$DOCROOT"/
else
  find "$DOCROOT" -mindepth 1 -maxdepth 1 ! -name '.well-known' -exec rm -rf {} +
  cp -a dist/. "$DOCROOT"/
fi
chown -R "$OWNER" "$DOCROOT"
find "$DOCROOT" -type d -exec chmod 755 {} +
find "$DOCROOT" -type f -exec chmod 644 {} +

echo "4/4  Checking it's live..."
if curl -fsI "${SITE_URL:-https://calm.simonhannabuss.co.uk}" >/dev/null 2>&1; then
  echo ""
  echo "✓ Calm is live: ${SITE_URL:-https://calm.simonhannabuss.co.uk}"
else
  echo ""
  echo "⚠ Published, but the site didn't answer over HTTPS yet."
  echo "  If this is the first time: check the DNS and run AutoSSL (README, steps 2 and 3)."
fi
