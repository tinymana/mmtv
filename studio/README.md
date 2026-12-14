# Studio

`index.html` is an **unmodified copy** of the yourweather.live broadcast studio (tinymana/yourweatherlive @ 6089053): three.js GLB set, puppet head turns, blinks, brow raises, ten-shape lip-sync and Blender camera shots. It still loads the weather set from `../assets/set/`, which this repo does not have, so for now it falls back to the basic studio.

Phase 1 changes:

1. Replace the weather segments with AIM TV VJ segments (intros, back-announces, station IDs).
2. Lip-sync from a sung vocal stem, not only from TTS, for puppet music performances.
3. Frame-stepped 1920×1080 capture so segments and performances render to MP4 files for `playout/`.
4. Pin three.js locally instead of loading it from a CDN.

Convert sets and puppets from Blender with `tools/blender/convert_set*.py`.
