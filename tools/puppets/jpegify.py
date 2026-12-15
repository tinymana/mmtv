"""Re-encode a GLB's PNG textures as JPEG (opaque materials only) and repack the binary buffer."""
import io, sys
import pygltflib
from PIL import Image

src, dst = sys.argv[1], sys.argv[2]
g = pygltflib.GLTF2().load(src)
old = g.binary_blob()
quality = {}
for m in g.materials:
    if m.alphaMode not in (None, 'OPAQUE'):
        sys.exit('material uses transparency; leave PNG')
    pbr = m.pbrMetallicRoughness
    for tex, q in ((m.normalTexture, 92), (pbr.baseColorTexture, 88), (pbr.metallicRoughnessTexture, 88)):
        if tex is not None: quality[g.textures[tex.index].source] = q

replaced = {}
for i, im in enumerate(g.images):
    if im.mimeType != 'image/png' or i not in quality: continue
    bv = g.bufferViews[im.bufferView]
    data = old[(bv.byteOffset or 0):(bv.byteOffset or 0) + bv.byteLength]
    out = io.BytesIO()
    Image.open(io.BytesIO(data)).convert('RGB').save(out, 'JPEG', quality=quality[i], optimize=True)
    replaced[im.bufferView] = out.getvalue(); im.mimeType = 'image/jpeg'

blob = bytearray()
for k, bv in enumerate(g.bufferViews):
    data = replaced.get(k) or old[(bv.byteOffset or 0):(bv.byteOffset or 0) + bv.byteLength]
    while len(blob) % 4: blob.append(0)
    bv.byteOffset = len(blob); bv.byteLength = len(data); blob.extend(data)
g.buffers[0].byteLength = len(blob)
g.set_binary_blob(bytes(blob))
g.save(dst)
print(f"{src} -> {dst}: {len(old)/1e6:.1f} MB -> {len(blob)/1e6:.1f} MB")
