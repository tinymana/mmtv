"""Render an AIM TV VJ segment: puppet lip-synced to a voice track, 1080p MP4.

    python tools/render_segment.py --audio line.mp3 --puppet dee-dee-decibel --out dee-dee-intro.mp4

Needs ffmpeg and Playwright with Chrome (pip install playwright; it uses /usr/bin/google-chrome
or whatever --chrome points at). Serves the repo locally, loads studio/segment.html, steps it
frame by frame, then muxes the frames with the loudness-normalized audio.
"""
import argparse, base64, functools, http.server, json, os, shutil, subprocess, sys, tempfile, threading
import numpy as np

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def envelope(audio, fps, pad_s):
    """Per-frame loudness 0..1 from the voice track, with pad_s of silence on both ends."""
    sr = 16000
    pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", audio, "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"],
                         check=True, capture_output=True).stdout
    x = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    x = np.concatenate([np.zeros(int(pad_s * sr), np.float32), x, np.zeros(int(pad_s * sr), np.float32)])
    hop = sr // fps
    n = len(x) // hop
    frames = x[: n * hop].reshape(n, hop)
    # band-limit to speech so breaths and room noise don't flap the mouth
    rms = np.sqrt((frames ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(rms)
    lo, hi = np.percentile(db, 30), np.percentile(db, 98)
    env = np.clip((db - lo) / max(1e-3, hi - lo), 0, 1)
    env[db < lo + 3] = 0
    return env.round(3).tolist(), n


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--audio", required=True)
    ap.add_argument("--puppet", default="dee-dee-decibel")
    ap.add_argument("--out", required=True)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--size", default="1920x1080")
    ap.add_argument("--pad", type=float, default=0.6, help="seconds of room tone before and after the line")
    ap.add_argument("--chrome", default="/usr/bin/google-chrome")
    ap.add_argument("--port", type=int, default=8097)
    ap.add_argument("--frames", type=int, default=0, help="render only this many frames (testing)")
    a = ap.parse_args()
    w, h = map(int, a.size.split("x"))

    work = tempfile.mkdtemp(prefix="aimtv-seg-")
    env, n = envelope(a.audio, a.fps, a.pad)
    if a.frames: n = min(n, a.frames)
    with open(os.path.join(ROOT, "studio", "_env.json"), "w") as f:
        json.dump({"fps": a.fps, "frames": n, "env": env}, f)

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=ROOT)
    handler.log_message = lambda *x: None
    srv = http.server.ThreadingHTTPServer(("127.0.0.1", a.port), handler)
    threading.Thread(target=srv.serve_forever, daemon=True).start()

    from playwright.sync_api import sync_playwright
    url = (f"http://127.0.0.1:{a.port}/studio/segment.html?puppet=../assets/puppets/{a.puppet}.glb"
           f"&env=_env.json&w={w}&h={h}")
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path=a.chrome,
                              args=["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader"])
        pg = b.new_page(viewport={"width": w, "height": h})
        pg.goto(url)
        pg.wait_for_function("window.READY === true", timeout=180000)
        err = pg.evaluate("window.ERR || null")
        if err: sys.exit("segment page failed: " + err)
        info = pg.evaluate("window.SEGMENT")
        print("rendering", n, "frames;", info)
        for i in range(n):
            data = pg.evaluate(f"window.renderAt({i})")
            with open(os.path.join(work, f"{i:05d}.jpg"), "wb") as f:
                f.write(base64.b64decode(data.split(",", 1)[1]))
            if i % 30 == 0: print(f"  frame {i}/{n}", flush=True)
        b.close()
    srv.shutdown()
    os.remove(os.path.join(ROOT, "studio", "_env.json"))

    # pad and loudness-normalize the voice to the channel target, then mux
    subprocess.run(["ffmpeg", "-y", "-loglevel", "error",
                    "-framerate", str(a.fps), "-i", os.path.join(work, "%05d.jpg"),
                    "-i", a.audio,
                    "-filter_complex", f"[1:a]adelay={int(a.pad*1000)}:all=1,apad,loudnorm=I=-16:TP=-1.5:LRA=11,aresample=48000[a]",
                    "-map", "0:v", "-map", "[a]", "-shortest",
                    "-c:v", "libx264", "-preset", "veryfast", "-crf", "18", "-pix_fmt", "yuv420p",
                    "-c:a", "aac", "-b:a", "192k", "-movflags", "+faststart", a.out], check=True)
    shutil.rmtree(work)
    print("wrote", a.out)


if __name__ == "__main__":
    main()
