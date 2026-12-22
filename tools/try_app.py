"""Starts a built app the way a person would and checks that it answers:  python tools/try_app.py <program>"""
import json, pathlib, subprocess, sys, time, urllib.request

note = pathlib.Path.home() / "Ultra Scraper data" / "running.txt"
note.unlink(missing_ok=True)
app = subprocess.Popen([sys.argv[1], "--no-browser", "--port", "8790"])
own = "http://127.0.0.1:8790"
try:
    for _ in range(120):
        if note.exists() and note.read_text().strip():
            break
        assert app.poll() is None, f"The app ended with code {app.returncode}"
        time.sleep(0.5)
    key = note.read_text().strip()

    def ask(what, body):
        req = urllib.request.Request(f"{own}/api/{what}", json.dumps(body).encode(), {"X-Ultra-Key": key, "Origin": own})
        return json.load(urllib.request.urlopen(req, timeout=90))

    page = urllib.request.urlopen(own + "/").read().decode()
    assert "Ultra Scraper" in page and "assets/" in page
    assert ask("hello", {}) == {"ok": True, "canQuit": True}
    got = ask("read", {"sites": [{"url": "http://www.python.org/", "name": "Python"}]})["check"]
    assert got["ok"] and got["secure"] and got["nameOnSite"], got
    print("website read:", got["url"], got["seconds"], "s, pages", got["pages"])
    print("takes mail:", ask("mail", {"domains": ["gmail.com", "example.com", "no-such-domain-for-tests.invalid"]}))
    ask("quit", {})
    print("ended with code", app.wait(20))
    assert app.returncode == 0 and not note.exists()
finally:
    if app.poll() is None:
        app.kill()
