"""Records each song's VJ intro on this PC, in the VJ's own voice (Chatterbox Turbo, the same voice maker Weather uses).
The TPN Control Center runs it with Weather's Python:   python make_vj.py songs.json voices <where the intros go>
Lines that start with TPN: are read by the control center."""
import hashlib, json, os, re, sys, time


def tell(**k): print("TPN:" + json.dumps(k), flush=True)


def main():
    songs, voices, out = json.load(open(sys.argv[1], encoding="utf-8")), sys.argv[2], sys.argv[3]
    os.makedirs(out, exist_ok=True)
    mark = lambda s: hashlib.sha1(("1|" + s["vj"] + "|" + s["intro"]).encode()).hexdigest()

    def done(s):
        try:
            with open(os.path.join(out, s["id"] + ".txt")) as f:
                return f.read() == mark(s) and os.path.getsize(os.path.join(out, s["id"] + ".mp3")) > 5000
        except OSError:
            return False
    left = [s for s in songs if s.get("intro") and not done(s)]
    if not left:
        return tell(done=True)
    tell(step="Waking up the VJs")
    import numpy as np, perth, soundfile as sf, torch
    if getattr(perth, "PerthImplicitWatermarker", None) is None:      # its helper needs pkg_resources; fall back so this still runs
        perth.PerthImplicitWatermarker = perth.DummyWatermarker
    from chatterbox.tts_turbo import ChatterboxTurboTTS
    model = ChatterboxTurboTTS.from_pretrained(device="cuda" if torch.cuda.is_available() else "cpu")
    sr, who = model.sr, {}
    made = 0
    for n, s in enumerate(sorted(left, key=lambda s: s["vj"]), 1):
        tell(step=f"Recording the VJs ({n} of {len(left)})")
        try:
            if s["vj"] not in who:
                model.prepare_conditionals(os.path.join(voices, s["vj"] + "_ref.wav")); who[s["vj"]] = model.conds
            model.conds = who[s["vj"]]
            # short sentences are joined up, because one- and two-word lines come out odd on their own
            parts = []
            for x in re.split(r"(?<=[.!?])\s+", s["intro"].strip()):
                if parts and (len(parts[-1].split()) < 5 or len(x.split()) < 4): parts[-1] += " " + x
                else: parts.append(x)
            takes = []
            for x in parts:
                w = model.generate(x).squeeze(0).cpu().numpy().astype("float32")
                loud = np.flatnonzero(np.abs(w) > 0.012)
                if not len(loud): raise RuntimeError("a line came out silent")
                takes += [w[max(0, loud[0] - int(sr * .03)):loud[-1] + int(sr * .1)], np.zeros(int(sr * .28), "float32")]
            a = np.concatenate(takes[:-1]); rms = float(np.sqrt((a ** 2).mean()))
            a = np.clip(a * min(0.13 / max(rms, 1e-4), 0.95 / max(1e-4, float(np.abs(a).max()))), -1, 1)      # everyone at the same loudness
            p = os.path.join(out, s["id"] + ".mp3"); sf.write(p + ".part", a, sr, format="MP3"); os.replace(p + ".part", p)
            with open(os.path.join(out, s["id"] + ".txt"), "w") as f: f.write(mark(s))
            made += 1; print(s["vj"], s["title"], f"{len(a) / sr:.1f}s", flush=True)
        except Exception as e:
            print("intro failed:", s["title"], repr(e), flush=True); tell(skipped=s["title"] + " (VJ intro)", why=str(e)[:200])
    tell(done=True) if made else tell(failed="None of the VJ intros worked.")


if __name__ == "__main__":
    main()
