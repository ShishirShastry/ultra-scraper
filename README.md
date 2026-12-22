<p align="center"><img src="web/public/icon.svg" width="112" alt="Ultra Scraper logo"></p>

<h1 align="center">Ultra Scraper</h1>

<p align="center"><b>Find real businesses anywhere, with their phone, email, website and map link.</b><br>
Free, open data. Runs on your own computer, or right in the browser.</p>

<p align="center">
  <img alt="Windows, Mac and Linux" src="https://img.shields.io/badge/Windows_%C2%B7_Mac_%C2%B7_Linux-2b1fe0">
  <img alt="Written in Python" src="https://img.shields.io/badge/Written_in-Python-2b1fe0">
  <img alt="Cost" src="https://img.shields.io/badge/Cost-free-14133a">
  <img alt="Data" src="https://img.shields.io/badge/Data-Overture_Maps-14133a">
</p>

<p align="center"><a href="https://shishirshastry.github.io/ultra-scraper/"><b>Open the web version</b></a> · <a href="#download"><b>Download the app</b></a> · <a href="#what-you-get">What you get</a> · <a href="#how-accurate-is-it">How accurate is it?</a> · <a href="#privacy">Privacy</a> · <a href="#for-developers">For developers</a></p>

![Results table with nine invented cafes and bakeries](docs/results.png)

<p align="center"><sub>Every business in these pictures is made up.</sub></p>

## What you get

| | |
|---|---|
| 🔎 **Many categories at once** | Pick from 16 ready-made ones, or type your own, such as `yoga studios, plumbers` |
| 🌍 **Any place** | A neighbourhood, city, PIN code or map position, inside its real boundary or a radius |
| 📇 **Contacts** | Phone, email, website, Instagram, Facebook and LinkedIn, where they are published |
| 🚫 **No website? Still listed** | Show businesses with a website, without one, or both |
| ✅ **Checked on their own website** | The app reads each business's site and marks which emails and phones are really on it |
| 🩺 **Website health** | Not working, slow, not made for phones, not secure, or untouched for years |
| 🎯 **Best leads first** | A score out of 100 and one line that says why, from what the data shows |
| 💬 **Say it in a sentence** | `gyms in Jaipur without a website` fills in the form for you |
| ✏️ **Draw your own area** | Click its corners on the map, or search several places in one go |
| 🗺️ **Google Maps link** | One click opens the business on Google Maps, also from Excel, PDF and Word. Mark it *Correct* or *Wrong*, and wrong ones never come back |
| 📍 **Competitor map** | See where a kind of business is crowded, and busy spots that have none |
| 🔔 **What is new** | Save a search, and check it again when the monthly map data comes out |
| 💾 **Five file types** | Excel, CSV, PDF, Word and JSON. Indian scripts print properly in the PDF |

**Also in the app, kept only on your computer:**

| | |
|---|---|
| 📋 **Leads** | New, contacted, replied, won. Notes, follow-up dates, and a WhatsApp button that opens a message for you to send |
| ✉️ **Email drafts** | A different email for each business, with follow-ups and a schedule. Drafts only: nothing is sent |
| 🔗 **n8n** | Let n8n start searches and receive the results. A ready workflow is included |

<table>
<tr><td width="50%"><img src="docs/start.png" alt="The search form"><p align="center"><sub>Pick what and where</sub></p></td>
<td width="50%"><img src="docs/map.png" alt="Results on a map"><p align="center"><sub>See them on a map</sub></p></td></tr>
<tr><td><img src="docs/details.png" alt="Details of one invented business"><p align="center"><sub>See where each contact came from</sub></p></td>
<td><img src="docs/leads.png" alt="The lead list with invented businesses"><p align="center"><sub>Follow each lead to a sale</sub></p></td></tr>
<tr><td colspan="2"><img src="docs/emails.png" alt="An email draft from an invented company to an invented cafe"><p align="center"><sub>Read every draft before anyone else does</sub></p></td></tr>
</table>

## Download

Free, for Windows, Mac and Linux. Nothing else to install.

| Your computer | Download | The first start |
|---|---|---|
| **Windows 10 or 11** | [Installer](https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Windows-Setup.exe) · [Portable zip](https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Windows-portable.zip) | Choose *More info*, then *Run anyway* |
| **Mac with an Intel chip** | [Disk image](https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Mac-Intel.dmg) | Drag it to Applications and open it once. Then *System Settings → Privacy & Security → Open Anyway* |
| **Mac with an M chip** | [Disk image](https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Mac-Apple-silicon.dmg) | The same as above |
| **Linux (64-bit)** | [tar.gz](https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Linux-x64.tar.gz) | Unpack it and run `ultra-scraper` |

Your computer asks the first time because the apps carry no paid signature. [All files and their fingerprints](https://github.com/ShishirShastry/ultra-scraper/releases/latest) are on the release page.

Ultra Scraper opens as a page in your browser. Press **Quit** there to close it.

<details><summary><b>Run it with Python instead</b></summary>

1. Get Python 3.9 or newer from [python.org](https://www.python.org/downloads/).
2. Download [ultra-scraper.zip](https://shishirshastry.github.io/ultra-scraper/ultra-scraper.zip) and unzip it.
3. Open `Start Ultra Scraper (Windows).bat`, or on a Mac `Start Ultra Scraper (Mac).command`. Anywhere else: `python3 app/ultra_scraper.py`. Keep the small window open while you use it.

</details>

| | App on your computer | Web version |
|---|:---:|:---:|
| Search, filters, map, all five file types | ✅ | ✅ |
| Sentence search, drawn areas, competitor map, saved searches | ✅ | ✅ |
| Reads businesses' own websites: confirms contacts, checks their health | ✅ | |
| Leads, email drafts and n8n | ✅ | |

## How accurate is it?

Nothing is guessed: a field stays empty when nothing was published. But open data can be out of date, so we compared random results with Google Maps by hand, in December 2026.

| Random sample | Still open | Phone the same |
|---|---|---|
| 28 from India, London and New York | 26 | 18 of 22 that could be compared |
| 27 Bengaluru restaurants, from a search with 1,609 results | 25 | 12 of 23 |
| 24 more of them, after the filter below was tightened | 21 | 17 of 21 |

- **Doubtful entries are left out** unless you ask for them: a low existence score, no way to reach the business, only a landline number in India (8 of the 10 we compared had changed), or no update for three years.
- **Emails are the weakest part.** Of 6 that could be compared with the business's own website, 1 was right. Each email is marked *On its website* or *Not confirmed*. Check the second kind before you write, or press *Confirmed only*.
- **"Its domain takes mail" is not proof.** The app asks public DNS whether a domain receives mail at all. It never writes to the address, so it can't know whether that mailbox exists.
- **Gaps on the competitor map are hints.** The data can miss a business, so look before you decide.
- **A map position can be off**, above all when no street address was published.

These are small samples. Treat them as a guide, not a promise.

**Speed:** a search across Bengaluru found 974 restaurants in 27 seconds, and each file was ready within 3 seconds.

## Privacy

- **The app is only for the person at the computer.** It listens on `127.0.0.1`, and every action needs a private key made fresh at each start. The web version can't reach it.
- **Your leads, notes, companies and drafts stay in the folder `my data`** on your computer. Past runs stay in your browser.
- **Nothing is sent to us.** There is no account, no tracking and no server of ours. Your browser talks to the map data and OpenStreetMap, and the app to the businesses' own websites and to Google's public DNS, which it asks only about domains.
- **It reads politely:** public pages only, at most eight per website, with pauses. It asks each site's `robots.txt` first and leaves out what that forbids. No sign-ins, and no way around captchas or blocks.

You are responsible for how you use what you find. Many countries have rules on contacting people, such as India's DPDP Act and the EU's GDPR.

## Where the data comes from

- **Businesses:** [Overture Maps Foundation](https://overturemaps.org), about 99 million places from Meta, Microsoft, Foursquare and others, [renewed every month](https://docs.overturemaps.org/attribution/).
- **Place names, boundaries and map pictures:** © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright).

It does not read Google Maps, whose terms forbid that, so there are no ratings, reviews, photos or opening hours. The Google Maps link is a search for the business's name and address.

## For developers

```sh
cd web && npm install && cd ..
sh tools/package.sh                      # build/ultra-scraper.zip (the app) and build/site/ (the web version)
python3 -m unittest tests/test_app.py    # app tests
(cd web && npx vitest run)               # search, cleaning and file tests
python3 tools/screenshots.py             # the pictures above, from invented businesses
```

`app/` is the Python app, using only the standard library. `web/` is the page, in React and TypeScript, shared by the app and the web version.

**Apps without Python:** `pip install pyinstaller pillow certifi && python tools/build_app.py` packs one for the system it runs on. GitHub builds and starts them for every change, and a version tag publishes them.

**The list of map files** renews itself in the app and the web version. `python3 tools/build_index.py` renews the one that comes with them.

**Before you commit:** run `git config core.hooksPath .githooks`. [`tools/leak_check.py`](tools/leak_check.py) then stops any commit or push that holds a private name, a real email address or a key. Your own list of private names stays on your computer, in `~/.ultra-scraper/private-words.txt`.

The parts made by others, and their licences, are in [NOTICES.md](NOTICES.md).
