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

echo "1/3  Getting the latest code..."
git pull --ff-only

echo "2/3  Publishing to $DOCROOT ..."
# Keep the folder's owner (the cPanel user), so the web server can read the files.
OWNER="$(stat -c '%U:%G' "$DOCROOT")"
if command -v rsync >/dev/null 2>&1; then
  rsync -a --delete --exclude '.well-known' public/ "$DOCROOT"/
else
  find "$DOCROOT" -mindepth 1 -maxdepth 1 ! -name '.well-known' -exec rm -rf {} +
  cp -a public/. "$DOCROOT"/
fi
chown -R "$OWNER" "$DOCROOT"
find "$DOCROOT" -type d -exec chmod 755 {} +
find "$DOCROOT" -type f -exec chmod 644 {} +

echo "3/3  Checking it's live..."
if curl -fsI "${SITE_URL:-https://calm.simonhannabuss.co.uk}" >/dev/null 2>&1; then
  echo ""
  echo "✓ Calm is live: ${SITE_URL:-https://calm.simonhannabuss.co.uk}"
else
  echo ""
  echo "⚠ Published, but the site didn't answer over HTTPS yet."
  echo "  If this is the first time: check the DNS and run AutoSSL (README, steps 2 and 3)."
fi
