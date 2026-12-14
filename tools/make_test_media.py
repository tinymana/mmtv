"""Make placeholder clips so the playout page can be tested before real videos exist.

Needs ffmpeg on the PATH. Writes into playout/media/ (git ignores that folder):
  test-video-1.mp4 ... test-video-5.mp4   stand-ins for music videos
  test-vj-1.mp4                           stand-in for a VJ segment
  test-id.mp4                             stand-in for a station ID
  emergency-loop.mp4                      what the emergency playlist plays

    python tools/make_test_media.py              # 45-second "songs"
    python tools/make_test_media.py --seconds 15 # quicker to make and to watch
"""
import argparse
import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "playout", "media")


def clip(name, seconds, hue, freq, size="1920x1080"):
    path = os.path.join(OUT, name)
    video = f"testsrc2=s={size}:r=30:d={seconds},hue=h={hue}+t*25:s=1.4"
    audio = f"sine=f={freq}:beep_factor=4:d={seconds},volume=0.35"
    cmd = [
        "ffmpeg", "-y", "-loglevel", "error",
        "-f", "lavfi", "-i", video,
        "-f", "lavfi", "-i", audio,
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-pix_fmt", "yuv420p",
        "-c:a", "aac", "-b:a", "128k", "-ar", "48000",
        "-movflags", "+faststart", "-shortest", path,
    ]
    print("making", name)
    subprocess.run(cmd, check=True)


if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--seconds", type=int, default=45, help="length of each stand-in song")
    p.add_argument("--size", default="1920x1080")
    a = p.parse_args()
    os.makedirs(OUT, exist_ok=True)
    for i, (hue, freq) in enumerate([(0, 220), (70, 262), (140, 294), (210, 330), (280, 392)], 1):
        clip(f"test-video-{i}.mp4", a.seconds, hue, freq, a.size)
    clip("test-vj-1.mp4", 10, 300, 440, a.size)
    clip("test-id.mp4", 5, 180, 523, a.size)
    clip("emergency-loop.mp4", 30, 90, 196, a.size)
    print("done:", OUT)
