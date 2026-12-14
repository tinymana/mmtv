# Workers

Jobs that run on the generation PC (RTX 4070 Super) or a rented GPU. They never run on the broadcast PC.

## music/ (planned)

Every provider implements one contract:

```
generate(SongRequest) -> SongResult
SongRequest: artist_id, lora_id?, genre, subgenre, bpm?, duration_s, lyrics, style_prompt, seed
SongResult:  audio_path, stems{vocals, instrumental}, bpm, key, lyric_timings,
             provider, model_version, seed, cost_usd, license_terms_url
```

- `acestep.py` — ACE-Step 1.5, local, default for rotation songs (MIT license).
- `elevenlabs.py` — Eleven Music API for premieres (about $0.15 per minute). Confirm in writing that a 24/7 stream is covered before using it on air.
- `suno_manual.py` — imports songs you made and downloaded by hand in Suno. No automation: Suno has no public API.

## video/ (planned)

Storyboard → puppet performance capture (studio) → 6–12 AI inserts per song (ComfyUI with Wan 2.2 or LTX-2) → FFmpeg beat-cut assembly, grade, loudness, NVENC encode → automated QC.

## voice/

`server.py` and the installers are an **unmodified copy** of the yourweather.live Chatterbox Turbo server (FastAPI: `/tts`, `/warm`, `/stats`, with caching and background pre-recording). They still say yourweather.live and use the Gus and June voice references; adapt them to AIM TV's VJs.
