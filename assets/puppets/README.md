# Studio-ready puppets

![The four puppets, mouth closed and open](preview.png)

| File | Character (working name) | From Meshy export | Size |
| --- | --- | --- | --- |
| `female-host.glb` | Female Host | Rigged Female Host, 2026-12-15 | 5.3 MB |
| `male-vj.glb` | Male VJ | Rigged Male VJ, 2026-12-15 | 6.0 MB |
| `hip-hop-dj.glb` | Hip-Hop DJ | Rigged Hip Hop DJ, 2026-12-15 | 3.2 MB |
| `rockstar.glb` | Rockstar | Rigged Rockstar, 2026-12-15 | 3.8 MB |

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
python tools/puppets/jpegify.py tmp2.glb assets/puppets/NAME.glb
```

`--hinge` is the back corner of the mouth; `--upper` and `--lower` are the front edges of the upper and lower lip, all as height,depth in metres on the face's center line. The settings used:

| Puppet | hinge | upper lip | lower lip | close |
| --- | --- | --- | --- | --- |
| female-host | 1.31,0.10 | 1.355,0.264 | 1.205,0.265 | 0.85 |
| male-vj | 1.31,0.04 | 1.33,0.24 | 1.20,0.178 | 0.85 |
| hip-hop-dj | 1.38,0.06 | 1.405,0.214 | 1.255,0.194 | 0.80 |
| rockstar | 1.31,0.09 | 1.335,0.24 | 1.23,0.244 | 0.85 |
