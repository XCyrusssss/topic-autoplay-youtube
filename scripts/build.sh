#!/bin/sh
# Packs src/ into dist/topic-autoplay-<version>.zip (unzip it, then Load unpacked).
set -e
cd "$(dirname "$0")/.."
VERSION=$(node -p "require('./src/manifest.json').version")
rm -rf dist && mkdir -p dist/topic-autoplay
cp -R src/. dist/topic-autoplay/
rm -f dist/topic-autoplay/icons/icon-512.png
(cd dist && zip -qr "topic-autoplay-$VERSION.zip" topic-autoplay)
echo "Built dist/topic-autoplay-$VERSION.zip"
