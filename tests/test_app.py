import http.server, json, pathlib, sys, tempfile, threading, time, unittest, urllib.error, urllib.request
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

    def test_notes_the_health_of_a_website(self):
        got = self.r.read(self.base + "/", "Blue Lotus Dental", ["+91 98765 43210"])
        self.assertEqual((got["phoneReady"], got["secure"], got["seenPhones"]), (False, False, ["+91 98765 43210"]))
        self.assertEqual(self.r.read(self.base + "/nothing")["problemKind"], "missing")
        self.assertEqual(self.r.read(self.base + "/broken")["problemKind"], "asked")

    def test_mail_answers(self):
        self.assertEqual(reader.mail_answer({"Status": 3}), "no")
        self.assertEqual(reader.mail_answer({"Status": 0, "Answer": [{"type": 15, "data": "0 ."}]}), "no")
        self.assertEqual(reader.mail_answer({"Status": 0, "Answer": [{"type": 15, "data": "10 mx.bluelotus.example."}]}), "yes")
        self.assertEqual(reader.mail_answer({"Status": 0}), "")
        self.assertEqual(reader.mail_answer({"Status": 2}), "")

    def test_reads_contact_pages_first(self):
        links = ["/privacy-policy", "/about", "/our-branches", "/contact", "/blog", "https://elsewhere.test/contact", "/contact/"]
        self.assertEqual([u.rsplit("/", 1)[1] for u in reader.contact_pages("https://bluelotus.example/", links)], ["contact", "our-branches", "about", "privacy-policy"])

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
        self.folder = tempfile.TemporaryDirectory()
        self.addCleanup(self.folder.cleanup)
        self.server = ultra_scraper.make_server(0, "right-key", None, self.folder.name)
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

    def call(self, path, body=None, **headers):
        req = urllib.request.Request(self.base + path, None if body is None else json.dumps(body).encode(), {k.replace("_", "-"): v for k, v in headers.items()})
        try:
            with urllib.request.urlopen(req) as res:
                return res.status, json.load(res)
        except urllib.error.HTTPError as e:
            return e.code, json.load(e)

    def test_keeps_data_on_this_computer(self):
        page = dict(Origin=self.base, X_Ultra_Key="right-key")
        self.assertEqual(self.call("/api/load", {"kind": "leads"}, **page), (200, {"value": None}))
        self.call("/api/save", {"kind": "leads", "value": [{"note": "ಕನ್ನಡ"}]}, **page)
        self.assertEqual(self.call("/api/load", {"kind": "leads"}, **page)[1]["value"], [{"note": "ಕನ್ನಡ"}])
        self.assertEqual(self.call("/api/save", {"kind": "../x", "value": 1}, **page)[0], 404)
        self.assertEqual(self.call("/api/load", {"kind": "leads"})[0], 403)
        pathlib.Path(self.folder.name, "leads.json").write_text("{broken")
        self.assertIn("can't be read", self.call("/api/load", {"kind": "leads"}, **page)[1]["problem"])

    def test_reads_websites_side_by_side(self):
        class Slow:
            def read(self, url, *rest):
                time.sleep(0.2)
                return {"url": url} if url != "bad" else {}["x"]
        self.server.RequestHandlerClass.reader = Slow()
        sites = [{"url": str(i)} for i in range(24)] + [{"url": "bad"}]
        req = urllib.request.Request(self.base + "/api/read", json.dumps({"sites": sites}).encode(), {"Origin": self.base, "X-Ultra-Key": "right-key"})
        started = time.monotonic()
        with urllib.request.urlopen(req) as res:
            got = {r["i"]: r["check"] for r in map(json.loads, res)}
        self.assertLess(time.monotonic() - started, 2)
        self.assertEqual([got[i]["url"] for i in range(24)], [str(i) for i in range(24)])
        self.assertFalse(got[24]["ok"])

    def test_n8n_only_when_switched_on_and_never_for_websites(self):
        page, key = dict(Origin=self.base, X_Ultra_Key="right-key"), "k" * 40
        search, n8n = {"categories": ["gyms"], "places": "Jaipur"}, dict(Authorization="Bearer " + key)
        self.assertEqual(self.call("/v1/runs", search, **n8n)[0], 401)
        self.call("/api/save", {"kind": "settings", "value": {"n8nOn": True, "n8nKey": key}}, **page)
        self.assertEqual(self.call("/v1/runs", search, Authorization="Bearer wrong")[0], 401)
        self.assertEqual(self.call("/v1/runs", search, Origin="https://evil.test", **n8n)[0], 401)
        self.assertEqual(self.call("/v1/runs", search, Host="evil.test", **n8n)[0], 401)
        self.assertIn("max", self.call("/v1/runs", {**search, "max": 0}, **n8n)[1]["error"])
        self.assertIn("places", self.call("/v1/runs", {"categories": ["gyms"]}, **n8n)[1]["error"])
        status, job = self.call("/v1/runs", search, **n8n)
        self.assertEqual((status, job["status"]), (202, "waiting"))
        got = self.call("/api/next", {}, **page)[1]["job"]
        self.assertEqual((got["id"], got["wanted"]["places"], got["wanted"]["max"]), (job["id"], ["Jaipur"], 100))
        self.call("/api/job", {"id": job["id"], "status": "done", "businesses": [{"name": "Made up"}]}, **page)
        self.assertEqual(self.call(f"/v1/runs/{job['id']}", **n8n)[1]["count"], 1)
        self.assertEqual(self.call(f"/v1/runs/{job['id']}/businesses", **n8n), (200, [{"name": "Made up"}]))
        self.assertEqual(self.call(f"/v1/runs/{job['id']}/businesses")[0], 401)

    def test_listens_on_this_computer_only(self):
        self.assertEqual(self.server.server_address[0], "127.0.0.1")

    def test_no_files_outside_the_page(self):
        import http.client
        c = http.client.HTTPConnection("127.0.0.1", self.server.server_port)
        c.request("GET", "/../reader.py")
        self.assertEqual(c.getresponse().status, 404)


if __name__ == "__main__":
    unittest.main()
