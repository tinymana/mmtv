# AIM TV — AI Music Television

**ALL MUSIC. ALL PUPPETS. ALL DAY.**

A Tiny Mana Studios production: a 24/7 music television network run by felt-puppet VJs, fictional AI artists and an automated producer.

![AIM TV](brand/aimtv-logo-600.png)

The plan, costs and research live in the feasibility doc: *AIM TV technical feasibility and cost analysis* (Claude Doc).

## Status: Phase 1 (proof of concept)

| Part | Folder | State |
| --- | --- | --- |
| Playout page: schedule, overlays, failover, stand-by slate | `playout/` | Working with test clips |
| Database schema and show list | `db/` | Live in Supabase project `aim-tv` (tiny-mana-studios, US West) |
| Website at watchaim.live | `index.html` (repo root, GitHub Pages) | Landing page; show list read from Supabase |
| Studio (VJ sets, puppet performances) | `studio/` | Unmodified fork of yourweather.live, to adapt |
| Voice server (Chatterbox) | `workers/voice/` | Unmodified fork of yourweather.live, to adapt |
| Music and video workers | `workers/music/`, `workers/video/` | Planned |
| Executive producer | `producer/` | Planned |
| Master Control | `control/` | Planned |

## Try the playout page

On any computer with Python and ffmpeg:

```
python tools/make_test_media.py      # makes stand-in clips in playout/media/
python playout/serve.py              # serves the repo on http://127.0.0.1:8090
```

Then open **http://127.0.0.1:8090/playout/** in Chrome and click **Go live**. Add `#autostart` to the address to skip the click (Chrome may still ask once before it plays sound), or `#autostart&muted` for a silent test.

On Windows, `playout\start.bat` does the serving and opens Chrome.

### How it stays on air

1. It plays `playout/schedule.json` top to bottom, loops, and re-reads the file at the end of each loop, so the producer can rewrite it at any time.
2. A file that won't load, or a video stuck for 8 seconds, is skipped.
3. Three failures in a row switch to `playout/emergency.json` (local files only). It checks for the main schedule again at the end of each emergency loop.
4. If the emergency list also fails, a "Please stand by" slate with background music plays until a list works again. The screen is never black and silent.

### Going live on YouTube

Same as yourweather.live: in OBS, add a **Browser** source (or a Window Capture of Chrome) at 1920×1080 pointed at `http://127.0.0.1:8090/playout/#autostart`, include its audio, paste the stream key and start streaming. Tick YouTube's "altered or synthetic content" disclosure.

### Schedule format

```json
{ "items": [
  { "type": "bumper",  "file": "id.mp4", "show": "AIM TV" },
  { "type": "segment", "file": "vj-intro.mp4", "show": "AIM TV Morning Mix", "host": "VJ name", "title": "Good morning" },
  { "type": "video",   "file": "song.mp4", "show": "Country Fried", "artist": "Dusty Buttons",
    "title": "Two-Step in Felt Boots", "album": "Barnyard Fuzz", "label": "Hayloft Sound", "year": 2026,
    "premiere": false }
] }
```

`file` is relative to `playout/media/` unless it is a full URL or starts with `/`. Videos should be pre-encoded H.264/AAC MP4 at 1920×1080 with loudness already normalized. Settings can be changed per machine in `playout/config.js` (see `config.example.js`).

## Repository layout

```
index.html       public website at watchaim.live (GitHub Pages from the repo root; CNAME file)
studio/          VJ sets and puppet performance renderer (fork of yourweather.live/studio)
playout/         24/7 playout page, local server, schedule and emergency lists
producer/        executive producer: schedule builder, rotation, job queue, budgets (planned)
workers/
  music/         music providers: ACE-Step 1.5 (default), Eleven Music (premieres) (planned)
  video/         storyboard, ComfyUI (Wan 2.2 / LTX-2), capture, assembly, QC (planned)
  voice/         Chatterbox voice server (fork of yourweather.live/voice)
control/         Master Control dashboard (planned)
db/              Supabase migrations and seed data
brand/           logo and key art
tools/           test media maker, Blender-to-GLB converters
docs/            runbooks and model licenses
```

Large media (songs, videos, puppet GLBs) stays out of git: on the generation PC's 8 TB drive and in cloud backup.

## Content rules

- Every song and video records its provider, model version, seed, prompt, cost and license terms.
- On-air graphics label music as AI-generated and artists as fictional.
- Keep "Muppet" out of names, titles and copy; the puppets are original felt characters.
