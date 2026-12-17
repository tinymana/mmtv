"""Lists every file the show needs, with a fingerprint, so the streaming PC only downloads what changed.
Run this after changing anything:  python show/build.py"""
import glob, hashlib, json, os, subprocess
os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
want = ["show/index.html", "show/app.js", "show/sound.js", "show/vj.js", "show/worlds.js", "show/songs.json", "show/make_songs.py", "show/make_vj.py", "brand/aimtv-logo-600.png",
        "assets/puppets/skip-static.glb", "assets/puppets/dee-dee-decibel.glb", "assets/puppets/dj-lint.glb"]
want += sorted(glob.glob("show/fonts/*") + glob.glob("show/voices/*")) + sorted(p for p in glob.glob("studio/vendor/three/**", recursive=True) if os.path.isfile(p))
files = {p.replace(os.sep, "/"): hashlib.sha1(open(p, "rb").read()).hexdigest() for p in want}
skipped = subprocess.run(["git", "check-ignore", *files], capture_output=True, text=True).stdout.split()
if skipped: raise SystemExit("git would leave these out, so the PC could never get them: " + ", ".join(skipped))
json.dump(files, open("show/files.json", "w"), indent=1)
print(len(files), "files,", round(sum(os.path.getsize(p) for p in files) / 1e6, 1), "MB")
