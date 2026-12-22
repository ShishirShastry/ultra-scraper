"""Makes the README pictures from invented businesses. Needs Playwright: pip install playwright.

  python3 tools/screenshots.py        after sh tools/package.sh

Phone numbers are from Ofcom's block reserved for fiction, and every web address ends in .example.
"""
import json, os, pathlib, re, subprocess, sys, tempfile, urllib.parse
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
# name, type, phones, email, website, social, latitude, longitude, how the website check went
SAMPLE = [
    ("Quillfeather Coffee", "coffee_shop", 1, "hello", 1, "instagram", 51.5136, -0.1312, "confirmed"),
    ("Moth & Marmalade", "bakery", 1, "orders", 1, "facebook", 51.5128, -0.1338, "confirmed"),
    ("The Third Kettle", "cafe", 1, "", 0, "", 51.5145, -0.1329, ""),
    ("Bramblewick Bakehouse", "bakery", 2, "hello", 1, "instagram", 51.5151, -0.1301, "confirmed"),
    ("Paper Otter Cafe", "cafe", 1, "team", 1, "", 51.5119, -0.1327, "partly"),
    ("Saffron Lighthouse", "cafe", 1, "", 0, "instagram", 51.5139, -0.1356, ""),
    ("Nine Tin Spoons", "cafe", 1, "bookings", 1, "linkedin", 51.5157, -0.1343, "confirmed"),
    ("Velvet Crumpet Co.", "bakery", 1, "", 1, "facebook", 51.5123, -0.1299, "partly"),
    ("Hollow Oak Espresso", "coffee_shop", 1, "hi", 1, "instagram", 51.5148, -0.1364, "confirmed"),
]
# What the website check saw, for the entries where it saw a problem
SEEN = {"Moth & Marmalade": dict(phoneReady=False), "Paper Otter Cafe": dict(year=2019), "Velvet Crumpet Co.": dict(secure=False, seconds=6.4)}
STAGES = [("The Third Kettle", "contacted", "2026-12-20", "Asked for a sketch of the home page. Send it on Monday."),
          ("Saffron Lighthouse", "replied", "2027-01-08", "Wants a page before spring. Ask for Priya."), ("Paper Otter Cafe", "won", "", "New site agreed."),
          ("Moth & Marmalade", "new", "", ""), ("Velvet Crumpet Co.", "new", "", "")]
COMPANY = dict(id="made-up", name="Paper Kite Studio", intro="a small studio that builds websites for shops and cafes", forSite="We build fast, simple websites, from the first sketch to going live",
               forSocial="We run social pages, from the plan to the photos", forBetter="We turn visitors into bookings with small, clever improvements",
               sender="Asha Example", role="", email="hello@paperkite.example", phone="", website="", address="12 Sample Street, London")


def listing(i, row):
    name, kind, phones, mailbox, site, social, lat, lng, check = row
    slug = re.sub(r"[^a-z]", "", name.lower().removeprefix("the ").split()[0])
    url = f"https://{slug}.example/" if site else ""
    numbers = [f"+44 20 7946 0{(i * 37 + k * 11 + 101) % 1000:03}" for k in range(phones)]
    emails = [f"{mailbox}@{slug}.example"] if mailbox else []
    address = f"{i * 3 + 4} Sample Street"
    out = dict(id=str(i), name=name, type=kind, matchedBy="type", term="Bakeries" if kind == "bakery" else "Cafes", phones=numbers, emails=emails,
               website=url, instagram="", facebook="", linkedin="", otherLinks=[], address=address, locality="London", postcode="W1D 0ZZ",
               region="ENG", country="GB", lat=lat, lng=lng, distanceKm=.2, existence=.97, closed=False, source="made-up sample", sourceDate="2026-12-01",
               mapsLink="https://www.google.com/maps/search/?api=1&query=" + urllib.parse.quote(f"{name}, {address}, London"))
    if social: out[social] = f"https://www.{social}.com/made.up.sample.{slug}"
    if check:
        ok = check == "confirmed"
        out["website_check"] = dict(url=url, checkedAt="2026-12-22T10:00:00Z", ok=True, problem="", nameOnSite=True, phoneOnSite=ok, emailOnSite=ok and bool(emails),
            emails=[dict(value=e, page=url + "contact") for e in emails if ok], phones=[dict(value=n, page=url + "contact") for n in numbers if ok], socials=[],
            problemKind="", seconds=0.8, phoneReady=True, secure=True, year=0, pages=3, seenPhones=numbers if ok else [])
        out["website_check"].update(SEEN.get(name, {}))
    return out


RUN = dict(id="sample", title="Cafes, Bakeries in London (made-up sample)", startedAt="2026-12-22T10:00:00Z", finishedAt="2026-12-22T10:00:09Z",
           status="done", message="", release="sample data", listings=[listing(i, r) for i, r in enumerate(SAMPLE)])
SAVE = """run => new Promise((ok, no) => { const r = indexedDB.open('ultra-scraper')
  r.onerror = () => no(r.error)
  r.onsuccess = () => { const p = r.result.transaction('runs', 'readwrite').objectStore('runs').put(run); p.onsuccess = () => { r.result.close(); ok() } } })"""

out = ROOT / "docs"
out.mkdir(exist_ok=True)
data = tempfile.TemporaryDirectory()
kept = pathlib.Path(data.name)
by_name = {l["name"]: l for l in RUN["listings"]}
why = {"The Third Kettle": "No website found", "Saffron Lighthouse": "No website found, has an Instagram link", "Paper Otter Cafe": "Its copyright line still says 2019",
       "Moth & Marmalade": "Not made for phone screens, email is on its website", "Velvet Crumpet Co.": "Slow: the first page took 6 seconds"}
(kept / "companies.json").write_text(json.dumps([COMPANY]))
(kept / "leads.json").write_text(json.dumps([dict(id=by_name[n]["id"], listing=by_name[n], stage=s, note=note, followUp=f, why=why[n], addedAt="2026-12-22T10:00:00Z", changedAt="2026-12-22T10:00:00Z") for n, s, f, note in STAGES]))
app = subprocess.Popen([sys.executable, "-u", str(ROOT / "app/ultra_scraper.py"), "--no-browser", "--data", str(kept)], stdout=subprocess.PIPE, text=True)
try:
    url = next(m[0] for line in app.stdout if (m := re.search(r"http://\S+", line)))
    with sync_playwright() as p:
        proxy = os.environ.get("HTTPS_PROXY")
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None, proxy={"server": proxy, "bypass": "127.0.0.1"} if proxy else None)
        page = browser.new_page(viewport={"width": 1440, "height": 900}, device_scale_factor=1.5)

        def shot(name, target=page): target.screenshot(path=out / f"{name}.png")

        def open_sample(target):
            target.evaluate(SAVE, RUN); target.reload(); target.wait_for_selector("form")
            target.click("header nav >> text=Runs"); target.click(".past li .name"); target.wait_for_selector(".head")

        page.goto(url); page.wait_for_selector("form")
        page.click(".picks >> text=Cafes"); page.click(".picks >> text=Bakeries"); page.fill("input[list=types]", "yoga studios, plumbers"); page.fill("input[placeholder*=Indiranagar]", "Indiranagar, Bengaluru"); page.fill("#say", "gyms in Jaipur without a website")
        shot("start")
        open_sample(page); shot("results")
        page.locator("td .name").first.click(); page.wait_for_timeout(300); shot("details"); page.keyboard.press("Escape")
        page.get_by_role("tab", name="Map").click(); page.wait_for_timeout(4000); shot("map")
        page.click("header nav >> text=Leads"); page.wait_for_selector(".leads"); shot("leads")
        page.click("header nav >> text=Emails"); page.click("text=New campaign"); page.select_option("dialog select >> nth=0", "sample"); page.click("text=Write the drafts")
        page.wait_for_selector(".letter"); page.click("text=Approve all"); page.wait_for_timeout(300); shot("emails")
        browser.close()
finally:
    app.terminate()
