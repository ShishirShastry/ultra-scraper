#!/bin/sh
cd "$(dirname "$0")" || exit 1
if command -v python3 >/dev/null; then exec python3 app/ultra_scraper.py; fi
echo "Ultra Scraper needs Python, which is free. Get it from https://www.python.org/downloads/"
