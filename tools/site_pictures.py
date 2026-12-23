"""Makes the pictures and the silent film of the website's front page, from the real app with invented businesses.

  python3 tools/site_pictures.py        after sh tools/package.sh. Needs Playwright, Pillow, ffmpeg and pdftoppm.

Phone numbers are from Ofcom's block reserved for fiction, and every web address ends in .example.
The files land in web/public/site/. The website shows them, and tools/package.sh leaves them out of the app.
"""
import base64, io, json, os, pathlib, random, re, subprocess, sys, tempfile, urllib.parse
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent.parent
OUT = ROOT / "web/public/site"
# name, type, email, has a website, social, latitude, longitude, how the website check went
SAMPLE = [
    ("Quillfeather Coffee", "coffee_shop", "hello", 1, "instagram", 51.5136, -0.1312, "confirmed"),
    ("Moth & Marmalade", "bakery", "orders", 1, "facebook", 51.5128, -0.1338, "confirmed"),
    ("The Third Kettle", "cafe", "", 0, "", 51.5145, -0.1329, ""),
    ("Bramblewick Bakehouse", "bakery", "hello", 1, "instagram", 51.5151, -0.1301, "confirmed"),
    ("Paper Otter Cafe", "cafe", "team", 1, "", 51.5119, -0.1327, "partly"),
    ("Saffron Lighthouse", "cafe", "", 0, "instagram", 51.5139, -0.1356, ""),
    ("Nine Tin Spoons", "cafe", "bookings", 1, "linkedin", 51.5157, -0.1343, "confirmed"),
    ("Velvet Crumpet Co.", "bakery", "", 1, "facebook", 51.5123, -0.1299, "partly"),
    ("Hollow Oak Espresso", "coffee_shop", "hi", 1, "instagram", 51.5148, -0.1364, "confirmed"),
    ("Tangerine Umbrella", "cafe", "", 0, "facebook", 51.5162, -0.1322, ""),
    ("Crooked Ladle Bakery", "bakery", "hello", 1, "", 51.5111, -0.1351, "confirmed"),
    ("Snowglobe Espresso", "coffee_shop", "hello", 1, "instagram", 51.5131, -0.1375, "confirmed"),
    ("Fernwhistle Cafe", "cafe", "", 0, "", 51.5168, -0.1360, ""),
    ("Plum & Pocketwatch", "cafe", "table", 1, "", 51.5107, -0.1309, "partly"),
]
SEEN = {"Moth & Marmalade": dict(phoneReady=False), "Paper Otter Cafe": dict(year=2019), "Velvet Crumpet Co.": dict(secure=False, seconds=6.4)}
STAGES = [("The Third Kettle", "contacted", "2027-01-04", "Asked for a sketch of the home page. Send it on Monday.", "No website found"),
          ("Saffron Lighthouse", "replied", "2027-01-08", "Wants a page before spring.", "No website found, has an Instagram link"),
          ("Paper Otter Cafe", "won", "", "New site agreed.", "Its copyright line still says 2019"),
          ("Moth & Marmalade", "new", "", "", "Not made for phone screens, email is on its website")]
COMPANY = dict(id="made-up", name="Paper Kite Studio", intro="a small studio that builds websites for shops and cafes", forSite="We build fast, simple websites, from the first sketch to going live",
               forSocial="We run social pages, from the plan to the photos", forBetter="We turn visitors into bookings with small, clever improvements",
               sender="Asha Example", role="", email="hello@paperkite.example", phone="", website="", address="12 Sample Street, London")


def listing(i, row):
    name, kind, mailbox, site, social, lat, lng, check = row
    slug = re.sub(r"[^a-z]", "", name.lower().removeprefix("the ").split()[0])
    url = f"https://{slug}.example/" if site else ""
    numbers = [f"+44 20 7946 0{(i * 37 + 101) % 1000:03}"]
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


def squares():
    """How many businesses each square of the competitor map holds. Invented too."""
    dice, out = random.Random(7), {}
    y0, x0 = int(51.5136 // .005), int(-0.1335 // .005)
    for dy in range(-4, 5):
        for dx in range(-7, 8):
            gap = abs(dy - 2) <= 1 and abs(dx - 4) <= 1 or abs(dy + 2) <= 1 and abs(dx + 4) <= 1
            out[f"{y0 + dy}:{x0 + dx}"] = [dice.randint(60, 180), 0 if gap else dice.choice([1, 2, 3, 5, 8, 12])]
    return out


LIST = [listing(i, r) for i, r in enumerate(SAMPLE)]
RUN = dict(id="sample", title="Cafes, Bakeries in London (made-up sample)", startedAt="2026-12-22T10:00:00Z", finishedAt="2026-12-22T10:00:09Z",
           status="done", message="", release="sample data", listings=LIST, squares=squares(), whole=True)
SAVE = """run => new Promise((ok, no) => { const r = indexedDB.open('ultra-scraper')
  r.onerror = () => no(r.error)
  r.onsuccess = () => { const p = r.result.transaction('runs', 'readwrite').objectStore('runs').put(run); p.onsuccess = () => { r.result.close(); ok() } } })"""
PLACE = [dict(lat="51.5136", lon="-0.1335", display_name="Soho, London, England, United Kingdom", addresstype="suburb", boundingbox=["51.509", "51.518", "-0.142", "-0.128"])]

W, H, FPS = 1280, 800, 25


class Film:
    """A camera and a pointer that move over pictures of the app."""
    def __init__(self, path):
        self.pipe = subprocess.Popen(["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
                                      "-c:v", "libx264", "-crf", "8", "-preset", "veryfast", "-pix_fmt", "yuv420p", str(path)], stdin=subprocess.PIPE)
        self.camera, self.pointer, self.picture, self.first = (W / 2, H / 2, 1), (700, 560), None, None

    def draw(self, camera, pointer, press=0):
        x, y, zoom = camera
        w, h = W / zoom, H / zoom
        left, top = min(max(x - w / 2, 0), W - w), min(max(y - h / 2, 0), H - h)
        frame = self.picture.resize((W, H), Image.LANCZOS if zoom < 1.05 else Image.BICUBIC, box=(left * 2, top * 2, (left + w) * 2, (top + h) * 2))
        px, py, s = (pointer[0] - left) * zoom, (pointer[1] - top) * zoom, 1.35
        pen = ImageDraw.Draw(frame, "RGBA")
        if press: pen.ellipse([px - 30 * press, py - 30 * press, px + 30 * press, py + 30 * press], fill=(212, 255, 58, int(190 * (1.1 - press))))
        shape = [(px + a * s, py + b * s) for a, b in [(0, 0), (0, 20), (5, 15.5), (8.5, 23), (12, 21.4), (8.6, 14.2), (15, 14)]]
        pen.polygon(shape, fill=(20, 19, 58, 255)); pen.line(shape + shape[:2], fill=(255, 255, 255, 255), width=2, joint="curve")
        return frame

    def write(self, frame):
        self.first = self.first or frame
        self.last = frame
        self.pipe.stdin.write(frame.tobytes())

    def show(self, picture, blend=0):
        """Changes to another picture of the app, with a short blend if asked."""
        old = self.picture and self.draw(self.camera, self.pointer)
        self.picture = picture
        if blend and old:
            new = self.draw(self.camera, self.pointer)
            for i in range(blend): self.write(Image.blend(old, new, (i + 1) / (blend + 1)))

    def go(self, seconds, camera=None, pointer=None):
        c0, p0, c1, p1 = self.camera, self.pointer, camera or self.camera, pointer or self.pointer
        n = max(1, round(seconds * FPS))
        for i in range(1, n + 1):
            t = i / n; e = t * t * t * (t * (6 * t - 15) + 10)
            self.write(self.draw(tuple(a + (b - a) * e for a, b in zip(c0, c1)), tuple(a + (b - a) * e for a, b in zip(p0, p1))))
        self.camera, self.pointer = c1, p1

    def click(self):
        for i in range(1, 7): self.write(self.draw(self.camera, self.pointer, i / 6))

    def end(self):
        for i in range(1, 9): self.write(Image.blend(self.last, self.first, i / 9)) if i > 1 else self.write(self.last)
        self.pipe.stdin.close(); self.pipe.wait()


def picture(page): return Image.open(io.BytesIO(page.screenshot(type="jpeg", quality=95))).convert("RGB")


def middle(target):
    b = target.bounding_box()
    return b["x"] + b["width"] / 2, b["y"] + b["height"] / 2


def save(im, name, width, quality=82):
    im.convert("RGB").resize((width, round(im.height * width / im.width)), Image.LANCZOS).save(OUT / f"{name}.webp", quality=quality, method=6)


OUT.mkdir(parents=True, exist_ok=True)
scratch = tempfile.TemporaryDirectory()
kept = pathlib.Path(scratch.name)
by_name = {l["name"]: l for l in LIST}
(kept / "companies.json").write_text(json.dumps([COMPANY]))
(kept / "leads.json").write_text(json.dumps([dict(id=by_name[n]["id"], listing=by_name[n], stage=s, note=note, followUp=f, why=why, addedAt="2026-12-22T10:00:00Z", changedAt="2026-12-22T10:00:00Z") for n, s, f, note, why in STAGES]))
app = subprocess.Popen([sys.executable, "-u", str(ROOT / "app/ultra_scraper.py"), "--no-browser", "--port", "8870", "--data", str(kept)], stdout=subprocess.PIPE, text=True)
try:
    url = next(m[0] for line in app.stdout if (m := re.search(r"http://\S+", line)))
    with sync_playwright() as p:
        proxy = os.environ.get("HTTPS_PROXY")
        browser = p.chromium.launch(executable_path=os.environ.get("CHROME") or None, proxy={"server": proxy, "bypass": "127.0.0.1"} if proxy else None)
        page = browser.new_page(viewport={"width": W, "height": H}, device_scale_factor=2, accept_downloads=True)
        page.route("**/nominatim.openstreetmap.org/**", lambda r: r.fulfill(json=PLACE, headers={"Access-Control-Allow-Origin": "*"}))
        page.route("**/*.amazonaws.com/**", lambda r: None)  # never answers, so the bar of a running search stays on the screen
        save(Image.open(ROOT / "docs/form.png").convert("RGB").crop((0, 0, 1760, 1040)), "form", 1408)  # the top of the README's picture
        page.goto(url); page.wait_for_selector("form"); page.wait_for_timeout(500)
        film = Film(kept / "film.mp4")

        # 1. A sentence fills in the form.
        film.camera, film.pointer = (200, 170, 1.9), (330, 330)
        film.show(picture(page)); film.go(.5, pointer=(150, 172)); page.click("#say"); film.show(picture(page)); film.click()
        for letter in "cafes and bakeries in London":
            page.keyboard.type(letter); film.show(picture(page)); film.go(.06)
        film.go(.7, pointer=middle(page.get_by_role("button", name="Fill in"))); film.click()
        page.get_by_role("button", name="Fill in").click(); film.show(picture(page)); film.go(.5)
        page.mouse.move(W - 5, 5); film.show(picture(page)); film.go(1.2, camera=(W / 2, H / 2, 1), pointer=(210, 640)); film.go(.3)
        film.go(.6, pointer=middle(page.get_by_role("button", name="Find businesses"))); film.click()
        page.get_by_role("button", name="Find businesses").click(); page.wait_for_selector(".progress"); page.wait_for_timeout(1500)
        film.show(picture(page)); film.go(1)

        # 2. The results.
        page.evaluate(SAVE, RUN); page.reload(); page.wait_for_selector("form")
        page.click("header nav >> text=Runs"); page.click(".past li .name"); page.wait_for_selector(".head"); page.mouse.move(W - 5, 5); page.wait_for_timeout(300)
        film.show(picture(page), 6); film.go(.8, pointer=(700, 500)); save(picture(page), "results", 1600)
        film.go(1.2, camera=(860, 560, 1.45), pointer=(860, 520)); film.go(.5)
        page.select_option("select[aria-label=Order]", "score"); film.go(.7, camera=(860, 470, 1.35), pointer=middle(page.locator("select[aria-label=Order]"))); film.click()
        film.show(picture(page), 6); film.go(.8)
        name = page.locator("td .name", has_text="Moth & Marmalade")
        film.go(.6, pointer=middle(name)); film.click(); name.click(); page.wait_for_timeout(300); film.show(picture(page), 5); film.go(1, camera=(1040, 330, 1.75), pointer=(1200, 560)); film.go(1)
        save(picture(page).crop((1640, 0, 2560, 1600)), "details", 920)
        page.keyboard.press("Escape"); film.show(picture(page), 5)

        # 3. The maps.
        tab = page.get_by_role("tab", name="Map"); film.go(.8, camera=(W / 2, H / 2, 1), pointer=middle(tab)); film.click(); tab.click(); page.wait_for_timeout(5000)
        film.show(picture(page), 5); film.go(1.6, camera=(870, 520, 1.3))
        tab = page.get_by_role("tab", name="Competitors"); film.go(.5, pointer=middle(tab)); film.click(); tab.click(); page.wait_for_timeout(1500)
        for _ in range(2): page.click(".leaflet-control-zoom-out"); page.wait_for_timeout(700)  # far enough out to see the gaps
        page.mouse.move(W - 5, 5); page.wait_for_timeout(4000)
        film.show(picture(page), 5); film.go(1.7, camera=(W / 2, H / 2, 1)); save(Image.open(io.BytesIO(page.locator(".map").screenshot())), "rivals", 1400, 78)

        # 4. A file, as the app makes it.
        page.get_by_role("tab", name="Table").click()
        with page.expect_download() as got: page.get_by_role("button", name="PDF", exact=True).click()
        got.value.save_as(kept / "sample.pdf")
        subprocess.run(["pdftoppm", "-r", "150", "-f", "1", "-l", "1", "-png", "-singlefile", str(kept / "sample.pdf"), str(kept / "sheet")], check=True)
        save(Image.open(kept / "sheet.png"), "pdf", 1100, 85)

        # 5. Leads and email drafts.
        tab = page.locator("header nav >> text=Leads"); film.go(.5, pointer=middle(tab)); film.click(); tab.click(); page.wait_for_selector(".leads"); page.mouse.move(W - 5, 5)
        film.show(picture(page), 5); film.go(1.8, camera=(700, 330, 1.2), pointer=(760, 560)); film.end(); save(picture(page).crop((0, 0, 2560, 1500)), "leads", 1500)
        page.click("header nav >> text=Emails"); page.click("text=New campaign"); page.select_option("dialog select >> nth=0", "sample"); page.click("text=Write the drafts")
        page.wait_for_selector(".letter"); page.wait_for_timeout(300); save(picture(page), "emails", 1500)

        # The film's still picture, and the picture that shows when somebody shares the link.
        film.first = None
        results = Image.open(OUT / "results.webp"); save(results, "film", 1280, 80)
        shot = "data:image/webp;base64," + base64.b64encode((OUT / "results.webp").read_bytes()).decode()
        logo = "data:image/svg+xml;base64," + base64.b64encode((ROOT / "web/public/icon.svg").read_bytes()).decode()
        page.set_viewport_size({"width": 1200, "height": 630})
        page.evaluate("""([shot, logo]) => { document.body.innerHTML = `<div style="position:fixed;inset:0;background:#2b1fe0;color:#fff;overflow:hidden;font-family:'Onest Variable'">
          <img src="${logo}" style="position:absolute;left:46px;top:40px;width:84px"><b style="position:absolute;left:136px;top:62px;font-size:34px;letter-spacing:-.03em">Ultra Scraper</b>
          <div style="position:absolute;left:60px;top:170px;width:520px;font-size:80px;line-height:.96;font-weight:750;letter-spacing:-.05em">Find real businesses. Anywhere.</div>
          <div style="position:absolute;left:62px;top:510px;font-size:27px;background:#d4ff3a;color:#14133a;padding:14px 22px;border-radius:12px;font-weight:650">Free, from open map data</div>
          <img src="${shot}" style="position:absolute;left:640px;top:96px;width:960px;border-radius:14px;box-shadow:0 0 0 10px #14133a"></div>` }""", [shot, logo])
        page.wait_for_timeout(500)
        Image.open(io.BytesIO(page.screenshot())).convert("RGB").resize((1200, 630), Image.LANCZOS).save(OUT / "share.jpg", quality=86)
        browser.close()
finally:
    app.terminate()
raw = str(kept / "film.mp4")
quiet = ["ffmpeg", "-y", "-loglevel", "error", "-i", raw, "-an", "-map_metadata", "-1"]
subprocess.run([*quiet, "-c:v", "libx264", "-crf", "25", "-preset", "slow", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(OUT / "film.mp4")], check=True)
subprocess.run([*quiet, "-c:v", "libvpx-vp9", "-crf", "45", "-b:v", "0", "-row-mt", "1", "-cpu-used", "3", str(OUT / "film.webm")], check=True)
for f in sorted(OUT.iterdir()): print(f.name, f.stat().st_size // 1000, "kB")
