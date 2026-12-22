"""Reads a business's own website for its email addresses, phone numbers and social pages.

It only reports what is written on the site, with the page it was found on. It keeps to
robots.txt, waits between pages, and stops at captchas, logins and refusals.
"""
import datetime
import ipaddress
import json
import re
import socket
import threading
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
import urllib.robotparser
import zlib
from html.parser import HTMLParser

AGENT = "UltraScraper/0.1 (personal business contact lookup)"
TIMEOUT = 12
MAX_BYTES = 2_000_000
MAX_PAGES = 8
PAUSE = 1.0  # seconds between two requests to the same site

EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")
NOT_EMAIL = re.compile(
    r"@(example|domain|yourdomain|yoursite|mysite|test|sentry|wixpress)\.|@.*(sentry|wixpress)\."
    r"|^(your|yourname|name|user|username|email|test|abc|xyz)@|\.(png|jpe?g|gif|webp|svg|css|js)$", re.I)
# Pages that tend to hold contact details, the likeliest first.
CONTACT = [re.compile(p, re.I) for p in (
    r"contact|reach[-_ ]?us|get[-_ ]?in[-_ ]?touch|enquir|inquir|impressum|संपर्क", r"location|branch|find[-_ ]?us|visit|store[-_ ]?locator",
    r"about|who[-_ ]?we[-_ ]?are|team", r"book|appointment|reserv|admission", r"support|help|faq|privacy|terms")]
SPOKEN = re.compile(r"(?:\b(?:phone|tel|telephone|call|mobile|mob|ph|whatsapp|contact)\b)[^\d+@]{0,20}(\+?\d[\d\s().\-]{7,16}\d)", re.I)
YEAR = re.compile(r"(?:©|\(c\)|copyright)\D{0,12}(?:(?:19|20)\d\d\s*[-–]\s*)?((?:19|20)\d\d)", re.I)
SOCIAL = ("instagram.com", "facebook.com", "fb.com", "linkedin.com", "x.com", "twitter.com",
          "youtube.com", "youtu.be", "threads.net", "threads.com", "pinterest.com", "tiktok.com", "wa.me", "t.me")
NOT_PROFILE = re.compile(r"/(sharer?|share|intent|dialog|plugins|tr|hashtag|search|login|p|reel|status|watch|embed|"
                         r"shareArticle|sharing|explore|policies|privacy|help|events|groups)(\W|$)", re.I)
BUILDERS = {"wix", "wordpress", "wordpressdotcom", "squarespace", "godaddy", "shopify", "webflow", "elementor", "themeforest"}
COMMON = set("""the and of a an in at for by to our dr mr mrs ltd limited pvt private llp inc co company group services service
shop store centre center clinic hospital hotel restaurant cafe gym salon studio school academy institute agency india""".split())


class Problem(Exception):
    """A plain reason why a site could not be read, and its kind."""
    def __init__(self, text, kind="other"):
        super().__init__(text)
        self.kind = kind


class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.text, self.links, self.data, self.title = [], [], [], ""
        self.phone_ready = False
        self._skip, self._json, self._title = 0, False, False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("script", "style", "noscript", "template"):
            if tag == "script" and (a.get("type") or "").lower() == "application/ld+json":
                self._json = True
                self.data.append("")
            elif tag != "noscript":
                self._skip += 1
        elif tag == "title":
            self._title = True
        elif tag == "meta" and (a.get("name") or "").lower() == "viewport":
            self.phone_ready = "width" in (a.get("content") or "").lower()
        elif tag in ("a", "area") and a.get("href"):
            self.links.append(a["href"].strip())
        self.text.append(" ")

    def handle_endtag(self, tag):
        if tag == "script" and self._json:
            self._json = False
        elif tag in ("script", "style", "template") and self._skip:
            self._skip -= 1
        elif tag == "title":
            self._title = False
        self.text.append(" ")

    def handle_data(self, data):
        if self._json:
            self.data[-1] += data
        elif not self._skip:
            if self._title:
                self.title += data
            self.text.append(data)


def ask_dns(domain, kind):
    url = "https://dns.google/resolve?" + urllib.parse.urlencode({"name": domain, "type": kind})
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": AGENT}), timeout=TIMEOUT) as res:
        return json.load(res)


def gone(host):
    """Whether public DNS says there is no such address. A name this computer can't look up may still exist."""
    try:
        return ask_dns(host, "A").get("Status") == 3
    except (OSError, ValueError):
        return False


def public_address(host):
    """Refuses addresses on the computer or home network: only real websites are read."""
    try:
        found = {i[4][0] for i in socket.getaddrinfo(host, None)}
    except socket.gaierror:
        if gone(host):
            raise Problem("The website address does not exist.", "nodomain")
        raise Problem("The website address could not be looked up just now.")
    except OSError:
        raise Problem("The website did not answer.", "silent")
    if not all(ipaddress.ip_address(ip.split("%")[0]).is_global for ip in found):
        raise Problem("The address is not a public website.")


class Redirects(urllib.request.HTTPRedirectHandler):
    def __init__(self, check_host):
        self.check_host = check_host

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        parts = urllib.parse.urlsplit(newurl)
        if parts.scheme not in ("http", "https"):
            raise Problem("The website sends visitors somewhere that can't be read.")
        self.check_host(parts.hostname)
        return super().redirect_request(req, fp, code, msg, headers, newurl)


class Reader:
    def __init__(self, check_host=public_address, pause=PAUSE):
        self.check_host, self.pause = check_host, pause
        self.opener = urllib.request.build_opener(Redirects(check_host))
        self.robots, self.locks, self.last, self.took, self.mail = {}, {}, {}, {}, {}
        self.guard = threading.Lock()

    def _get(self, url):
        parts = urllib.parse.urlsplit(url)
        if parts.scheme not in ("http", "https") or not parts.hostname:
            raise Problem("This is not a website address.")
        self.check_host(parts.hostname)
        with self.guard:
            lock = self.locks.setdefault(parts.netloc, threading.Lock())
        with lock:
            wait = self.last.get(parts.netloc, 0) + self.pause - time.monotonic()
            if wait > 0:
                time.sleep(wait)
            safe = urllib.parse.quote(url, safe="%/:=&?~#+!$,;'@()*[]")
            req = urllib.request.Request(safe, headers={
                "User-Agent": AGENT, "Accept": "text/html,text/plain;q=0.9,*/*;q=0.5", "Accept-Encoding": "gzip"})
            started = time.monotonic()
            try:
                with self.opener.open(req, timeout=TIMEOUT) as res:
                    kind = res.headers.get_content_type()
                    body = res.read(MAX_BYTES)
                    if res.headers.get("Content-Encoding", "").lower() == "gzip":
                        body = zlib.decompressobj(31).decompress(body, MAX_BYTES)
                    self.took[url] = round(time.monotonic() - started, 1)
                    charset = res.headers.get_content_charset() or "utf-8"
                    try:
                        text = body.decode(charset, "replace")
                    except LookupError:
                        text = body.decode("utf-8", "replace")
                    return res.geturl(), kind, text
            finally:
                self.last[parts.netloc] = time.monotonic()

    def allowed(self, url):
        parts = urllib.parse.urlsplit(url)
        site = f"{parts.scheme}://{parts.netloc}"
        if site not in self.robots:
            rules = urllib.robotparser.RobotFileParser()
            try:
                _, _, text = self._get(site + "/robots.txt")
                rules.parse([] if "<html" in text[:500].lower() else text.splitlines())
            except urllib.error.HTTPError as e:
                if e.code in (401, 403, 429) or e.code >= 500:
                    rules.disallow_all = True
                else:
                    rules.allow_all = True
            rules.modified()
            self.robots[site] = rules
        return self.robots[site].can_fetch(AGENT, url)

    def page(self, url):
        if not self.allowed(url):
            raise Problem("The website asks automatic tools not to read it.", "asked")
        final, kind, text = self._get(url)
        if final != url and not self.allowed(final):
            raise Problem("The website asks automatic tools not to read it.", "asked")
        if kind not in ("text/html", "application/xhtml+xml"):
            raise Problem("The address is not a web page.")
        if re.search(r"cf-chl|challenge-platform/h/|g-recaptcha-response|captcha-delivery", text) and len(text) < 40_000:
            raise Problem("The website shows a captcha, so it was left alone.", "asked")
        page = Page()
        page.feed(text)
        page.close()
        return final, page

    def secure(self, url):
        """Old listings often say http. Uses https where the site has it."""
        if url.lower().startswith("http://"):
            better = "https://" + url[7:]
            try:
                self.allowed(better)  # Asks only for its rules, which are needed anyway.
                return better
            except (Problem, OSError, ValueError, zlib.error):
                pass
        return url

    def read(self, url, name="", phones=(), emails=()):
        """Reads the front page and up to seven pages that may hold contacts, until the listed phone and an email are found."""
        out = {"url": url, "checkedAt": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
               "ok": False, "problem": "", "problemKind": "", "seconds": 0, "phoneReady": True, "secure": True, "year": 0, "pages": 0, "nameOnSite": False, "phoneOnSite": False, "emailOnSite": False,
               "emails": [], "phones": [], "seenPhones": [], "socials": []}
        if not re.match(r"https?://", url, re.I):
            url = "https://" + url
        seen, texts = set(), []
        try:
            queue = [self.secure(url)]
            while queue and len(seen) < MAX_PAGES:
                target = queue.pop(0)
                if target.rstrip("/") in seen:
                    continue
                seen.add(target.rstrip("/"))
                try:
                    final, page = self.page(target)
                except (Problem, OSError, ValueError, zlib.error) as e:
                    if not texts:
                        raise
                    continue
                first = not texts
                text = "".join(page.text)
                texts.append(page.title + " " + text)
                self._collect(out, page, text, final)
                if first:
                    out["url"] = final
                    out.update(seconds=self.took.pop(target, 0), phoneReady=page.phone_ready, secure=final.startswith("https://"))
                    years = [int(y) for y in YEAR.findall(text)]
                    out["year"] = max(years) if years else 0
                    queue += contact_pages(final, page.links)
                if out["emails"] and phones and has_phone(phones, " ".join(texts), [p["value"] for p in out["phones"]]):
                    break
            out["ok"], out["pages"] = True, len(texts)
        except Problem as e:
            out["problem"], out["problemKind"] = str(e), e.kind
        except urllib.error.HTTPError as e:
            out["problem"] = ("The website refused to be read." if e.code in (401, 403, 429)
                              else "The page no longer exists." if e.code in (404, 410)
                              else f"The website answered with error {e.code}.")
            out["problemKind"] = "asked" if e.code in (401, 403, 429) else "missing" if e.code in (404, 410) else "server"
        except (OSError, ValueError, zlib.error) as e:
            secure = "CERTIFICATE" in str(e).upper()
            out["problem"] = "The website's security certificate is not valid." if secure else "The website did not answer."
            out["problemKind"] = "certificate" if secure else "silent"
        if out["ok"]:
            whole = " ".join(texts)
            out["nameOnSite"] = has_name(name, whole, out["url"])
            linked = [p["value"] for p in out["phones"]]
            out["seenPhones"] = [p for p in phones if has_phone([p], whole, linked)]
            out["phoneOnSite"] = bool(out["seenPhones"])
            known = {e["value"] for e in out["emails"]}
            out["emailOnSite"] = any(e.lower() in known for e in emails)
        return out

    def takes_mail(self, domain):
        """Whether a domain is set up to receive mail: "yes", "no", or "" when that is not clear.

        It asks Google's public DNS, and nothing is sent to the address. A yes says nothing about the mailbox itself.
        """
        domain = domain.strip().lower()
        if not re.fullmatch(r"[a-z0-9-]+(\.[a-z0-9-]+)+", domain):
            return "no"
        if domain not in self.mail:
            try:
                self.mail[domain] = mail_answer(ask_dns(domain, "MX"))
            except (OSError, ValueError):
                return ""
        return self.mail[domain]

    @staticmethod
    def _collect(out, page, text, where):
        def add(kind, value):
            if value and all(v["value"] != value for v in out[kind]):
                out[kind].append({"value": value, "page": where})

        def mail(value):
            value = value.strip(" .,;:<>\"'").lower()
            if EMAIL.fullmatch(value) and not NOT_EMAIL.search(value):
                add("emails", value)

        def linked(href):
            low = href.lower()
            if low.startswith("mailto:"):
                for m in EMAIL.findall(urllib.parse.unquote(href[7:]).split("?")[0]):
                    mail(m)
            elif low.startswith("tel:"):
                number = re.sub(r"[^\d+]", "", urllib.parse.unquote(href[4:]))
                if 8 <= len(number.strip("+")) <= 15:
                    add("phones", number)
            else:
                add("socials", profile(urllib.parse.urljoin(where, href)))

        for href in page.links:
            try:
                linked(href)
            except ValueError:
                pass
        for m in EMAIL.findall(text):
            mail(m)
        for m in SPOKEN.findall(text):
            if 10 <= len(re.sub(r"\D", "", m)) <= 13:
                add("phones", re.sub(r"[^\d+]", "", m))
        for raw in page.data:
            try:
                blocks = [json.loads(raw)]
            except ValueError:
                continue
            while blocks:
                b = blocks.pop()
                if isinstance(b, list):
                    blocks += b
                elif isinstance(b, dict):
                    blocks += [v for v in b.values() if isinstance(v, (dict, list))]
                    if isinstance(b.get("email"), str):
                        mail(re.sub("^mailto:", "", b["email"], flags=re.I))
                    if isinstance(b.get("telephone"), str):
                        linked("tel:" + b["telephone"])
                    same = b.get("sameAs")
                    for s in same if isinstance(same, list) else [same]:
                        if isinstance(s, str) and s.startswith("http"):
                            linked(s)


def profile(url):
    """The address of a social page, or nothing for share buttons, posts and website builders' own pages."""
    parts = urllib.parse.urlsplit(url)
    host = (parts.hostname or "").lower()
    if parts.scheme not in ("http", "https") or not any(host == d or host.endswith("." + d) for d in SOCIAL):
        return ""
    path = parts.path.rstrip("/")
    if len(path) < 2 or NOT_PROFILE.search(path + "/") or path.strip("/").lower() in BUILDERS:
        return ""
    if host.endswith("linkedin.com") and not re.match(r"/(company|school|showcase)/", path):
        return ""  # a person's own page, often a reviewer's or the web designer's
    query = parts.query if path.endswith("profile.php") else ""
    return urllib.parse.urlunsplit(("https", host, path, query, ""))


def contact_pages(base, links):
    home, found = urllib.parse.urlsplit(base), {}
    for href in links:
        try:
            url = urllib.parse.urldefrag(urllib.parse.urljoin(base, href))[0]
            parts = urllib.parse.urlsplit(url)
        except ValueError:
            continue
        same = (parts.hostname or "").removeprefix("www.") == (home.hostname or "").removeprefix("www.")
        rank = next((i for i, p in enumerate(CONTACT) if p.search(parts.path)), None)
        if same and parts.scheme in ("http", "https") and rank is not None:
            found.setdefault(url.rstrip("/"), (rank, len(parts.path), url))
    return [u for _, _, u in sorted(found.values())][:MAX_PAGES - 1]


def mail_answer(answer):
    if answer.get("Status") == 3:
        return "no"  # the domain does not exist
    if answer.get("Status") != 0:
        return ""
    hosts = [str(a.get("data", "")).split()[-1:] for a in answer.get("Answer", []) if a.get("type") == 15]
    if not hosts:
        return ""  # mail may still go to the website's own server
    return "no" if all(h in ([], ["."]) for h in hosts) else "yes"


def plain(text):
    text = unicodedata.normalize("NFKD", text).lower()
    return "".join(c for c in text if not unicodedata.combining(c) or not c.isascii() and ord(c) > 0x36F)


def has_name(name, text, url):
    words = [w for w in re.findall(r"\w+", plain(re.sub(r"['’]", "", name))) if len(w) > 1]
    own = [w for w in words if w not in COMMON] or words
    if not own:
        return False
    page = set(re.findall(r"\w+", plain(re.sub(r"['’]", "", text))))
    host = re.sub(r"[^a-z0-9]", "", (urllib.parse.urlsplit(url).hostname or ""))
    return all(w in page for w in own) or (len("".join(own)) >= 5 and "".join(own) in host)


def has_phone(phones, text, linked):
    seen = {re.sub(r"\D", "", m) for m in re.findall(r"\+?\d[\d\s().\-–/]{6,}\d", text)}
    seen |= {re.sub(r"\D", "", p) for p in linked}
    for p in phones:
        end = re.sub(r"\D", "", p)[-9:]
        if len(end) == 9 and any(end in s for s in seen):
            return True
    return False
