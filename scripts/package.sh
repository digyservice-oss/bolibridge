#!/usr/bin/env bash
# Builds dist/ (the files to upload) and bolibridge-hostinger.zip
set -e
cd "$(dirname "$0")/.."
rm -rf dist bolibridge-hostinger.zip
mkdir dist
cp -r index.html manifest.webmanifest sw.js .htaccess robots.txt sitemap.xml assets app admin content dist/
touch dist/.nojekyll
(cd dist && zip -qr ../bolibridge-hostinger.zip . -x '.nojekyll')
echo "dist/ and bolibridge-hostinger.zip ready"
