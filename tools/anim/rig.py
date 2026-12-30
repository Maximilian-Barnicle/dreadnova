"""The hero's skeleton: rest pose, forward kinematics, hand-made clips of the glb as poses, and the shape of his soles."""
import os
import numpy as np
from mocap import *

HERE = os.path.dirname(os.path.abspath(__file__))
HERO = os.path.join(HERE, '../../assets/models/hero.glb')
BONES = 'pelvis spine_01 spine_02 spine_03 neck_01 Head clavicle_l upperarm_l lowerarm_l hand_l clavicle_r upperarm_r lowerarm_r hand_r thigh_l calf_l foot_l ball_l thigh_r calf_r foot_r ball_r'.split()
B = {n: i for i, n in enumerate(BONES)}
MIRROR = [B[n[:-2] + {'_l': '_r', '_r': '_l'}[n[-2:]]] if n[-2:] in ('_l', '_r') else B[n] for n in BONES]
ROOT = axis([1., 0, 0], -90.)  # root bone: z up in its own space

class Rig:
    def __init__(self, path=HERO):
        self.js, self.bn = load_glb(path); N = self.js['nodes']; self.id = {n['name']: i for i, n in enumerate(N) if 'name' in n}; up = {c: i for i, n in enumerate(N) for c in n.get('children', [])}
        self.parent = [BONES.index(N[up[self.id[n]]]['name']) if N[up[self.id[n]]]['name'] in BONES else -1 for n in BONES]
        self.t = np.array([N[self.id[n]].get('translation', [0, 0, 0]) for n in BONES], float); self.r = norm(np.array([N[self.id[n]].get('rotation', [0, 0, 0, 1]) for n in BONES], float))
        self.tip = {n: np.array(N[self.id[l]]['translation'], float) for n, l in (('ball_l', 'ball_leaf_l'), ('ball_r', 'ball_leaf_r'), ('hand_l', 'middle_01_l'), ('hand_r', 'middle_01_r'))}

    def fk(self, q, p):
        """local rotations (F, 22, 4) and pelvis (F, 3) -> rotations and positions in model space (y up, he looks to +z)"""
        W = np.zeros_like(q); P = np.zeros(q.shape[:-1] + (3,))
        for j, a in enumerate(self.parent):
            if a < 0: W[..., j, :] = mul(np.broadcast_to(ROOT, q.shape[:-2] + (4,)), q[..., j, :]); P[..., j, :] = rot(ROOT, p)
            else: W[..., j, :] = mul(W[..., a, :], q[..., j, :]); P[..., j, :] = P[..., a, :] + rot(W[..., a, :], self.t[j])
        return W, P

    def local(self, W, pelvis):
        """model space rotations and pelvis position -> what goes into the bones"""
        q = np.zeros_like(W)
        for j, a in enumerate(self.parent): q[..., j, :] = mul(inv(W[..., a, :]) if a >= 0 else inv(ROOT), W[..., j, :])
        return norm(q), rot(inv(ROOT), pelvis)

    def clip(self, name, fps=30, glb=None):
        """a hand-made clip of a glb, sampled at fps: (q, p)"""
        js, bn = (self.js, self.bn) if glb is None else load_glb(glb); a = next(a for a in js['animations'] if a['name'] == name); nm = [n.get('name') for n in js['nodes']]; T = 0; tr = {}
        for c in a['channels']:
            s = a['samplers'][c['sampler']]; t = accessor(js, bn, s['input'])[:, 0]; v = accessor(js, bn, s['output']); T = max(T, t[-1]); tr[nm[c['target']['node']], c['target']['path']] = (t, v, s.get('interpolation', 'LINEAR'))
        n = int(round(T * fps)) + 1; ts = np.arange(n) / fps; q = np.repeat(self.r[None], n, 0).copy(); p = np.repeat(self.t[None, 0], n, 0).copy()
        def at(t, v, mode):
            k = np.clip(np.searchsorted(t, ts, 'right') - 1, 0, max(len(t) - 2, 0)); u = np.clip((ts - t[k]) / np.maximum(t[np.minimum(k + 1, len(t) - 1)] - t[k], 1e-9), 0, 1); a, b = v[k], v[np.minimum(k + 1, len(t) - 1)]; return a, b, u if mode != 'STEP' else np.floor(u)
        for (b, path), s in tr.items():
            if b in B and path == 'rotation': x, y, u = at(*s); q[:, B[b]] = slerp(x.astype(float), y.astype(float), u)
            if b == 'pelvis' and path == 'translation': x, y, u = at(*s); p = x + (y - x) * u[:, None]
        return norm(q), p.astype(float)

    def mesh(self):
        """vertices of the hero with their bones and weights (as indices into all joints), for viewers and for the soles"""
        js, bn = self.js, self.bn; sk = js['skins'][0]; ibm = accessor(js, bn, sk['inverseBindMatrices']).reshape(-1, 4, 4).transpose(0, 2, 1); V, N, J, Wt, T, M = [], [], [], [], [], []; o = 0
        for p in js['meshes'][next(n['mesh'] for n in js['nodes'] if 'mesh' in n)]['primitives']:
            at = p['attributes']; v = accessor(js, bn, at['POSITION']); V.append(v); N.append(accessor(js, bn, at['NORMAL'])); J.append(accessor(js, bn, at['JOINTS_0'])); Wt.append(accessor(js, bn, at['WEIGHTS_0'])); T.append(accessor(js, bn, p['indices']).reshape(-1, 3) + o); M += [p.get('material', 0)] * len(v); o += len(v)
        return dict(v=np.concatenate(V), n=np.concatenate(N), j=np.concatenate(J).astype(int), w=np.concatenate(Wt), t=np.concatenate(T).astype(np.int32), m=np.array(M), ibm=ibm, joints=[js['nodes'][i]['name'] for i in sk['joints']])

    def hull(self, n=48):
        """a few outer points of the skin for each of the 22 bones, in the space of the bone: enough to know what touches the floor. Fingers count as hand"""
        m = self.mesh(); N = self.js['nodes']; up = {c: i for i, x in enumerate(N) for c in x.get('children', [])}; W, P = self.fk(self.r[None], self.t[None, 0]); R, T = {}, {}; k = np.arange(n) + .5; h = 1 - 2 * k / n; a = k * 2.39996; D = np.stack([np.cos(a) * np.sqrt(1 - h * h), h, np.sin(a) * np.sqrt(1 - h * h)], 1)
        def place(i):
            if i in R: return R[i], T[i]
            q, t = np.array(N[i].get('rotation', [0, 0, 0, 1]), float), np.array(N[i].get('translation', [0, 0, 0]), float)
            if i in up: a, b = place(up[i]); R[i], T[i] = mul(a, q), b + rot(a, t)
            else: R[i], T[i] = q, t
            return R[i], T[i]
        def owner(i):
            while N[i]['name'] not in B: i = up[i]
            return i
        jid = [self.id[x] for x in m['joints']]; dom = m['j'][np.arange(len(m['v'])), m['w'].argmax(1)]; out = [np.zeros((0, 3))] * 22; helm = [i for i, x in enumerate(self.js['materials']) if x['name'].startswith('helm') or x['name'] == 'visor']; ok = ~np.isin(m['m'], helm); pts = {}
        for j in np.unique(dom[ok]):
            i = jid[j]
            if N[i]['name'] in ('root', 'Armature'): continue
            v = m['v'][ok & (dom == j)]; b = m['ibm'][j]; v = v @ b[:3, :3].T + b[:3, 3]; q, t = place(i); o = owner(i); Q, S = place(o); pts.setdefault(B[N[o]['name']], []).append(rot(inv(Q), rot(q, v) + t - S))
        for b, v in pts.items(): v = np.concatenate(v); out[b] = v[np.unique((v @ D.T).argmax(0))]
        return out

def mirror(q, p):
    """left <-> right"""
    return q[..., MIRROR, :] * np.array([1., -1, -1, 1]), p * np.array([-1., 1, 1])
