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
    """Per-frame puppet motion from the voice track.

    Returns (env, jaw, n). A puppeteer doesn't follow loudness sample by sample; they open the mouth once
    per syllable and close it again. So we find syllable peaks in the loudness and give each one a single
    smooth open-and-close, sized by how loud it is. That avoids the twitchy flutter of a raw envelope.
    """
    from scipy.signal import find_peaks
    from scipy.ndimage import uniform_filter1d
    sr, hop = 16000, 160                      # 100 analysis steps per second
    pcm = subprocess.run(["ffmpeg", "-loglevel", "error", "-i", audio, "-ac", "1", "-ar", str(sr), "-f", "s16le", "-"],
                         check=True, capture_output=True).stdout
    x = np.frombuffer(pcm, np.int16).astype(np.float32) / 32768.0
    m = len(x) // hop
    rms = np.sqrt((x[: m * hop].reshape(m, hop) ** 2).mean(1) + 1e-12)
    db = 20 * np.log10(rms)
    lo, hi = np.percentile(db, 25), np.percentile(db, 99)
    loud = np.clip((db - lo) / max(1e-3, hi - lo), 0, 1)
    loud = uniform_filter1d(loud, 4)          # 40 ms smoothing

    # syllables: peaks at least 120 ms apart that stand out from their surroundings
    peaks, _ = find_peaks(loud, height=0.25, distance=12, prominence=0.1)
    t_an = np.arange(m) / 100.0
    jaw_an = np.zeros(m)
    lead = 0.04                                # puppeteers open a hair before the sound
    for pk in peaks:
        tp, h = t_an[pk] - lead, loud[pk]
        amp = 0.4 + 0.6 * h                    # 0..1 talking range; the page maps it onto the puppet's usable jaw range
        a, r = 0.10, 0.15                      # open over 100 ms, close over 150 ms
        sel = (t_an > tp - a) & (t_an < tp + r)
        tt = t_an[sel]
        shape = np.where(tt < tp, 0.5 - 0.5 * np.cos(np.pi * (tt - (tp - a)) / a),
                         0.5 + 0.5 * np.cos(np.pi * (tt - tp) / r))
        jaw_an[sel] = np.maximum(jaw_an[sel], amp * shape)
    # a held vowel keeps the mouth a little open instead of snapping shut
    jaw_an = np.maximum(jaw_an, 0.3 * uniform_filter1d((loud > 0.45).astype(float), 15))

    dur = m / 100.0 + 2 * pad_s
    n = int(dur * fps)
    tf = np.arange(n) / fps - pad_s
    jaw = np.interp(tf, t_an, jaw_an, left=0, right=0)
    for i in range(1, n):                      # slew limit: no single-frame pops
        jaw[i] = jaw[i - 1] + np.clip(jaw[i] - jaw[i - 1], -0.3, 0.38)
    env = np.interp(tf, t_an, uniform_filter1d(loud, 50), left=0, right=0)   # 0.5 s energy for body motion
    return env.round(3).tolist(), jaw.round(3).tolist(), n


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
    env, jaw, n = envelope(a.audio, a.fps, a.pad)
    if a.frames: n = min(n, a.frames)
    with open(os.path.join(ROOT, "studio", "_env.json"), "w") as f:
        json.dump({"fps": a.fps, "frames": n, "env": env, "jaw": jaw}, f)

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
