"""Packs app/ into a program that needs no Python, for the system it runs on. The files land in build/release/.

  pip install pyinstaller pillow certifi && python tools/build_app.py      after sh tools/package.sh
"""
import pathlib, platform, plistlib, shutil, subprocess, sys, tarfile

ROOT = pathlib.Path(__file__).resolve().parent.parent
WORK, OUT = ROOT / "build" / "work", ROOT / "build" / "release"
VERSION = (ROOT / "VERSION").read_text().strip()
SYSTEM = {"win32": "windows", "darwin": "mac"}.get(sys.platform, "linux")


def run(*command):
    print("+", *command, flush=True)
    subprocess.run([str(c) for c in command], check=True, cwd=ROOT)


OUT.mkdir(parents=True, exist_ok=True)
name = "ultra-scraper" if SYSTEM == "linux" else "Ultra Scraper"
run(sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--name", name, "--icon", ROOT / "tools/icon.png",
    "--onefile" if SYSTEM == "linux" else "--onedir", *([] if SYSTEM == "linux" else ["--windowed"]),
    *(["--osx-bundle-identifier", "io.github.shishirshastry.ultrascraper"] if SYSTEM == "mac" else []),
    "--add-data", f"{ROOT / 'app/page'}:page", "--paths", ROOT / "app", "--hidden-import", "certifi",
    "--distpath", WORK / "dist", "--workpath", WORK / "tmp", "--specpath", WORK, ROOT / "app/ultra_scraper.py")
dist = WORK / "dist"
if SYSTEM == "windows":
    from PIL import Image
    Image.open(ROOT / "tools/icon.png").save(WORK / "icon.ico", sizes=[(s, s) for s in (16, 24, 32, 48, 64, 128, 256)])
    shutil.make_archive(str(OUT / "Ultra-Scraper-Windows-portable"), "zip", dist, name)
    iscc = shutil.which("iscc") or r"C:\Program Files (x86)\Inno Setup 6\ISCC.exe"
    run(iscc, f"/DVersion={VERSION}", f"/DSource={dist / name}", f"/DIcon={WORK / 'icon.ico'}", f"/O{OUT}", ROOT / "tools/windows.iss")
elif SYSTEM == "mac":
    app = dist / f"{name}.app"
    info = app / "Contents/Info.plist"
    info.write_bytes(plistlib.dumps({**plistlib.loads(info.read_bytes()), "CFBundleShortVersionString": VERSION, "CFBundleVersion": VERSION}))
    run("codesign", "--force", "--deep", "--sign", "-", app)  # changing a file undoes PyInstaller's own signature; Apple silicon needs one
    folder = WORK / "dmg"
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir()
    run("cp", "-R", app, folder)
    run("ln", "-s", "/Applications", folder / "Applications")
    chip = "Apple-silicon" if platform.machine() == "arm64" else "Intel"
    run("hdiutil", "create", "-volname", name, "-srcfolder", folder, "-ov", "-format", "UDZO", OUT / f"Ultra-Scraper-Mac-{chip}.dmg")
else:
    with tarfile.open(OUT / "Ultra-Scraper-Linux-x64.tar.gz", "w:gz") as tar:
        tar.add(dist / name, f"Ultra Scraper/{name}")
        tar.add(ROOT / "tools/icon.png", "Ultra Scraper/icon.png")
        tar.add(ROOT / "NOTICES.md", "Ultra Scraper/NOTICES.md")
for f in sorted(OUT.iterdir()):
    print(f.name, round(f.stat().st_size / 1e6, 1), "MB")
