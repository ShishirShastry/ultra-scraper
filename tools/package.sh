#!/bin/sh
# Builds the app's download and the web version into build/.
set -e
cd "$(dirname "$0")/.."
(cd web && npx tsc -p . && npx vite build
  npm ls --omit=dev --all --parseable | sort -u | grep node_modules | while read -r d; do
    for f in "$d"/LICEN[CS]E*; do [ -f "$f" ] && printf '\n===== %s =====\n\n' "${d##*node_modules/}" && cat "$f"; done; true
  done > dist/assets/licences.txt)
rm -rf app/page build && cp -r web/dist app/page
rm -rf app/page/site  # the film and pictures of the website's front page, which the app never shows
mkdir -p "build/Ultra Scraper"
cp -r app README.md NOTICES.md docs "Start Ultra Scraper (Windows).bat" "Start Ultra Scraper (Mac).command" "build/Ultra Scraper/"
rm -rf "build/Ultra Scraper/app/__pycache__"
(cd build && zip -qr ultra-scraper.zip "Ultra Scraper")
cp -r web/dist build/site && cp build/ultra-scraper.zip build/site/
rm -rf "build/Ultra Scraper"
du -h build/ultra-scraper.zip
if [ "$(git config core.hooksPath)" = .githooks ]; then python3 tools/leak_check.py files build; fi
