#!/usr/bin/env python3
"""Stops a commit or push that holds private names, email addresses or keys.

The private names are never in this repository. They sit in a list on your own computer:
~/.ultra-scraper/private-words.txt, or the file named in ULTRA_SCRAPER_PRIVATE_WORDS.
Without that list the check refuses everything, so it can't be skipped by accident.

  python3 tools/leak_check.py staged            what the next commit would add
  python3 tools/leak_check.py message FILE      a commit message
  python3 tools/leak_check.py push              commits about to be pushed (git's pre-push input)
  python3 tools/leak_check.py history           every commit, author, message and file so far
  python3 tools/leak_check.py files PATH...     files and folders, including inside zips
"""
import gzip, io, os, pathlib, re, subprocess, sys, zipfile, zlib

LIST = pathlib.Path(os.environ.get("ULTRA_SCRAPER_PRIVATE_WORDS") or pathlib.Path.home() / ".ultra-scraper/private-words.txt")
KEYS = re.compile(
    r"-----BEGIN [A-Z ]*PRIVATE KEY|\bAKIA[0-9A-Z]{16}\b|\bgh[pousr]_[A-Za-z0-9]{30,}|\bgithub_pat_\w{30,}|\bsk-[\w-]{20,}"
    r"|\bAIza[\w-]{35}\b|\bxox[abprs]-[\w-]{10,}|\bya29\.[\w-]{20,}|\bGOCSPX-[\w-]{20,}"
    r"|(?:password|passwd|secret|api_?key|token)[\"']?\s*[:=]\s*[\"'][^\"'\s]{12,}[\"']", re.I)
EMAIL = re.compile(r"[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}", re.I)
OK_EMAIL = re.compile(r"@(?:[\w-]+\.)*example(?:\.\w+)?$|@users\.noreply\.github\.com$|^noreply@anthropic\.com$|@2x\.\w+$", re.I)
# Made by other people's tools, so the addresses in them are those of the tools' authors.
BUILT = re.compile(r"(?:^|/)(?:package-lock\.json|assets/[^/]+)$")
PICTURE_NOTES = (b"tEXt", b"zTXt", b"iTXt", b"eXIf")


def squash(s): return re.sub(r"[\W_]+", "", s).casefold()


def private_words():
    if not LIST.is_file():
        sys.exit(f"Leak check: the list of private words is missing ({LIST}). Nothing may leave this computer without it.")
    lines = [l.strip() for l in LIST.read_text("utf-8").splitlines()]
    lines = [l for l in lines if l and not l.startswith("#")]
    whole = [l[5:].strip() for l in lines if l.startswith("word:")]
    anywhere = [squash(l) for l in lines if not l.startswith("word:")]
    if not any(anywhere): sys.exit(f"Leak check: the list of private words is empty ({LIST}).")
    return [a for a in anywhere if a], re.compile(r"(?<![^\W_])(?:" + "|".join(map(re.escape, whole)) + r")(?![^\W_])", re.I) if whole else None


class Check:
    def __init__(self):
        self.anywhere, self.whole = private_words()
        self.found = []

    def text(self, where, s, emails=True):
        flat = squash(s)
        # The word itself is not repeated, so that a saved log can't leak it either.
        if any(w in flat for w in self.anywhere) or (self.whole and self.whole.search(s)): self.found.append(f"{where}: a private name")
        if KEYS.search(s): self.found.append(f"{where}: something that looks like a key or password")
        if emails and any(not OK_EMAIL.search(e) for e in EMAIL.findall(s)): self.found.append(f"{where}: an email address that is not a made-up one")

    def data(self, where, b):
        self.text(where + " (name)", where, emails=False)
        if b[:4] == b"PK\x03\x04":
            with zipfile.ZipFile(io.BytesIO(b)) as z:
                self.text(where + " (note in the zip)", z.comment.decode("utf-8", "replace"))
                for i in z.infolist():
                    if i.comment: self.text(f"{where}/{i.filename} (note)", i.comment.decode("utf-8", "replace"))
                    self.data(f"{where}/{i.filename}", b"" if i.is_dir() else z.read(i))
            return
        if b[:2] == b"\x1f\x8b":
            try: return self.data(where + "/unpacked", gzip.decompress(b))
            except (OSError, EOFError, zlib.error): self.found.append(f"{where}: a packed file that can't be opened")
        if b[:8] == b"\x89PNG\r\n\x1a\n":
            if any(n in b for n in PICTURE_NOTES): self.found.append(f"{where}: a picture with notes stored inside it")
            print(f"Leak check: look at this picture yourself, its words can't be read here: {where}")
            return
        if b"\0" in b[:4096]:
            for part in re.findall(rb"stream\r?\n(.*?)endstream", b, re.S):
                try: self.text(where, zlib.decompress(part).decode("latin-1"), emails=False)
                except zlib.error: pass
            return self.text(where, b.replace(b"\0", b"").decode("latin-1"), emails=False)
        self.text(where, b.decode("utf-8", "replace"), emails=not BUILT.search(where))

    def refs(self):
        """Branch and tag names, and the messages of tags."""
        self.text("a branch or tag, its name or message", git("for-each-ref", "--format=%(refname) %(taggername) %(taggeremail)%0a%(if:equals=tag)%(objecttype)%(then)%(contents)%(end)").decode("utf-8", "replace"))

    def commits(self, ids):
        seen = set()
        for c in ids:
            self.text(f"commit {c[:8]}, author and message", git("log", "-1", "--format=%an <%ae>%n%cn <%ce>%n%B", c).decode("utf-8", "replace"))
            for line in git("ls-tree", "-rz", c).split(b"\0"):
                if not line: continue
                info, name = line.split(b"\t", 1)
                blob = info.split()[2].decode()
                if (blob, name) in seen: continue
                seen.add((blob, name))
                self.data(name.decode("utf-8", "replace"), git("cat-file", "blob", blob))


def git(*a): return subprocess.run(["git", *a], check=True, capture_output=True).stdout


def main(kind, *rest):
    c = Check()
    if kind == "staged":
        for who in ("GIT_AUTHOR_IDENT", "GIT_COMMITTER_IDENT"): c.text("the author of this commit", git("var", who).decode())
        for n in git("diff", "--cached", "--name-only", "--diff-filter=d", "-z").decode().split("\0"):
            if n: c.data(n, git("show", ":" + n))
    elif kind == "message":
        c.text("the commit message", pathlib.Path(rest[0]).read_text("utf-8"))
    elif kind == "push":
        for line in sys.stdin:
            name, local, remote_name, remote = line.split()
            c.text("the branch or tag name", name + " " + remote_name, emails=False)
            if set(local) != {"0"}:
                if git("cat-file", "-t", local).strip() == b"tag": c.text("the message of the tag", git("cat-file", "tag", local).decode("utf-8", "replace"))
                c.commits(git("rev-list", local, *([] if set(remote) == {"0"} else ["^" + remote])).decode().split())
    elif kind == "history":
        c.refs()
        c.commits(git("rev-list", "--all").decode().split())
    elif kind == "files":
        for p in map(pathlib.Path, rest):
            for f in [p] if p.is_file() else sorted(x for x in p.rglob("*") if x.is_file()): c.data(str(f), f.read_bytes())
    else: sys.exit(__doc__)
    if c.found:
        print("Leak check: stopped.\n  " + "\n  ".join(dict.fromkeys(c.found)), file=sys.stderr)
        return 1
    print("Leak check: clean.")
    return 0


if __name__ == "__main__":
    sys.exit(main(*(sys.argv[1:] or ["help"])))
