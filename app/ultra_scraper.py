"""Ultra Scraper on your own computer. Needs only Python 3.9 or newer:  python app/ultra_scraper.py

It opens a page that only this computer can reach. Every action needs a private key made
fresh at each start, so no other person, device or website can use it.
"""
import argparse
import hmac
import json
import mimetypes
import pathlib
import secrets
import sys
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from reader import Reader  # noqa: E402

PAGES = pathlib.Path(__file__).resolve().parent / "page"
mimetypes.add_type("text/javascript", ".js")
MAX_BODY = 20_000


def texts(value, most=20):
    return [v[:300] for v in value if isinstance(v, str)][:most] if isinstance(value, list) else []


class Handler(BaseHTTPRequestHandler):
    server_version = "UltraScraper"
    key, reader = "", None

    def log_message(self, *args):
        pass

    def own_address(self):
        return self.headers.get("Host") in (f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}")

    def send(self, status, body, kind="application/json; charset=utf-8"):
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("Cache-Control", "no-cache")
        self.end_headers()
        self.wfile.write(body)

    def answer(self, status, data):
        self.send(status, json.dumps(data).encode())

    def do_GET(self):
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
        if not self.own_address() or self.headers.get("Origin") not in own or not hmac.compare_digest(given, self.key.encode()):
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
        if self.path == "/api/hello":
            return self.answer(200, {"ok": True})
        if self.path == "/api/read" and isinstance(data.get("url"), str):
            return self.answer(200, self.reader.read(
                data["url"][:2000], str(data.get("name", ""))[:300], texts(data.get("phones")), texts(data.get("emails"))))
        self.answer(404, {"error": "Not found"})


def make_server(port, key, reader):
    kind = type("OwnHandler", (Handler,), {"key": key, "reader": reader})
    return ThreadingHTTPServer(("127.0.0.1", port), kind)


def main():
    args = argparse.ArgumentParser(description="Ultra Scraper")
    args.add_argument("--port", type=int, default=8737)
    args.add_argument("--no-browser", action="store_true", help="print the address instead of opening it")
    args = args.parse_args()
    key = secrets.token_urlsafe(24)
    try:
        server = make_server(args.port, key, Reader())
    except OSError:
        sys.exit(f"Port {args.port} is in use. Ultra Scraper may already be running; close its window first.")
    address = f"http://127.0.0.1:{args.port}/#key={key}"
    print("Ultra Scraper is running. Keep this window open while you use it.\n\n   " + address + "\n\nPress Ctrl+C to stop.", flush=True)
    if not args.no_browser:
        webbrowser.open(address)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == "__main__":
    main()
