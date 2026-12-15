"""Make a Meshy rigged puppet studio-ready (pass 1, before texture shrinking).

- Closes the modeled-open mouth in the base pose and adds a `jawOpen` morph target
  that opens it back to the original sculpt (hinge rotation of the lower jaw).
- Lowers the arms from the A-pose by changing the arm bones' rest rotation.
- Drops the Walking/Running clips.

    python puppetize.py in.glb out.glb --hinge 1.31,0.10 --upper 1.355,0.264 --lower 1.205,0.265
"""
import argparse, sys
import numpy as np
import pygltflib
sys.path.insert(0, '.')
from glbmesh import acc


def quat_mul(a, b):
    x1, y1, z1, w1 = a; x2, y2, z2, w2 = b
    return np.array([w1*x2 + x1*w2 + y1*z2 - z1*y2, w1*y2 - x1*z2 + y1*w2 + z1*x2,
                     w1*z2 + x1*y2 - y1*x2 + z1*w2, w1*w2 - x1*x2 - y1*y2 - z1*z2])

def quat_inv(q): return np.array([-q[0], -q[1], -q[2], q[3]]) / np.dot(q, q)

def quat_from_to(u, v):
    u = u / np.linalg.norm(u); v = v / np.linalg.norm(v)
    c = np.cross(u, v); d = np.dot(u, v)
    q = np.array([c[0], c[1], c[2], 1.0 + d]); return q / np.linalg.norm(q)

def quat_rotate(q, v):
    qv = np.array([v[0], v[1], v[2], 0.0])
    return quat_mul(quat_mul(q, qv), quat_inv(q))[:3]

def trs(n):
    t = np.array(n.translation or [0, 0, 0], float)
    r = np.array(n.rotation or [0, 0, 0, 1], float)
    s = np.array(n.scale or [1, 1, 1], float)
    return t, r, s


def world_transforms(g):
    parent = {}
    for i, n in enumerate(g.nodes):
        for c in (n.children or []): parent[c] = i
    cache = {}
    def wt(i):  # returns (pos, rot) ignoring non-uniform scale
        if i in cache: return cache[i]
        t, r, s = trs(g.nodes[i])
        if i in parent:
            pp, pr, ps = wt(parent[i])
            p = pp + quat_rotate(pr, t * ps); q = quat_mul(pr, r); sc = ps * s
        else:
            p, q, sc = t, r, s
        cache[i] = (p, q, sc); return cache[i]
    return wt, parent


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1); return t * t * (3 - 2 * t)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src'); ap.add_argument('dst')
    ap.add_argument('--hinge', required=True); ap.add_argument('--upper', required=True); ap.add_argument('--lower', required=True)
    ap.add_argument('--close', type=float, default=0.85, help='fraction of the opening to close in the base pose')
    ap.add_argument('--band', type=float, default=6.0, help='degrees of soft blend at the mouth line')
    ap.add_argument('--arm-angle', type=float, default=14.0, help='degrees out from straight down for the upper arms')
    ap.add_argument('--report', action='store_true')
    a = ap.parse_args()

    g = pygltflib.GLTF2().load(a.src)
    ro = g.binary_blob(); blob = bytearray(ro)
    prim = g.meshes[0].primitives[0]
    P = acc(g, ro, prim.attributes.POSITION).astype(np.float64)
    N = acc(g, ro, prim.attributes.NORMAL).astype(np.float64)
    J = acc(g, ro, prim.attributes.JOINTS_0).copy(); Wt = acc(g, ro, prim.attributes.WEIGHTS_0).copy()
    joints = [g.nodes[j].name for j in g.skins[0].joints]

    # ---------- jaw ----------
    hy, hz = map(float, a.hinge.split(',')); uy, uz = map(float, a.upper.split(',')); ly, lz = map(float, a.lower.split(','))
    ang = lambda y, z: np.degrees(np.arctan2(y - hy, z - hz))  # angle in the y/z plane, 0 = straight forward
    au, al = ang(uy, uz), ang(ly, lz)
    bis = (au + al) / 2.0
    theta = (au - al) * a.close                                  # how far to close (degrees, upward)
    head_ids = [joints.index(x) for x in ('Head', 'head_end', 'headfront', 'neck')]
    headw = sum(np.where(J == k, Wt, 0).sum(1) for k in head_ids)
    va = ang(P[:, 1], P[:, 2])
    below = smoothstep(bis + a.band / 2, bis - a.band / 2, va)    # 1 under the mouth line
    front = smoothstep(hz - 0.01, hz + 0.035, P[:, 2])            # fade out at the hinge
    floor = smoothstep(-115, -95, va)                              # stop before the neck/throat
    w = below * front * floor * np.clip(headw * 1.5, 0, 1)
    # rotation about the x axis through the hinge, in the y/z plane: positive theta moves forward points up
    c, s = np.cos(np.radians(theta) * w), np.sin(np.radians(theta) * w)
    dy, dz = P[:, 1] - hy, P[:, 2] - hz
    closed = P.copy()
    closed[:, 1] = hy + dy * c + dz * s
    closed[:, 2] = hz - dy * s + dz * c
    ny, nz = N[:, 1].copy(), N[:, 2].copy()
    Nc = N.copy(); Nc[:, 1] = ny * c + nz * s; Nc[:, 2] = -ny * s + nz * c
    if a.report:
        print(f"upper {au:.1f} deg, lower {al:.1f} deg, opening {au-al:.1f}, closing by {theta:.1f}; jaw verts (w>0.5) {(w>0.5).sum()}, blended {((w>0.02)&(w<0.98)).sum()}")

    # write closed base positions/normals in place
    def write_acc(i, arr):
        acc_ = g.accessors[i]; bv = g.bufferViews[acc_.bufferView]
        off = (bv.byteOffset or 0) + (acc_.byteOffset or 0)
        stride = bv.byteStride or 12
        raw = np.frombuffer(ro, np.uint8, stride * acc_.count, off).reshape(acc_.count, stride).copy()
        raw[:, :12] = arr.astype(np.float32).view(np.uint8).reshape(acc_.count, 12)
        blob[off:off + stride * acc_.count] = raw.tobytes()
    write_acc(prim.attributes.POSITION, closed)
    write_acc(prim.attributes.NORMAL, Nc)
    pa = g.accessors[prim.attributes.POSITION]
    pa.min = closed.min(0).astype(float).tolist(); pa.max = closed.max(0).astype(float).tolist()

    # morph target: delta back to the sculpted open mouth
    def add_vec3(arr, with_minmax):
        data = arr.astype(np.float32).tobytes()
        while len(blob) % 4: blob.append(0)
        off = len(blob); blob.extend(data)
        g.bufferViews.append(pygltflib.BufferView(buffer=0, byteOffset=off, byteLength=len(data)))
        acc_ = pygltflib.Accessor(bufferView=len(g.bufferViews) - 1, componentType=5126, count=len(arr), type='VEC3')
        if with_minmax: acc_.min = arr.min(0).astype(float).tolist(); acc_.max = arr.max(0).astype(float).tolist()
        g.accessors.append(acc_); return len(g.accessors) - 1
    dpos = add_vec3(P - closed, True)
    dnor = add_vec3(N - Nc, False)
    prim.targets = [{'POSITION': dpos, 'NORMAL': dnor}]
    g.meshes[0].weights = [0.0]
    g.meshes[0].extras = {'targetNames': ['jawOpen']}

    # ---------- arms down ----------
    wt, parent = world_transforms(g)
    idx = {n.name: i for i, n in enumerate(g.nodes)}
    for side in ('Left', 'Right'):
        arm, fore = idx[f'{side}Arm'], idx[f'{side}ForeArm']
        pa_, qa, _ = wt(arm); pf, _, _ = wt(fore)
        d = pf - pa_; d /= np.linalg.norm(d)
        outward = np.array([np.sign(d[0]) or 1.0, 0, 0])
        k = np.radians(a.arm_angle)   # hang the arm this far out from straight down, a little forward
        target = np.array([outward[0] * np.sin(k), -np.cos(k), 0.08])
        target /= np.linalg.norm(target)
        qd = quat_from_to(d, target)                      # world-space delta
        par = parent[arm]; _, qp, _ = wt(par)
        t, r, s = trs(g.nodes[arm])
        r_new = quat_mul(quat_mul(quat_inv(qp), quat_mul(qd, qp)), r)
        g.nodes[arm].rotation = (r_new / np.linalg.norm(r_new)).tolist()
        if a.report: print(f"{side}Arm dir {d.round(2)} -> {target.round(2)}")

    # ---------- drop the walk/run clips ----------
    g.animations = []

    g.buffers[0].byteLength = len(blob)
    g.set_binary_blob(bytes(blob))
    g.save(a.dst)


if __name__ == '__main__':
    main()
