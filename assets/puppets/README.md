# Studio-ready puppets

Who they are: see [the cast](../../cast/README.md).

![The four puppets, mouth closed and open](preview.png)

| File | Character | From Meshy export | Size |
| --- | --- | --- | --- |
| `dee-dee-decibel.glb` | Dee Dee Decibel (lead VJ) | Meshy_3_Smooth (40k triangles), 2026-12-15 | 6.1 MB |
| `skip-static.glb` | Skip Static (late-night VJ) | Meshy_182805_Smooth (40k triangles), 2026-12-15 | 6.8 MB |
| `dj-lint.glb` | DJ Lint (host of The Boom Box) | Meshy_182804_Smooth (40k triangles), 2026-12-15 | 4.9 MB |
| `roxie-riot.glb` | Roxie Riot (artist, The Seam Rippers) | Meshy_4_Smooth (40k triangles), 2026-12-15 | 5.5 MB |

Each one has:

- **A `jawOpen` mouth shape.** The rest pose has the mouth closed; `jawOpen = 1` opens it to the original sculpt. The studio already drives a shape key by this name from speech or a sung vocal track.
- **Arms down** instead of Meshy's arms-out pose (the arm bones' rest rotation was changed; the skeleton is untouched).
- **No Walking/Running clips**, so nothing plays by accident in the studio.
- **2K JPEG textures** (base color, normal, metallic/roughness) instead of 4K PNG: about a tenth of the original size.
- The same 24-bone Meshy skeleton (Hips … Head, head_end, headfront, arms, legs), so head turns and nods work like Gus and June.

## Remaking one, or adding a new puppet

```
python tools/puppets/puppetize.py meshy.glb tmp.glb --hinge Y,Z --upper Y,Z --lower Y,Z [--close 0.85] --report
npx @gltf-transform/cli@4 resize tmp.glb tmp2.glb --width 2048 --height 2048
npx @gltf-transform/cli@4 prune tmp2.glb tmp2.glb
python tools/puppets/jpegify.py tmp2.glb assets/puppets/NAME.glb
```

`--hinge` is the back corner of the mouth; `--upper` and `--lower` are the front edges of the upper and lower lip, all as height,depth in metres on the face's center line. The settings used:

| Puppet | hinge | upper lip | lower lip | close |
| --- | --- | --- | --- | --- |
| dee-dee-decibel | 1.31,0.10 | 1.36,0.259 | 1.205,0.257 | 0.85 |
| skip-static | 1.31,0.04 | 1.325,0.23 | 1.20,0.175 | 0.85 |
| dj-lint | 1.38,0.06 | 1.405,0.212 | 1.255,0.193 | 0.80 |
| roxie-riot | 1.31,0.09 | 1.335,0.238 | 1.23,0.241 | 0.85 |
