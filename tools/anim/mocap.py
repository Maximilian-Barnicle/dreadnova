"""Small maths and file helpers for retarget.py: quaternions (x, y, z, w), BVH recordings, glb skeletons."""
import json, os, struct
import numpy as np

# ---------------------------------------------------------------- quaternions, any shape (..., 4)
def mul(a, b):
    ax, ay, az, aw = np.moveaxis(a, -1, 0); bx, by, bz, bw = np.moveaxis(b, -1, 0)
    return np.stack([aw*bx + ax*bw + ay*bz - az*by, aw*by - ax*bz + ay*bw + az*bx, aw*bz + ax*by - ay*bx + az*bw, aw*bw - ax*bx - ay*by - az*bz], -1)

def inv(q): return q * np.array([-1., -1, -1, 1])
def norm(v): return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-12)
def rot(q, v): u = q[..., :3]; t = 2 * np.cross(u, v); return v + q[..., 3:] * t + np.cross(u, t)

def axis(ax, deg):
    """turn by deg degrees about ax (both may be arrays)"""
    ax = norm(np.asarray(ax, float)); h = np.radians(np.asarray(deg, float))[..., None] / 2
    return np.concatenate([np.broadcast_to(ax, h.shape[:-1] + (3,)) * np.sin(h), np.cos(h)], -1)

def between(a, b):
    """shortest turn that brings direction a to direction b"""
    a, b = norm(a), norm(b); a, b = np.broadcast_arrays(a, b); d = (a * b).sum(-1, keepdims=True)
    q = np.concatenate([np.cross(a, b), 1 + d], -1); bad = d[..., 0] < -.99999
    if np.any(bad): p = np.cross(a, [1., 0, 0]); p = np.where(np.linalg.norm(p, axis=-1, keepdims=True) < .1, np.cross(a, [0, 0, 1.]), p); q = np.where(bad[..., None], np.concatenate([norm(p), 0 * d], -1), q)
    return norm(q)

def continuous(q, ax=0):
    """flips signs so that neighbours along the time axis are close"""
    q = np.moveaxis(q.copy(), ax, 0); s = np.sign((q[1:] * q[:-1]).sum(-1)); s[s == 0] = 1; q[1:] *= np.cumprod(s, 0)[..., None]; return np.moveaxis(q, 0, ax)

def slerp(a, b, t):
    t = np.asarray(t, float); t = t[..., None] if t.ndim else t; d = (a * b).sum(-1, keepdims=True); b = np.where(d < 0, -b, b); d = np.clip(np.abs(d), 0, 1); w = np.arccos(d); s = np.sin(w); lin = s < 1e-5; s = np.where(lin, 1, s)
    return norm(np.where(lin, a + (b - a) * t, (np.sin((1 - t) * w) * a + np.sin(t * w) * b) / s))

def log(q): q = np.where(q[..., 3:] < 0, -q, q); s = np.linalg.norm(q[..., :3], axis=-1, keepdims=True); a = 2 * np.arctan2(s, q[..., 3:]); return q[..., :3] * np.where(s < 1e-9, 2., a / np.maximum(s, 1e-9))
def exp(r): a = np.linalg.norm(r, axis=-1, keepdims=True); return np.concatenate([r * np.where(a < 1e-9, .5, np.sin(a / 2) / np.maximum(a, 1e-9)), np.cos(a / 2)], -1)

def basis(x, y, z):
    """quaternion of the frame with these three (orthonormal) axes"""
    m = np.stack([x, y, z], -1); t = m[..., 0, 0] + m[..., 1, 1] + m[..., 2, 2]
    c = np.stack([m[..., 2, 1] - m[..., 1, 2], m[..., 0, 2] - m[..., 2, 0], m[..., 1, 0] - m[..., 0, 1], 1 + t], -1)
    X = np.stack([1 + m[..., 0, 0] - m[..., 1, 1] - m[..., 2, 2], m[..., 0, 1] + m[..., 1, 0], m[..., 0, 2] + m[..., 2, 0], m[..., 2, 1] - m[..., 1, 2]], -1)
    Y = np.stack([m[..., 0, 1] + m[..., 1, 0], 1 - m[..., 0, 0] + m[..., 1, 1] - m[..., 2, 2], m[..., 1, 2] + m[..., 2, 1], m[..., 0, 2] - m[..., 2, 0]], -1)
    Z = np.stack([m[..., 0, 2] + m[..., 2, 0], m[..., 1, 2] + m[..., 2, 1], 1 - m[..., 0, 0] - m[..., 1, 1] + m[..., 2, 2], m[..., 1, 0] - m[..., 0, 1]], -1)
    a = np.stack([X, Y, Z, c], -2); k = np.argmax(np.linalg.norm(a, axis=-1), -1); return norm(np.take_along_axis(a, k[..., None, None], -2)[..., 0, :])

def twist(q, ax):
    """part of q that turns about ax; q = swing * twist"""
    ax = np.asarray(ax, float); p = (q[..., :3] * ax).sum(-1, keepdims=True); return norm(np.concatenate([p * ax, q[..., 3:]], -1))

# ---------------------------------------------------------------- BVH
class Bvh:
    """a recording: names, parents, offsets, world rotations W and world positions P for every frame"""
    def __init__(self, path):
        cache = f'/tmp/mocap/cache/{os.path.basename(path)[:-4]}.npz'
        self.names, self.parent, self.off, chan = [], [], [], []; stack = []; end = False
        with open(path) as f:
            for line in f:
                w = line.split()
                if not w: continue
                if w[0] in ('ROOT', 'JOINT'): self.names.append(w[1]); self.parent.append(stack[-1] if stack else -1); self.off.append([0, 0, 0]); stack.append(len(self.names) - 1)
                elif w[0] == 'End': self.names.append(self.names[stack[-1]] + 'End'); self.parent.append(stack[-1]); self.off.append([0, 0, 0]); stack.append(len(self.names) - 1); chan.append((len(self.names) - 1, 0))
                elif w[0] == '}': stack.pop()
                elif w[0] == 'OFFSET': self.off[stack[-1]] = [float(x) for x in w[1:4]]
                elif w[0] == 'CHANNELS': chan.append((stack[-1], int(w[1]))); assert w[-3:] == ['Zrotation', 'Yrotation', 'Xrotation']
                elif w[0] == 'Frames:': n = int(w[1])
                elif w[0] == 'Frame': self.dt = float(w[2]); break
            if os.path.exists(cache) and os.path.getmtime(cache) > os.path.getmtime(path): v = np.load(cache)['v']
            else:
                v = np.array(f.read().split(), np.float32); v = v[:len(v) // (sum(c for _, c in chan)) * sum(c for _, c in chan)].reshape(-1, sum(c for _, c in chan)); os.makedirs(os.path.dirname(cache), exist_ok=True); np.savez(cache, v=v)
        self.off = np.array(self.off); self.fps = round(1 / self.dt); J = len(self.names); F = len(v); R = np.zeros((F, J, 4)); R[..., 3] = 1; k = 0
        for j, c in chan:
            if c == 6: self.root = v[:, k:k+3].astype(float)
            if c: z, y, x = v[:, k+c-3].astype(float), v[:, k+c-2].astype(float), v[:, k+c-1].astype(float); R[:, j] = mul(mul(axis([0, 0, 1], z), axis([0, 1, 0], y)), axis([1, 0, 0], x))
            k += c
        self.R = R; self.W = np.zeros_like(R); self.P = np.zeros((F, J, 3)); self.F = F
        for j, p in enumerate(self.parent):
            if p < 0: self.W[:, j] = R[:, j]; self.P[:, j] = self.root
            else: self.W[:, j] = mul(self.W[:, p], R[:, j]); self.P[:, j] = self.P[:, p] + rot(self.W[:, p], self.off[j])
        self.ix = {n: i for i, n in enumerate(self.names)}

# ---------------------------------------------------------------- glb
def load_glb(path):
    b = open(path, 'rb').read(); o = 12; js = bn = None
    while o < len(b):
        n, t = struct.unpack('<II', b[o:o+8]); d = b[o+8:o+8+n]; o += 8 + n
        if t == 0x4E4F534A: js = json.loads(d)
        elif t == 0x004E4942: bn = d
    return js, bn

def accessor(js, bn, i):
    a = js['accessors'][i]; bv = js['bufferViews'][a['bufferView']]; dt = np.dtype({5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}[a['componentType']]); nc = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}[a['type']]
    off = bv.get('byteOffset', 0) + a.get('byteOffset', 0); st = bv.get('byteStride') or dt.itemsize * nc
    r = np.lib.stride_tricks.as_strided(np.frombuffer(bn, dt, count=((a['count'] - 1) * st) // dt.itemsize + nc, offset=off), (a['count'], nc), (st, dt.itemsize)).copy()
    return np.maximum(r / np.iinfo(dt).max, -1).astype('f4') if a.get('normalized') else r
