@echo off
title Ultra Scraper
cd /d "%~dp0"
py -3 --version >nul 2>nul && (py -3 app\ultra_scraper.py & goto end)
python --version >nul 2>nul && (python app\ultra_scraper.py & goto end)
echo Ultra Scraper needs Python, which is free. Get it from https://www.python.org/downloads/
echo In its installer, tick "Add python.exe to PATH". Then open this file again.
:end
pause
