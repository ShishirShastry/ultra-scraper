<p align="center"><img src="web/public/icon.svg" width="96" alt="Ultra Scraper logo"></p>

<h1 align="center">Ultra Scraper</h1>

<p align="center"><b>Find real businesses anywhere, with their phone, email, website and map link.</b><br>
It is free, uses open map data, and runs on your own computer or in the browser.</p>

<p align="center">
  <a href="https://shishirshastry.github.io/ultra-scraper/"><img alt="Open the web version" height="46" src="docs/button-web.png"></a>
</p>
<p align="center">
  <a href="https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Windows-Setup.exe"><img alt="Download for Windows" height="46" src="docs/button-windows.png"></a>
  <a href="https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Mac-Apple-silicon.dmg"><img alt="Download for a Mac with an M chip" height="46" src="docs/button-mac-m.png"></a>
  <a href="https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Mac-Intel.dmg"><img alt="Download for a Mac with an Intel chip" height="46" src="docs/button-mac-intel.png"></a>
  <a href="https://github.com/ShishirShastry/ultra-scraper/releases/latest/download/Ultra-Scraper-Linux-x64.tar.gz"><img alt="Download for Linux" height="46" src="docs/button-linux.png"></a>
</p>

<p align="center"><sub>Your computer asks before the first start, because the apps carry no paid signature. <a href="#download">How to open them</a></sub></p>

<p align="center"><a href="#how-it-works">How it works</a> · <a href="#what-you-get">What you get</a> · <a href="#download">Download</a> · <a href="#how-accurate-is-it">How accurate is it?</a> · <a href="#privacy">Privacy</a> · <a href="#for-developers">For developers</a></p>

<p align="center"><picture>
  <source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="docs/results-dark.png">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/results.png">
  <source media="(prefers-color-scheme: dark)" srcset="docs/demo-dark.webp">
  <img src="docs/demo.webp" alt="Animation: someone types cafes and bakeries in Soho, the form fills itself in, 16 invented businesses appear in a table and on a map, and the list is saved as an Excel file">
</picture></p>

<p align="center"><sub>Every business in these pictures is made up, and so are their contacts. The film skips the waiting, so it does not show how fast a real search is.<br>Maps © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>.</sub></p>

## How it works

1. **Say what you want and where.** Write `gyms in Jaipur without a website`, or pick a category and type a place.
2. **Look through the results.** Each business has its contacts and a line on why it may be a good lead. The app also reads their websites, to see which contacts are really there.
3. **Save the list** as Excel, CSV, PDF, Word or JSON, or follow the businesses up in the app. Indian scripts print properly in the PDF.

## What you get

### A list with contacts, and how sure they are

You get the phone, email, website, Instagram, Facebook and LinkedIn of each business, where they are published. The app marks the emails and phones that it found on the business's own website. A Google Maps link opens each business with one click, also from Excel, PDF and Word. If an entry is wrong, press *Wrong* and it never comes back.

<p align="center"><picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/results-dark.png">
  <img src="docs/results.png" alt="Results table: 16 invented cafes and bakeries with phone, email, website, a lead score, and marks that say On its website or Not confirmed">
</picture></p>

### A search in your own words

One sentence fills in the form for you. You can also:

- choose from 16 ready-made categories, or type your own, several at once;
- search a neighbourhood, a city, a PIN code or a map position, inside its real boundary or a radius;
- search several places in one go, or draw your own area by clicking its corners on the map;
- show businesses with a website, without one, or both.

<p align="center"><img src="docs/form.png" alt="The search form, filled in from the sentence: gyms and yoga studios in Jaipur without a website"></p>

### The best leads first

The app opens each website and tells you if it is not working, slow, not made for phones, not secure, or untouched for years. Show only businesses with no website or a weak one, and sort them by a score out of 100. One line says where the score comes from.

<p align="center"><img src="docs/health.png" alt="Results filtered to businesses with no website or one with problems, sorted by lead score. One website is not made for phone screens, another still says 2019"></p>

Open a business to see where each contact was found and how its score adds up.

<p align="center"><img src="docs/details.png" width="560" alt="Details of one invented bakery: its phone and email are both on its website, and its website is not made for phone screens"></p>

### Maps that show where they are, and where they are not

See every result on a map.

<p align="center"><img src="docs/map.webp" alt="A street map of Soho in London with a blue dot for each invented cafe and bakery"></p>

The competitor map shows where a kind of business is crowded, and numbers the busy spots that have none.

<p align="center"><img src="docs/competitors.webp" alt="Competitor map of London with invented bakeries: red squares are crowded, and seven numbered spots are busy but have no bakery"></p>

### News about a place, every month

Save a search and check it again when the monthly map data comes out. You then see only the businesses that are new to the data.

<p align="center"><img src="docs/saved.png" alt="Two saved searches, both marked New map data, each with a button to check for new ones"></p>

### Leads, from the first contact to the sale

**In the app only.** Give each lead a stage, notes and a follow-up date. For mobile numbers, a WhatsApp button opens a message for you to read and send yourself.

<p align="center"><img src="docs/leads.png" alt="The lead list with three invented businesses. Each has a stage, a follow-up date and notes, and one is due for a follow-up"></p>

### Email drafts that you check first

**In the app only.** Each business gets a different email, with follow-ups and a schedule. These are drafts only: Ultra Scraper has no mailbox and sends nothing.

<p align="center"><img src="docs/emails.png" alt="An email draft from an invented studio to an invented cafe, with the list of businesses on the left and the schedule on the right"></p>

### A link to n8n

**In the app only.** Let n8n on your computer start searches and receive the results. A ready workflow is included.

<p align="center"><img src="docs/n8n.png" alt="The n8n page, with a button to download the workflow and three steps to set it up"></p>

## Download

Ultra Scraper is free for Windows, Mac and Linux. There is nothing else to install.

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

### App or web version?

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

# The app (build/ultra-scraper.zip) and the web version (build/site/)
sh tools/package.sh

# Tests: the app, then search, cleaning and files
python3 -m unittest tests/test_app.py
(cd web && npx vitest run)

# The pictures and the film above, from invented businesses
pip install playwright pillow pyarrow && playwright install chromium
python3 tools/screenshots.py
```

`app/` is the Python app, using only the standard library. `web/` is the page, in React and TypeScript, shared by the app and the web version.

**Apps without Python:** `pip install pyinstaller pillow certifi && python tools/build_app.py` packs one for the system it runs on. GitHub builds and starts them for every change, and a version tag publishes them.

**The list of map files** renews itself in the app and the web version. `python3 tools/build_index.py` renews the one that comes with them.

**Before you commit:** run `git config core.hooksPath .githooks`. [`tools/leak_check.py`](tools/leak_check.py) then stops any commit or push that holds a private name, a real email address or a key. Your own list of private names stays on your computer, in `~/.ultra-scraper/private-words.txt`.

The parts made by others, and their licences, are in [NOTICES.md](NOTICES.md).
