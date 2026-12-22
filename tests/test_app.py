import http.server, json, pathlib, sys, threading, unittest, urllib.error, urllib.request
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / "app"))
import reader, ultra_scraper

SITE = {
    "/robots.txt": "User-agent: *\nDisallow: /private",
    "/": """<title>Blue Lotus Dental</title><script>var a="hidden@tracker.example"</script>
      <a href="/contact-us">Contact</a><a href="/about">About</a><a href="https://elsewhere.test/contact">x</a>
      <a href="https://www.facebook.com/sharer/sharer.php?u=1">Share</a><a href="https://instagram.com/made.up.for.tests/?hl=en">I</a>
      <a href="https://www.instagram.com/p/abc123/">post</a><a href="https://facebook.com/wix">wix</a>
      <img src="logo@2x.png"> name@example.com""",
    "/contact-us": """Call 098765 43210 or <a href="mailto:Care@BlueLotus.example?subject=Hi">mail</a> front.desk@bluelotus.example.
      <script type="application/ld+json">{"@graph":[{"telephone":"+91 80 2345 6789","sameAs":["https://www.linkedin.com/company/made-up-for-tests","https://in.linkedin.com/in/someone"]}]}</script>""",
    "/private": "secret@bluelotus.example", "/broken": None,
}


class Site(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        body = SITE.get(self.path)
        self.send_response(403 if self.path == "/broken" else 200 if body else 404)
        self.send_header("Content-Type", "text/plain" if self.path == "/robots.txt" else "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write((body or "").encode())

    def log_message(self, *a): pass


def serve(server):
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return f"http://127.0.0.1:{server.server_port}"


class ReaderTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.base = serve(http.server.ThreadingHTTPServer(("127.0.0.1", 0), Site))
        cls.r = reader.Reader(check_host=lambda h: None, pause=0)

    def test_finds_only_what_is_written(self):
        got = self.r.read(self.base + "/", "Blue Lotus Dental Clinic", ["+91 98765 43210"], ["care@bluelotus.example"])
        self.assertTrue(got["ok"], got)
        self.assertEqual({e["value"] for e in got["emails"]}, {"care@bluelotus.example", "front.desk@bluelotus.example"})
        self.assertTrue(got["emails"][0]["page"].endswith("/contact-us"))
        self.assertEqual({s["value"] for s in got["socials"]}, {"https://instagram.com/made.up.for.tests", "https://www.linkedin.com/company/made-up-for-tests"})
        self.assertEqual([p["value"] for p in got["phones"]], ["09876543210", "+918023456789"])
        self.assertTrue(got["nameOnSite"] and got["phoneOnSite"] and got["emailOnSite"])

    def test_does_not_confirm_another_business(self):
        got = self.r.read(self.base + "/", "Green Valley Dental", ["+91 90000 00000"], [])
        self.assertFalse(got["nameOnSite"] or got["phoneOnSite"] or got["emailOnSite"])

    def test_keeps_out_where_asked(self):
        self.assertIn("asks automatic tools", self.r.read(self.base + "/private")["problem"])
        self.assertIn("refused", self.r.read(self.base + "/broken")["problem"])

    def test_never_reads_the_home_network(self):
        for url in ("http://127.0.0.1/", "http://192.168.1.1/", "http://localhost/", "file:///etc/passwd"):
            got = reader.Reader(pause=0).read(url)
            self.assertFalse(got["ok"], url)


class ServerTest(unittest.TestCase):
    def setUp(self):
        self.server = ultra_scraper.make_server(0, "right-key", None)
        self.base = serve(self.server)

    def ask(self, **headers):
        req = urllib.request.Request(self.base + "/api/hello", b"{}", {k.replace("_", "-"): v for k, v in headers.items()})
        try:
            return urllib.request.urlopen(req).status
        except urllib.error.HTTPError as e:
            return e.code

    def test_only_its_own_page_with_the_key(self):
        self.assertEqual(self.ask(Origin=self.base, X_Ultra_Key="right-key"), 200)
        self.assertEqual(self.ask(Origin=self.base, X_Ultra_Key="wrong"), 403)
        self.assertEqual(self.ask(Origin=self.base), 403)
        self.assertEqual(self.ask(Origin="https://shishirshastry.github.io", X_Ultra_Key="right-key"), 403)
        self.assertEqual(self.ask(X_Ultra_Key="right-key"), 403)
        self.assertEqual(self.ask(Origin=self.base, X_Ultra_Key="right-key", Host="evil.test"), 403)

    def test_listens_on_this_computer_only(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")

    def test_no_files_outside_the_page(self):
        import http.client
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        c.request("GET", "/../reader.py")
        self.assertEqual(c.getresponse().status, 404)


if __name__ == "__main__":
    unittest.main()
