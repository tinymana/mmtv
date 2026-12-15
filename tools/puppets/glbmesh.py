import numpy as np, pygltflib
def acc(g, blob, i):
    a = g.accessors[i]; bv = g.bufferViews[a.bufferView]
    comp = {5126: np.float32, 5123: np.uint16, 5125: np.uint32, 5121: np.uint8}[a.componentType]
    n = {"SCALAR":1,"VEC2":2,"VEC3":3,"VEC4":4,"MAT4":16}[a.type]
    off = (bv.byteOffset or 0) + (a.byteOffset or 0)
    stride = bv.byteStride or n*np.dtype(comp).itemsize
    if stride == n*np.dtype(comp).itemsize:
        arr = np.frombuffer(blob, comp, a.count*n, off).reshape(a.count, n)
    else:
        raw = np.frombuffer(blob, np.uint8, stride*a.count, off).reshape(a.count, stride)
        arr = raw[:, :n*np.dtype(comp).itemsize].copy().view(comp).reshape(a.count, n)
    if a.normalized and comp != np.float32: arr = arr.astype(np.float32)/np.iinfo(comp).max
    return arr
def load(p):
    g = pygltflib.GLTF2().load(p); blob = g.binary_blob()
    pr = g.meshes[0].primitives
    return g, blob, pr
