"""Makes the README pictures and the short film from invented businesses.

  pip install playwright pillow pyarrow && playwright install chromium
  python3 tools/screenshots.py            after sh tools/package.sh
  python3 tools/screenshots.py pictures   everything but the film, which takes longest

The real app does a real search here, but in a small map file made below, and every other address is
refused. So no real business can get into a picture, and the speed you see says nothing about a real search.
Phone numbers are from Ofcom's blocks reserved for fiction, and every web address ends in .example.
Only the map pictures come from the internet, from OpenStreetMap.
"""
import io, json, math, os, pathlib, random, re, subprocess, sys, tempfile
import pyarrow, pyarrow.parquet
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
OUT = ROOT / "docs"
# name, type, phones, email, website, social, latitude, longitude, how the website check went
SAMPLE = [
    ("Quillfeather Coffee", "coffee_shop", 1, "hello", 1, "instagram", 51.5136, -0.1333, "confirmed"),
    ("Moth & Marmalade", "bakery", 1, "orders", 1, "facebook", 51.5131, -0.1326, "confirmed"),
    ("The Third Kettle", "cafe", 1, "", 0, "", 51.5143, -0.1345, ""),
    ("Bramblewick Bakehouse", "bakery", 2, "hi", 1, "instagram", 51.5151, -0.1301, "confirmed"),
    ("Paper Otter Cafe", "cafe", 1, "team", 1, "", 51.5119, -0.1327, "partly"),
    ("Saffron Lighthouse", "cafe", 1, "", 0, "instagram", 51.5139, -0.1356, ""),
    ("Nine Tin Spoons", "cafe", 1, "bookings", 1, "linkedin", 51.5157, -0.1343, "confirmed"),
    ("Velvet Crumpet Co.", "bakery", 1, "", 1, "facebook", 51.5123, -0.1299, "partly"),
    ("Hollow Oak Espresso", "coffee_shop", 1, "hi", 1, "instagram", 51.5148, -0.1364, "confirmed"),
    ("Lantern & Loaf", "bakery", 1, "orders", 1, "instagram", 51.5116, -0.1351, "confirmed"),
    ("Tuesday Teacup", "cafe", 1, "", 0, "facebook", 51.5159, -0.1318, ""),
    ("Copper Fig Cafe", "cafe", 1, "hello", 1, "", 51.5109, -0.1306, "partly"),
    ("Marble Magpie", "coffee_shop", 1, "team", 1, "instagram", 51.5141, -0.1291, "confirmed"),
    ("Plum & Pocket", "bakery", 1, "hello", 1, "facebook", 51.5126, -0.1372, "confirmed"),
    ("Second Sparrow", "cafe", 1, "hi", 1, "instagram", 51.5162, -0.1371, "confirmed"),
    ("Thimble Bakery", "bakery", 1, "", 1, "instagram", 51.5113, -0.1375, "partly"),
]
# What the website check saw, for the entries where it saw a problem
SEEN = {"Moth & Marmalade": dict(phoneReady=False), "Paper Otter Cafe": dict(year=2019), "Velvet Crumpet Co.": dict(secure=False, seconds=6.4)}
STAGES = [("The Third Kettle", "contacted", "2026-12-20", "Asked for a sketch of the home page. Send it on Monday."),
          ("Saffron Lighthouse", "replied", "2027-01-08", "Wants a page before spring."), ("Moth & Marmalade", "new", "", "")]
COMPANY = dict(id="made-up", name="Paper Kite Studio", intro="a small studio that builds websites for shops and cafes", forSite="We build fast, simple websites, from the first sketch to going live",
               forSocial="We run social pages, from the plan to the photos", forBetter="We turn visitors into bookings with small, clever improvements",
               sender="Asha Example", role="", email="hello@paperkite.example", phone="", website="", address="12 Sample Street, London")
SOHO, LONDON = (-.1385, 51.5105, -.1285, 51.5165), (-.185, 51.485, -.085, 51.545)  # west, south, east, north
OLD, NEW = "2026-11-18.0", "2026-12-16.0"


def place(name, kind, lat, lng, phones=(), emails=(), site="", social=""):
    return dict(id=re.sub(r"\W", "", name.lower()), confidence=.97, websites=[site] if site else [], emails=list(emails), socials=[social] if social else [], phones=list(phones),
                addresses=[dict(freeform=f"{len(name)} Sample Street", locality="London", postcode="W1D 0ZZ", region="ENG", country="GB")], names=dict(primary=name),
                sources=[dict(dataset="made-up sample", update_time="2026-11-01")], operating_status="open", basic_category=kind,
                taxonomy=dict(primary=kind, hierarchy=[kind], alternates=[]), bbox=dict(xmin=lng, xmax=lng, ymin=lat, ymax=lat))


def slug(name): return re.sub(r"[^a-z]", "", name.lower().removeprefix("the ").split()[0])[:9]


CHECKS, places = {}, []
for i, (name, kind, phones, mailbox, site, social, lat, lng, check) in enumerate(SAMPLE):
    own = f"https://{slug(name)}.example/" if site else ""
    numbers = [f"+44 20 7946 0{(i * 37 + k * 11 + 101) % 1000:03}" for k in range(phones)]
    emails = [f"{mailbox}@{slug(name)}.example"] if mailbox else []
    places.append(place(name, kind, lat, lng, numbers, emails, own, f"https://www.{social}.com/made.up.sample.{slug(name)}" if social else ""))
    ok = check == "confirmed"
    CHECKS[own] = dict(url=own, checkedAt="2026-12-22T10:00:00Z", ok=True, problem="", nameOnSite=True, phoneOnSite=ok, emailOnSite=ok and bool(emails), emails=[dict(value=e, page=own + "contact") for e in emails if ok],
        phones=[dict(value=n, page=own + "contact") for n in numbers if ok], socials=[], problemKind="", seconds=0.8, phoneReady=True, secure=True, year=0, pages=3, seenPhones=numbers if ok else []) | SEEN.get(name, {})
# For the competitor map: invented bakeries that gather in some parts of a wider area, among nameless other businesses.
dice = random.Random(8)
CROWDS, EMPTY_SPOTS = [(51.5135, -.134), (51.5265, -.0985), (51.5335, -.1235), (51.4985, -.1655)], [(51.5225, -.1575), (51.5025, -.1075)]
for n in range(5200):
    lat, lng = dice.uniform(LONDON[1], LONDON[3]), dice.uniform(LONDON[0], LONDON[2])
    if not (SOHO[0] < lng < SOHO[2] and SOHO[1] < lat < SOHO[3]): places.append(place(f"Other {n}", "gym", lat, lng))
for lat, lng in EMPTY_SPOTS:
    places += [place(f"Other {lat} {n}", "gym", lat + dice.uniform(-.002, .002), lng + dice.uniform(-.002, .002)) for n in range(24)]
for n in range(150):
    lat, lng = dice.choice(CROWDS) if n < 90 else (dice.uniform(LONDON[1], LONDON[3]), dice.uniform(LONDON[0], LONDON[2]))
    lat, lng = lat + dice.gauss(0, .004), lng + dice.gauss(0, .006)
    if LONDON[1] < lat < LONDON[3] and LONDON[0] < lng < LONDON[2] and not (SOHO[0] < lng < SOHO[2] and SOHO[1] < lat < SOHO[3]) and all(math.hypot(lat - a, (lng - b)) > .0095 for a, b in EMPTY_SPOTS):
        places.append(place(f"Sample Bakery {n}", "bakery", lat, lng, [f"+44 20 7946 0{n + 500}"]))
memory = io.BytesIO()
pyarrow.parquet.write_table(pyarrow.Table.from_pylist(places), memory, compression="snappy")
MAP = memory.getvalue()
footer = int.from_bytes(MAP[-8:-4], "little") + 8


def answer_for(release, held=None):
    """Stands in for the map data, the place search, the businesses' websites and DNS. Anything else is refused."""
    file = f"release/{release}/theme=places/type=place/made-up.parquet"
    open_to_all = {"Access-Control-Allow-Origin": "*", "Access-Control-Expose-Headers": "*", "Access-Control-Allow-Headers": "*"}

    def answer(route):
        url, body = route.request.url, route.request.post_data
        if url.endswith("/index.json"): return route.fulfill(json=dict(release=release, files=[dict(key=file, size=len(MAP), footer=footer, groups=[[*LONDON, len(places), 900]])]))
        if url.endswith("/api/read"):
            if held is not None and not held: return held.append(route)  # the film shows this step before it is answered
            return route.fulfill(body="".join(json.dumps(dict(i=i, check=CHECKS[s["url"]])) + "\n" for i, s in enumerate(json.loads(body)["sites"])))
        if url.endswith("/api/mail"): return route.fulfill(json={d: "yes" for d in json.loads(body)["domains"]})
        if url.startswith("http://127.0.0.1") or "tile.openstreetmap.org" in url: return route.continue_()
        if "nominatim" in url:
            w, s, e, n = SOHO if "Soho" in url else LONDON
            label = ("Soho, London" if "Soho" in url else "London") + " (made-up sample)"
            ring = [[w, s], [e, s], [e, n], [w, n], [w, s]]
            return route.fulfill(headers=open_to_all, json=[dict(lat=(s + n) / 2, lon=(w + e) / 2, display_name=label, addresstype="suburb", boundingbox=[str(s), str(n), str(w), str(e)], geojson=dict(type="Polygon", coordinates=[ring]))])
        if "overturemaps" in url and "list-type" in url: return route.fulfill(headers=open_to_all, content_type="application/xml", body=f"<r><Prefix>release/{release}/</Prefix></r>")
        if url.endswith(file):
            a, b = re.match(r"bytes=(\d*)-(\d*)", route.request.headers["range"]).groups()
            start, end = (int(a), min(int(b or len(MAP)), len(MAP) - 1)) if a else (len(MAP) - int(b), len(MAP) - 1)
            return route.fulfill(status=206, headers=open_to_all | {"Content-Range": f"bytes {start}-{end}/{len(MAP)}"}, body=MAP[start:end + 1])
        print("Refused:", url)
        route.abort()
    return answer


def keep(image, name, photo=False):
    """Saves with a thin line around it, so that it stands out on white and on black, in few enough colours to load fast. Maps are kept as WebP."""
    image = image.convert("RGB")
    ImageDraw.Draw(image).rectangle([0, 0, image.width - 1, image.height - 1], outline=(150, 152, 190), width=2)
    if photo: return image.save(OUT / f"{name}.webp", quality=80, method=6)
    image.quantize(256, dither=Image.Dither.NONE).save(OUT / f"{name}.png", optimize=True)


def look(page): return Image.open(io.BytesIO(page.screenshot(animations="disabled"))).convert("RGB")


def crop(page, name, first, last=None, left=24, top=18, right=24, bottom=18, photo=False):
    """A picture from the top of one part of the page to the bottom of another."""
    a, b = page.locator(first).first.bounding_box(), page.locator(last or first).last.bounding_box()
    size = page.viewport_size
    box = (max(0, min(a["x"], b["x"]) - left), max(0, a["y"] - top), min(size["width"], max(a["x"] + a["width"], b["x"] + b["width"]) + right), min(size["height"], b["y"] + b["height"] + bottom))
    keep(look(page).crop([round(v * 2) for v in box]), name, photo)


def find(page, what, where):
    page.fill("#say", f"{what} in {where}"); page.click("text=Fill in"); page.click(".go .main")
    page.wait_for_selector(".head"); page.wait_for_selector(".go .main")


def map_ready(page):
    page.wait_for_function("document.querySelectorAll('.leaflet-tile').length > 4 && [...document.querySelectorAll('.leaflet-tile')].every(t => t.classList.contains('leaflet-tile-loaded'))", timeout=60_000)
    page.wait_for_timeout(500)


# ---- The film: pictures of the app, and a camera and a pointer that move over them.
SIZE, FPS = (1120, 700), 12
ARROW = [(0, 0), (0, 17), (4, 13.2), (6.8, 19.6), (9.6, 18.4), (6.8, 12.2), (12.2, 12.2)]


class Film:
    def __init__(self): self.frames, self.times, self.cam, self.at = [], [], None, (640, 420)

    def frame(self, shot, ms):
        x, y, w = self.cam
        im = shot.resize(SIZE, Image.LANCZOS, box=(x * 2, y * 2, (x + w) * 2, (y + w * SIZE[1] / SIZE[0]) * 2))
        z = SIZE[0] / w * .5 + .85
        pen = Image.new("RGBA", (120, 120))
        ImageDraw.Draw(pen).polygon([(a * z * 3 + 6, b * z * 3 + 6) for a, b in ARROW], fill="#14133a", outline="#ffffff", width=5)
        pen = pen.resize((40, 40), Image.LANCZOS)
        im.paste(pen, (round((self.at[0] - x) * SIZE[0] / w), round((self.at[1] - y) * SIZE[0] / w)), pen)
        self.frames.append(im); self.times.append(ms)

    def to(self, shot, cam=None, at=None, hold=300, move=.6):
        """Moves the camera (left, top, width) and the pointer over this picture, then waits."""
        cam0, at0 = self.cam or cam, self.at
        cam, at = cam or cam0, at or at0
        if cam != cam0 or at != at0:
            steps = round(move * FPS)
            for i in range(1, steps):
                t = i / steps; t = t * t * (3 - 2 * t)
                self.cam, self.at = tuple(a + (b - a) * t for a, b in zip(cam0, cam)), tuple(a + (b - a) * t for a, b in zip(at0, at))
                self.frame(shot, round(1000 / FPS))
        self.cam, self.at = cam, at
        self.frame(shot, hold)

    def save(self, name): self.frames[0].save(OUT / f"{name}.webp", save_all=True, append_images=self.frames[1:], duration=self.times, loop=0, quality=58, method=4, minimize_size=True)


def middle(page, what):
    b = page.locator(what).first.bounding_box()
    return b["x"] + b["width"] * .55, b["y"] + b["height"] * .55


def film(page, name, held):
    f, whole, form, end, pane = Film(), (0, 0, 1400), (0, 60, 640), (0, 515, 776), (372, 84, 1028)
    f.to(look(page), whole, middle(page, ".welcome h2"), 1400)
    f.to(look(page), form, middle(page, "#say"), 250, .9)
    say = "cafes and bakeries in Soho"
    page.click("#say")
    for i in range(2, len(say) + 1, 2): page.fill("#say", say[:i]); f.to(look(page), hold=75)
    f.to(look(page), at=middle(page, "text=Fill in"), hold=150)
    page.click("text=Fill in"); f.to(look(page), hold=1300)
    page.hover(".go .main"); f.to(look(page), end, middle(page, ".go .main"), 700, .9)
    page.click(".go .main")
    page.wait_for_selector(".progress"); page.wait_for_selector("tbody tr"); f.to(look(page), whole, hold=900, move=.7)
    answer_for(NEW, held)(held[0])
    page.wait_for_selector(".go .main"); page.wait_for_timeout(200)
    f.to(look(page), pane, middle(page, "tbody td .name"), 1900, .5)
    f.to(look(page), (372, 355, 1028), hold=1700, move=.4)
    f.to(look(page), pane, middle(page, "role=tab[name=Map]"), 350, .35)
    page.get_by_role("tab", name="Map").click(); map_ready(page); f.to(look(page), hold=500)
    f.to(look(page), (372, 355, 1028), (960, 620), 1900, .4)
    page.get_by_role("tab", name="Table").hover(); f.to(look(page), pane, middle(page, "role=tab[name=Table]"), 300, 0)
    page.get_by_role("tab", name="Table").click(); page.wait_for_selector("tbody tr"); f.to(look(page), hold=250)
    page.hover(".save >> text=Excel"); f.to(look(page), at=middle(page, ".save >> text=Excel"), hold=350)
    with page.expect_download() as got: page.click(".save >> text=Excel")
    assert got.value.suggested_filename.endswith(".xlsx")
    page.wait_for_timeout(300); f.to(look(page), hold=2600)
    f.save(name)


OUT.mkdir(exist_ok=True)
data = tempfile.TemporaryDirectory()
kept = pathlib.Path(data.name)
(kept / "companies.json").write_text(json.dumps([COMPANY]))
app = subprocess.Popen([sys.executable, "-u", str(ROOT / "app/ultra_scraper.py"), "--no-browser", "--data", str(kept)], stdout=subprocess.PIPE, text=True)
try:
    url = next(m[0] for line in app.stdout if (m := re.search(r"http://\S+", line)))
    with sync_playwright() as p:
        proxy = os.environ.get("HTTPS_PROXY")
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None, proxy={"server": proxy, "bypass": "127.0.0.1"} if proxy else None)

        def window(dark=False, width=1400, height=1300, release=NEW, day="2026-12-22T10:00:00", held=None):
            context = browser.new_context(viewport={"width": width, "height": height}, device_scale_factor=2, locale="en-GB", color_scheme="dark" if dark else "light", service_workers="block")
            page = context.new_page()
            page.set_default_timeout(20_000)
            page.route("**/*", answer_for(release, held)); page.clock.install(time=day)
            page.goto(url); page.wait_for_selector("form")
            return page

        if "pictures" not in sys.argv:  # the film takes longest
          for dark in (False, True): film(window(dark, 1400, 1000, held=(held := [])), "demo-dark" if dark else "demo", held)

        page = window(True); find(page, "cafes and bakeries", "Soho")
        crop(page, "results-dark", ".head", "tbody tr:nth-child(4)", bottom=0)

        # First a month ago, so that the saved searches have newer map data to be checked against.
        page = window(release=OLD, day="2026-11-24T10:00:00")
        find(page, "500 bakeries", "London"); page.click("text=Save this search")
        find(page, "cafes and bakeries", "Soho"); page.click("text=Save this search")
        page.unroute("**/*"); page.route("**/*", answer_for(NEW)); page.clock.set_system_time("2026-12-22T10:00:00")
        page.reload(); page.wait_for_selector("form")
        page.set_viewport_size({"width": 940, "height": 1000})
        page.click("header nav >> text=Runs"); page.wait_for_selector("text=That is the newest one"); crop(page, "saved", ".past section:nth-of-type(1)", ".past section:nth-of-type(2)")

        page.set_viewport_size({"width": 880, "height": 1000})
        page.click("header nav >> text=Search"); page.fill("#say", "gyms and yoga studios in Jaipur without a website"); page.click("text=Fill in"); crop(page, "form", ".form h1", ".pair", bottom=10)

        page.set_viewport_size({"width": 1400, "height": 1300})
        find(page, "500 bakeries", "London"); page.get_by_role("tab", name="Competitors").click(); map_ready(page)
        crop(page, "competitors", ".map", ".rivals p:nth-of-type(2)", top=4, bottom=6, photo=True)

        find(page, "cafes and bakeries", "Soho"); crop(page, "results", ".head", "tbody tr:nth-child(4)", bottom=0)
        page.select_option("select[aria-label=Website]", "problem"); page.select_option("select[aria-label=Order]", "score"); page.wait_for_timeout(200)
        crop(page, "health", ".tools", "tbody tr:nth-child(5)", bottom=0)
        page.select_option("select[aria-label=Website]", "any")
        page.set_viewport_size({"width": 1000, "height": 760}); page.click("text=Moth & Marmalade"); page.wait_for_timeout(300); keep(look(page).crop((640, 0, 2000, 1520)), "details"); page.keyboard.press("Escape")
        page.set_viewport_size({"width": 1400, "height": 1000}); page.get_by_role("tab", name="Map").click(); map_ready(page); page.locator(".credit").scroll_into_view_if_needed(); crop(page, "map", ".map", top=8, bottom=8, photo=True)

        page.get_by_role("tab", name="Table").click()
        for name, *_ in STAGES:
            page.click(f"tbody >> text={name}"); page.click("dialog >> text=Add to leads"); page.keyboard.press("Escape")
        page.set_viewport_size({"width": 1101, "height": 1100})
        page.click("header nav >> text=Leads")
        for name, stage, day, note in STAGES:
            row = page.locator(".leads > li", has_text=name)
            row.locator("textarea").fill(note); row.locator("input[type=date]").fill(day); row.locator("select").select_option(stage)
        page.evaluate("document.activeElement.blur()"); crop(page, "leads", ".past .head", ".leads")
        page.click("header nav >> text=Emails"); page.click("text=New campaign"); page.select_option("dialog select >> nth=0", index=1); page.click("text=Write the drafts")
        page.wait_for_selector(".letter"); page.click("text=Approve all"); page.wait_for_timeout(300); crop(page, "emails", ".past > .link", ".mailing")
        page.set_viewport_size({"width": 940, "height": 1100})
        page.click("header nav >> text=n8n"); page.click("text=Allow it"); crop(page, "n8n", ".past h1", ".past .card ol", bottom=5)

        # The download buttons, in the app's own font.
        page = window()
        page.evaluate("""all => { document.body.innerHTML = all.map(([name, top, text, back]) => `<span id="${name}" style="display:inline-flex;flex-direction:column;justify-content:center;height:46px;margin:9px;padding:0 20px;border-radius:11px;color:#fff;background:${back};text-align:center;line-height:1.2"><small style="color:#dcdbff;font-size:11px">${top}</small><b style="font-size:16px">${text}</b></span>`).join(''); document.body.style.background = document.documentElement.style.background = 'none' }""",
            [("web", "Nothing to install", "Open the web version", "#2b1fe0"), ("windows", "Download for", "Windows", "#3d3b78"), ("mac-m", "Download for", "Mac, M chip", "#3d3b78"), ("mac-intel", "Download for", "Mac, Intel chip", "#3d3b78"), ("linux", "Download for", "Linux", "#3d3b78")])
        for name in ("web", "windows", "mac-m", "mac-intel", "linux"): page.locator("#" + name).screenshot(path=OUT / f"button-{name}.png", omit_background=True)
        browser.close()
finally:
    app.terminate()
for f in sorted(OUT.glob("*.[pw]*")): print(f"{f.name:20} {f.stat().st_size // 1024:6} KB")
