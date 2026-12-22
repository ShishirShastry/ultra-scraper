"""Ultra Scraper on your own computer. Needs only Python 3.9 or newer:  python app/ultra_scraper.py

It opens a page that only this computer can reach. Every action needs a private key made
fresh at each start, so no other person, device or website can use it.
"""
import argparse
import hmac
import json
import mimetypes
import pathlib
import os
import secrets
import sys
import threading
import time
import urllib.error
import urllib.request
import webbrowser
from concurrent.futures import ThreadPoolExecutor, as_completed
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

if getattr(sys, "frozen", False):  # the downloaded apps bring their own list of trusted certificates
    import certifi
    os.environ.setdefault("SSL_CERT_FILE", certifi.where())
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from reader import Reader  # noqa: E402

PAGES = (pathlib.Path(getattr(sys, "_MEIPASS", pathlib.Path(__file__).resolve().parent)) / "page").resolve()  # a link in Mac apps
DATA = pathlib.Path(__file__).resolve().parent.parent / "my data"  # yours alone: never uploaded, never in a release
KINDS = ("companies", "campaigns", "never", "settings", "marks", "leads", "saved")
mimetypes.add_type("text/javascript", ".js")
MAX_BODY = 40_000_000
AT_ONCE = 24  # websites read side by side. Each one still gets only one request a second.


def texts(value, most=20):
    return [v[:300] for v in value if isinstance(v, str)][:most] if isinstance(value, list) else []


class Store:
    """Companies, campaigns, leads, marks and settings, as plain files in "my data"."""
    def __init__(self, folder):
        self.folder, self.lock = pathlib.Path(folder), threading.Lock()

    def load(self, kind):
        try:
            return json.loads((self.folder / f"{kind}.json").read_text("utf-8"))
        except FileNotFoundError:
            return None

    def save(self, kind, value):
        with self.lock:
            self.folder.mkdir(exist_ok=True)
            new = self.folder / f"{kind}.new"
            new.write_text(json.dumps(value, ensure_ascii=False, indent=1), "utf-8")
            os.replace(new, self.folder / f"{kind}.json")


class Jobs:
    """Searches asked for by n8n. The open page does them, because the search itself runs there."""
    KEEP, SILENCE = 20, 180

    def __init__(self):
        self.jobs, self.news = {}, threading.Condition()

    def add(self, wanted):
        with self.news:
            job = {"id": secrets.token_hex(8), "status": "waiting", "message": "", "wanted": wanted, "businesses": [], "seen": time.monotonic()}
            for old in [j["id"] for j in self.jobs.values() if j["status"] in ("done", "failed")][:max(0, len(self.jobs) + 1 - self.KEEP)]:
                del self.jobs[old]
            if len(self.jobs) >= self.KEEP:
                return None
            self.jobs[job["id"]] = job
            self.news.notify()
            return job

    def next(self, wait=20):
        with self.news:
            def first():
                return next((j for j in self.jobs.values() if j["status"] == "waiting"), None)
            job = self.news.wait_for(first, wait)
            if job:
                job.update(status="running", seen=time.monotonic())
            return job and {"id": job["id"], "wanted": job["wanted"]}

    def update(self, id, status, message, businesses):
        with self.news:
            job = self.jobs.get(id)
            if job and job["status"] == "running":
                job.update(status=status, message=message, businesses=businesses, seen=time.monotonic())
            return bool(job)

    def get(self, id):
        with self.news:
            job = self.jobs.get(id)
            if job and job["status"] == "running" and time.monotonic() - job["seen"] > self.SILENCE:
                job.update(status="failed", message="The Ultra Scraper page was closed during the search.")
            return job


def wanted(data):
    """Checks a search asked for by n8n, and says plainly what is wrong with it."""
    def words(name, most):
        value = data.get(name)
        value = [value] if isinstance(value, str) else value
        out = [v.strip() for v in texts(value, most) if v.strip()]
        if not out:
            raise ValueError(f'"{name}" is missing. Give a text or a list of texts.')
        return out
    out = {"categories": words("categories", 20), "places": words("places", 20)}
    limit = data.get("max", 100)
    if type(limit) is not int or not 1 <= limit <= 5000:
        raise ValueError('"max" must be a whole number from 1 to 5000.')
    radius = data.get("radiusKm")
    if radius is not None and (type(radius) not in (int, float) or not 0 < radius <= 50):
        raise ValueError('"radiusKm" must be a number up to 50.')
    website = data.get("website", "any")
    if website not in ("any", "with", "without"):
        raise ValueError('"website" must be "any", "with" or "without".')
    out.update(max=limit, radiusKm=radius, website=website)
    for name, usual in (("needPhone", False), ("needEmail", False), ("readWebsites", True), ("onlyNew", False)):
        out[name] = data.get(name, usual)
        if type(out[name]) is not bool:
            raise ValueError(f'"{name}" must be true or false.')
    return out


def post(url, data):
    """Hands results to the webhook address the person typed in."""
    if not url.lower().startswith(("http://", "https://")):
        return {"ok": False, "problem": "The address must start with http:// or https://"}
    req = urllib.request.Request(url, json.dumps(data).encode(), {"Content-Type": "application/json", "User-Agent": "UltraScraper"})
    try:
        with urllib.request.urlopen(req, timeout=30) as res:
            return {"ok": True, "problem": "", "status": res.status}
    except urllib.error.HTTPError as e:
        hint = " In n8n, the workflow must be active, or listening for a test event." if e.code == 404 else ""
        return {"ok": False, "problem": f"The webhook answered with error {e.code}.{hint}"}
    except (OSError, ValueError) as e:
        return {"ok": False, "problem": f"The webhook could not be reached ({getattr(e, 'reason', e)})."}


class Handler(BaseHTTPRequestHandler):
    server_version = "UltraScraper"
    key, reader, store, jobs = "", None, None, None

    def log_message(self, *args):
        pass

    def own_address(self):
        return self.headers.get("Host") in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}")

    def send(self, status, body, kind="application/json; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        if body is not None:
            self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body or b"")

    def read_all(self, sites):
        """Reads many websites side by side and sends each result as one line as soon as it is there."""
        self.send(200, None, "application/x-ndjson")
        pool = ThreadPoolExecutor(AT_ONCE)

        def read(s):
            try:
                return self.reader.read(str(s["url"])[:2000], str(s.get("name", ""))[:300], texts(s.get("phones")), texts(s.get("emails")))
            except Exception:  # one odd website must not end the whole search
                return {"url": s["url"], "ok": False, "problem": "The website could not be read.", "problemKind": "other", "emails": [], "phones": [], "socials": []}
        try:
            jobs = {pool.submit(read, s): i
                    for i, s in enumerate(sites)}
            for job in as_completed(jobs):
                self.wfile.write(json.dumps({"i": jobs[job], "check": job.result()}).encode() + b"\n")
                self.server.quiet = 0
        finally:  # also when the search was stopped in the page
            pool.shutdown(wait=False, cancel_futures=True)

    def answer(self, status, data):
        self.send(status, json.dumps(data).encode())

    def from_n8n(self):
        """n8n has its own lasting key, which works only while n8n is switched on in the app. Web pages are refused."""
        port = self.server.server_port
        if self.headers.get("Host") not in (f"127.0.0.1:{port}", f"localhost:{port}", f"host.docker.internal:{port}") or self.headers.get("Origin"):
            return False
        settings = self.store.load("settings") or {}
        own, given = str(settings.get("n8nKey") or ""), self.headers.get("Authorization", "").encode("latin-1", "replace")
        return settings.get("n8nOn") is True and len(own) >= 24 and hmac.compare_digest(given, f"Bearer {own}".encode())

    def n8n(self, data=None):
        if not self.from_n8n():
            return self.answer(401, {"error": "Switch n8n on in Ultra Scraper and use the key shown there."})
        parts = self.path.split("?")[0].strip("/").split("/")
        if data is not None and parts == ["v1", "runs"]:
            try:
                job = self.jobs.add(wanted(data))
            except ValueError as e:
                return self.answer(400, {"error": str(e)})
            return self.answer(202, {"id": job["id"], "status": job["status"]}) if job else self.answer(429, {"error": "Too many searches are waiting."})
        job = self.jobs.get(parts[2]) if data is None and len(parts) in (3, 4) and parts[:2] == ["v1", "runs"] else None
        if job and len(parts) == 3:
            note = "Open Ultra Scraper's page in your browser, and it starts." if job["status"] == "waiting" else job["message"]
            return self.answer(200, {"id": job["id"], "status": job["status"], "message": note, "count": len(job["businesses"])})
        if job and parts[3] == "businesses":
            return self.answer(200, job["businesses"])
        self.answer(404, {"error": "Not found"})

    def do_GET(self):
        if self.path.startswith("/v1/"):
            return self.n8n()
        if not self.own_address():
            return self.answer(403, {"error": "Not allowed"})
        name = self.path.split("?")[0].lstrip("/") or "index.html"
        file = (PAGES / name).resolve()
        if not file.is_relative_to(PAGES) or not file.is_file():
            return self.answer(404, {"error": "Not found"})
        self.send(200, file.read_bytes(), mimetypes.guess_type(file.name)[0] or "application/octet-stream")

    def do_POST(self):
        own = {f"http://127.0.0.1:{self.server.server_port}", f"http://localhost:{self.server.server_port}"}
        given = self.headers.get("X-Ultra-Key", "").encode("latin-1", "replace")
        outside = self.path.startswith("/v1/")
        if outside and not self.from_n8n():
            return self.n8n({})
        if not outside and (not self.own_address() or self.headers.get("Origin") not in own or not hmac.compare_digest(given, self.key.encode())):
            return self.answer(403, {"error": "Not allowed"})
        try:
            size = int(self.headers.get("Content-Length") or 0)
            if not 0 < size <= MAX_BODY:
                raise ValueError
            data = json.loads(self.rfile.read(size))
            if not isinstance(data, dict):
                raise ValueError
        except ValueError:
            return self.answer(400, {"error": "Bad request"})
        if outside:
            return self.n8n(data)
        self.server.quiet = 0
        if self.path == "/api/hello":
            return self.answer(200, {"ok": True, "canQuit": bool(getattr(sys, "frozen", False))})
        if self.path == "/api/quit":
            self.answer(200, {"ok": True})
            return threading.Thread(target=self.server.shutdown).start()
        if self.path == "/api/read" and isinstance(data.get("sites"), list) and all(isinstance(s, dict) and s.get("url") for s in data["sites"]):
            return self.read_all(data["sites"][:5000])
        if self.path == "/api/mail":
            with ThreadPoolExecutor(8) as pool:
                domains = texts(data.get("domains"), 200)
                return self.answer(200, dict(zip(domains, pool.map(self.reader.takes_mail, domains))))
        if self.path == "/api/load" and data.get("kind") in KINDS:
            try:
                return self.answer(200, {"value": self.store.load(data["kind"])})
            except ValueError:
                return self.answer(200, {"value": None, "problem": f"“my data/{data['kind']}.json” can't be read. Repair or move that file, then start again."})
        if self.path == "/api/save" and data.get("kind") in KINDS and "value" in data:
            self.store.save(data["kind"], data["value"])
            return self.answer(200, {"ok": True})
        if self.path == "/api/next":
            return self.answer(200, {"job": self.jobs.next()})
        if self.path == "/api/job" and data.get("status") in ("running", "done", "failed") and isinstance(data.get("businesses"), list):
            return self.answer(200, {"ok": self.jobs.update(str(data.get("id")), data["status"], str(data.get("message", ""))[:500], data["businesses"])})
        if self.path == "/api/webhook" and isinstance(data.get("url"), str):
            return self.answer(200, post(data["url"].strip(), data.get("data")))
        self.answer(404, {"error": "Not found"})


class Server(ThreadingHTTPServer):
    allow_reuse_address = os.name != "nt"  # Windows would let two programs share the port
    daemon_threads = True

    def handle_error(self, request, client_address):
        if not isinstance(sys.exc_info()[1], ConnectionError):  # a stopped search or a closed tab is no error
            super().handle_error(request, client_address)


def make_server(port, key, reader, folder=DATA):
    kind = type("OwnHandler", (Handler,), {"key": key, "reader": reader, "store": Store(folder), "jobs": Jobs()})
    server = Server(("127.0.0.1", port), kind)
    server.quiet = 0
    return server


def data_folder():
    """"my data" beside the app where there is one. A downloaded app without one keeps it in your home folder."""
    if not getattr(sys, "frozen", False):
        return DATA
    exe = pathlib.Path(sys.executable).resolve()
    beside = (exe.parents[3] if sys.platform == "darwin" and len(exe.parents) > 3 else exe.parent) / "my data"
    return beside if beside.is_dir() else pathlib.Path.home() / "Ultra Scraper data"


def reopen(folder, port):
    """Started a second time: shows the copy that is already running."""
    try:
        key = (folder / "running.txt").read_text("utf-8").strip()
        own = f"http://127.0.0.1:{port}"
        req = urllib.request.Request(own + "/api/hello", b"{}", {"X-Ultra-Key": key, "Origin": own})
        with urllib.request.urlopen(req, timeout=5):
            webbrowser.open(f"{own}/#key={key}")
            return True
    except (OSError, ValueError):
        return False


def stop_when_left(server):
    """The downloaded app has no window of its own, so it ends once its page has been closed for half an hour."""
    while True:
        time.sleep(30)
        server.quiet += 1
        if server.quiet > 60:
            return server.shutdown()


def main():
    args = argparse.ArgumentParser(description="Ultra Scraper")
    args.add_argument("--port", type=int, default=8737)
    args.add_argument("--no-browser", action="store_true", help="print the address instead of opening it")
    args.add_argument("--data", type=pathlib.Path, help="keep leads, settings and campaigns in this folder")
    args = args.parse_args()
    folder, key, server = args.data or data_folder(), secrets.token_urlsafe(24), None
    for port in (args.port, *range(args.port + 1, args.port + 6)):
        try:
            server = make_server(port, key, Reader(), folder)
            break
        except OSError:
            if reopen(folder, port):
                return
    if not server:
        sys.exit(f"Ports {args.port} to {args.port + 5} are all in use by other programs.")
    address = f"http://127.0.0.1:{port}/#key={key}"
    folder.mkdir(exist_ok=True)
    note = folder / "running.txt"
    note.write_text(key, "utf-8")
    if os.name == "posix":
        note.chmod(0o600)
    if sys.stdout:  # the downloaded Windows and Mac apps have no text window
        print("Ultra Scraper is running. Keep this window open while you use it.\n\n   " + address + "\n\nPress Ctrl+C to stop.", flush=True)
    if not args.no_browser:
        webbrowser.open(address)
    if getattr(sys, "frozen", False):
        threading.Thread(target=stop_when_left, args=(server,), daemon=True).start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    note.unlink(missing_ok=True)


if __name__ == "__main__":
    main()
