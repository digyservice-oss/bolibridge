#!/usr/bin/env bash
# Builds dist/ and bolibridge-hostinger.zip (for manual upload)
set -e
cd "$(dirname "$0")/.."
node scripts/build.mjs
rm -f bolibridge-hostinger.zip
(cd dist && zip -qr ../bolibridge-hostinger.zip . -x '.nojekyll')
echo "bolibridge-hostinger.zip ready"
