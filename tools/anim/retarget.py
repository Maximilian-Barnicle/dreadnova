"""Motion capture recordings (CMU, BVH) -> clips for the hero.
usage: python3 tools/anim/retarget.py [--into] [clip names]     (--into puts them into the file with all the others; recordings in $CMU or /tmp/cmu/m; writes assets/anim/moves.json)
Steps: 1 transfer the recording to the hero's bones, 2 smooth and edit, 3 clean the feet, 4 take out travel, 5 sample and write."""
import os, sys, json, base64
import numpy as np
from scipy.signal import butter, sosfiltfilt
from scipy.ndimage import maximum_filter1d, binary_closing, binary_opening
from scipy.interpolate import CubicSpline, PchipInterpolator
from mocap import *
from rig import *
from cuts import CUTS, NEUTRAL

CMU = os.environ.get('CMU', '/tmp/cmu/m'); OUT = os.path.join(HERE, '../../assets/anim/moves.json'); FPS = 120
SLOW = {'75', '88', '89', '141', '143', '87_03', '87_04', '90_08', '90_09', '90_11'}   # really recorded at 60 frames per second (found with free fall), the files say 120
RIG = Rig(); X, Y, Z = np.eye(3)
THIGH, CALF = np.linalg.norm(RIG.t[B['calf_l']]), np.linalg.norm(RIG.t[B['foot_l']]); LEG = THIGH + CALF
UPARM, LOARM = np.linalg.norm(RIG.t[B['lowerarm_l']]), np.linalg.norm(RIG.t[B['hand_l']]); ARM = UPARM + LOARM
HULL = RIG.hull(); REST_W, REST_P = [x[0] for x in RIG.fk(RIG.r[None], RIG.t[None, 0])]; HIPC = (RIG.t[B['thigh_l']] + RIG.t[B['thigh_r']]) / 2

def path(name): return f'{CMU}/data/{int(name.split("_")[0]):03d}/{name}.bvh'
def low(x, hz, fps=FPS, order=2):
    """zero phase low pass along the first axis"""
    if hz is None or len(x) < 16: return x
    return sosfiltfilt(butter(order, hz, fs=fps, output='sos'), x, axis=0, padlen=min(len(x) - 1, 3 * fps // 4))
def low_q(q, hz, fps=FPS): return norm(low(continuous(q), hz, fps))
def smooth(u): u = np.clip(u, 0, 1); return u * u * (3 - 2 * u)

# ================================================================ 1 transfer
class Person:
    """fixed facts about the recorded body: scale and the hinge axes of elbows and knees"""
    def __init__(self, b):
        L = lambda n: np.linalg.norm(b.off[b.ix[n]]); self.leg = (L('LeftLeg') + L('LeftFoot') + L('RightLeg') + L('RightFoot')) / 2; self.scale = LEG / self.leg; self.hinge = {}
        for j in ('LeftForeArm', 'RightForeArm', 'LeftLeg', 'RightLeg'):
            v = log(b.R[1:, b.ix[j]]); u, s, vt = np.linalg.svd(v[::4], full_matrices=False); a = vt[0]; self.hinge[j] = a * np.sign((v @ a).mean())

UP = ['Hips', 'LowerBack', 'Spine', 'Spine1', 'Neck1', 'Head']   # source joints for pelvis .. Head

def transfer(b, neutral, a=1, e=None, tilt=0, bend=0, head=0, look=0, out=0, share=.6):
    """world rotations (F, 22, 4) and hip centre (F, 3) of the hero for the frames a..e of a recording, y up; the feet are not cleaned yet
    neutral: pitch of the trunk joints when this person stands straight; tilt, bend, head: extra pitch in degrees; look: turns the head to the left; out: arms further away from the body"""
    who = Person(b); s = slice(a, e); W = b.W[s]; P = b.P[s] * who.scale; F = len(W); T = np.zeros((F, 22, 4)); ix = b.ix
    # trunk: turn since the neutral stance, put on the hero's own neutral stance
    extra = [tilt, tilt + bend * .3, tilt + bend * .7, tilt + bend, tilt + bend + head * .5, tilt + bend + head]
    for k, j in enumerate(UP): T[:, k] = mul(axis(Y, look * (k - 3) / 2 if k > 3 else 0), mul(mul(W[:, ix[j]], axis(X, extra[k] - neutral[k])), REST_W[k]))
    for sd, L in (('l', 'Left'), ('r', 'Right')):
        m = 1 if sd == 'l' else -1
        # leg: along the bones of the recording, knee axis from its hinge
        hip, knee, ankle = P[:, ix[L + 'UpLeg']], P[:, ix[L + 'Leg']], P[:, ix[L + 'Foot']]; h = rot(W[:, ix[L + 'UpLeg']], who.hinge[L + 'Leg'])
        T[:, B['thigh_' + sd]] = frame(knee - hip, h); T[:, B['calf_' + sd]] = frame(ankle - knee, h)
        T[:, B['foot_' + sd]] = mul(mul(W[:, ix[L + 'Foot']], inv(b.W[0, ix[L + 'Foot']])), FOOT0[sd]); T[:, B['ball_' + sd]] = T[:, B['foot_' + sd]]   # toes follow in clean()
        # arm: the same with the elbow; the forearm takes its share of the turn of the wrist
        sh, el, wr = P[:, ix[L + 'Arm']], P[:, ix[L + 'ForeArm']], P[:, ix[L + 'Hand']]; h = rot(W[:, ix[L + 'Arm']], who.hinge[L + 'ForeArm']); lo = frame(wr - el, h); hand = mul(W[:, ix[L + 'FingerBase']], REST_W[B['hand_' + sd]])
        if out: ax = rot(W[:, ix['Spine1']], np.array([0, 0, m])); dn = np.clip(-(norm(el - sh) * rot(W[:, ix['Spine1']], Y)).sum(-1), 0, 1); Q = axis(ax, out * dn)
        else: Q = np.broadcast_to([0, 0, 0, 1.], (F, 4))
        T[:, B['upperarm_' + sd]] = mul(Q, frame(el - sh, h)); lo = mul(Q, lo); hand = mul(Q, hand); tw = twist(mul(inv(lo), hand), Y); T[:, B['lowerarm_' + sd]] = mul(lo, exp(log(tw) * share)); T[:, B['hand_' + sd]] = hand
        T[:, B['clavicle_' + sd]] = clavicle(T[:, B['spine_03']], rot(Q, el - sh), sd)
    return T, (P[:, ix['LeftUpLeg']] + P[:, ix['RightUpLeg']]) / 2

def frame(d, h):
    """bone rotation: y along d, x = hinge axis h made square to it"""
    y = norm(d); x = norm(h - (h * y).sum(-1, keepdims=True) * y); return basis(x, y, np.cross(x, y))

def clavicle(chest, arm, sd):
    """the recordings have no collar bones: the shoulder rises when the arm goes up and follows it a little forward and back"""
    m = 1 if sd == 'l' else -1; C = mul(chest, inv(REST_W[B['spine_03']])); d = rot(inv(C), norm(arm)); up = np.degrees(np.arccos(np.clip(-d[..., 1], -1, 1))); lift = np.interp(up, [0, 40, 100, 170], [0, 0, 9, 26]); fwd = 14 * np.clip(d[..., 2], -.7, 1)
    return mul(mul(C, mul(axis(Y, -m * fwd), axis(Z, m * lift))), REST_W[B['clavicle_' + sd]])

# ================================================================ poses in the world
def joints(T, hips):
    """positions of the 22 joints for world rotations T and the hip centre"""
    P = np.zeros(T.shape[:-1] + (3,)); P[..., 0, :] = hips - rot(T[..., 0, :], HIPC)
    for j, a in enumerate(RIG.parent):
        if a >= 0: P[..., j, :] = P[..., a, :] + rot(T[..., a, :], RIG.t[j])
    return P

def pose(T, hips): return RIG.local(T, hips - rot(T[:, 0], HIPC))
def world(q, p): W, P = RIG.fk(q, p); return W, P[..., 0, :] + rot(W[..., 0, :], HIPC)

MASS = [('pelvis', 'spine_01', .14), ('spine_01', 'spine_02', .06), ('spine_02', 'spine_03', .12), ('spine_03', 'neck_01', .18), ('Head', None, .08)] + [(a + s, b + s if b else None, w) for s in ('_l', '_r') for a, b, w in (('upperarm', 'lowerarm', .028), ('lowerarm', 'hand', .017), ('hand', None, .007), ('thigh', 'calf', .1), ('calf', 'foot', .046), ('foot', 'ball', .015))]
def com(T, P):
    """centre of mass"""
    c = 0
    for a, b, w in MASS: c = c + w * ((P[..., B[a], :] + P[..., B[b], :]) / 2 if b else P[..., B[a], :] + rot(T[..., B[a], :], np.array([0, .08, 0])))
    return c / sum(m[2] for m in MASS)

# ================================================================ 3 feet
FLAT = 5.                                                    # the boots stand flat when the foot bone is turned up by this much against the rest pose
FOOT0 = {s: mul(axis(X, -FLAT), REST_W[B['foot_' + s]]) for s in 'lr'}; TOE0 = {s: REST_W[B['ball_' + s]] for s in 'lr'}
A_H, J_H = .1113, .0527                                      # height of ankle and ball joint of a flat foot
A2J = np.array([0, J_H - A_H, rot(FOOT0['l'], RIG.t[B['ball_l']])[2]]); A2H = np.array([0, -A_H, -.036])   # ankle -> ball joint, ankle -> heel, foot flat and looking to +z

def turn(yaw, pitch): return mul(axis(Y, np.degrees(yaw)), axis(X, -np.degrees(pitch)))
def angles(F, sd):
    """foot rotation -> yaw, pitch (toes up +), roll in radians against the flat foot"""
    R = mul(F, inv(FOOT0[sd])); z = rot(R, Z); yaw = np.arctan2(z[..., 0], z[..., 2]); pitch = np.arcsin(np.clip(z[..., 1], -1, 1)); S = mul(inv(turn(yaw, pitch)), R); return yaw, pitch, 2 * np.arctan2(S[..., 2] * np.sign(S[..., 3]), np.abs(S[..., 3]))
def stand(yaw, pitch):
    """ankle relative to the place on the floor below the ball joint of the flat foot: he rolls over the heel (toes up) or over the ball (heel up, toes flat)"""
    o = np.zeros_like(yaw); R = turn(yaw, pitch); H = rot(turn(yaw, o), A2H - A2J) * [1, 0, 1]
    return np.where((pitch >= 0)[..., None], H - rot(R, A2H), np.array([0, J_H, 0]) - rot(R, A2J))

def runs(m):
    """[start, end) of the true stretches"""
    d = np.diff(np.concatenate([[0], np.asarray(m, int), [0]])); return list(zip(np.where(d == 1)[0], np.where(d == -1)[0]))

def contacts(T, hips, o):
    """which foot stands when. Finds the flat angle of each foot, the floor below it (the recorded floors lean by a centimetre or two) and the stretches of contact"""
    P = joints(T, hips); R = {}; hz = o.get('foot_hz', 14); speed = lambda x: np.linalg.norm(np.gradient(low(x, hz), axis=0) * FPS, axis=1); hmax, vmax = o.get('contact', (.035, .75 * o.get('rate', 1.))); levels = o.get('levels'); n = len(T)
    for sd in 'lr':
        yaw, pitch, roll = angles(T[:, B['foot_' + sd]], sd); a = P[:, B['foot_' + sd]]; up = a[:, 1] - stand(yaw, pitch)[:, 1]
        vb, vh = speed(a + rot(turn(yaw, pitch), A2J)), speed(a + rot(turn(yaw, pitch), A2H)); v = np.minimum(vb, vh); s = (v < .4) & (np.abs(pitch) < .6)
        base = np.percentile(up[s], 10) if s.sum() > 8 else np.percentile(up, 3); flat = s & (up < base + .1) & (np.abs(pitch) < .3) & (vb < .3) & (vh < .3); p0, r0 = [float(np.median(x[flat])) if flat.sum() > 5 else 0. for x in (pitch, roll)]
        p0, r0 = o.get('flat', {}).get(sd, (p0, r0)); pitch = pitch - p0; up = a[:, 1] - stand(yaw, pitch)[:, 1]; still = [(i, j) for i, j in runs(s & (up < base + (9 if levels else .1))) if j - i > 4]
        lev = np.array([np.median(up[i:j]) for i, j in still]) if still else np.array([base]); mid = np.array([(i + j) / 2 for i, j in still]) if still else np.array([0.]); floor = np.interp(np.arange(n), mid, lev)
        R[sd] = dict(yaw=np.unwrap(yaw), pitch=pitch, roll=roll - r0, a=a, up=up, floor=low(floor, 3) if len(lev) > 1 else floor, lev=lev, v=v, vb=vb, vh=vh, p0=p0, r0=r0)
    if levels:   # steps of known height: one floor for both feet
        f = min(R['l']['lev'].min(), R['r']['lev'].min()); R['l']['floor'] = R['r']['floor'] = np.full(n, f)
    for sd in 'lr':
        r = R[sd]; h = r['up'] - r['floor']; on = (np.min([np.abs(h - y) for y in levels], 0) if levels else h) < hmax; on &= r['v'] < vmax; on = binary_closing(np.pad(on, 6, mode='edge'), np.ones(5))[6:-6]; on = binary_opening(np.pad(on, 6, mode='edge'), np.ones(5))[6:-6]; on = runs(on)
        if sd in o.get('on', {}): on = o['on'][sd]
        if sd in o.get('plant', {}): on = [tuple(sorted((o['at'](i), o['at'](j)))) for i, j in o['plant'][sd]]
        r['on'] = [(max(0, int(i)), min(n, int(j))) for i, j in on]
    return R, P

def clean(T, hips, o):
    """planted feet stay where they are, flat on the floor; the legs follow with two bone IK. returns T, hips, contacts, floor"""
    R, P = contacts(T, hips, o); F = len(T); floor = (R['l']['floor'] + R['r']['floor']) / 2; hips = hips - np.outer(floor, Y); new = {}
    if not o.get('levels'): hips = hips + np.outer(rest_on_floor(T, hips, [(o['at'](i), o['at'](j)) for i, j in o.get('lay', [])]), Y)
    if 'dip' in o: a_, b_, y = o['dip']; a_, b_ = o['at'](a_), o['at'](b_); t = np.clip((np.arange(F) - a_) / (b_ - a_), 0, 1); hips = hips - np.outer(y * np.sin(np.pi * smooth(t)) ** 2, Y)   # deeper in the knees between two moments
    dead = np.radians(o.get('dead', 4.))
    for sd in 'lr':
        r = R[sd]; a = r['a'] - np.outer(r['floor'], Y); pitch, yaw = r['pitch'], r['yaw']; raw = mul(mul(turn(yaw, pitch), axis(Z, np.degrees(r['roll']))), FOOT0[sd]); dA = np.full((F, 3), np.nan); Q = np.zeros((F, 4)); Q[:, 3] = 1; toe = np.zeros(F)
        for i, j in r['on']:
            p = pitch[i:j]; p = np.sign(p) * np.maximum(np.abs(p) - dead, 0); y = yaw[i:j]; flat = np.abs(p) < .02; y0 = np.median(y[flat]) if flat.sum() > 3 else np.median(y); sw = np.ptp(y)
            y = np.full(j - i, y0) if sw < np.radians(o.get('swivel', 16)) else low(y, 6) if j - i > 20 else y
            off = stand(y, p); g = a[i:j] - off; wg = 1 / (.08 + r['v'][i:j]) ** 2; c = (g * wg[:, None]).sum(0) / wg.sum(); lvl = min(o.get('levels', (0,)), key=lambda y: abs(y - c[1])); c = np.array([c[0], lvl, c[2]])
            if o.get('slide'): c = np.stack([low(g[:, 0], 5), np.zeros(j - i) + lvl, low(g[:, 2], 5)], 1) if j - i > 20 else c
            dA[i:j] = c + off - a[i:j]; Q[i:j] = mul(mul(turn(y, p), FOOT0[sd]), inv(raw[i:j])); toe[i:j] = 1
        # between two contacts the correction moves smoothly from one to the other
        st = r['on']; ed = [(0, st[0][0], None, st[0][0])] if st and st[0][0] > 0 else []; ed += [(st[k][1], st[k+1][0], st[k][1] - 1, st[k+1][0]) for k in range(len(st) - 1)]; ed += [(st[-1][1], F, st[-1][1] - 1, None)] if st and st[-1][1] < F else []
        Q = continuous(Q)
        for i, j, u, v in ed:
            n = j - i; t = (np.arange(n) + 1) / (n + 1); A0, Q0 = (dA[u], Q[u]) if u is not None else (dA[v], Q[v]); A1, Q1 = (dA[v], Q[v]) if v is not None else (dA[u], Q[u]); s = smooth(t); dA[i:j] = A0 + (A1 - A0) * s[:, None]; Q[i:j] = slerp(np.broadcast_to(Q0, (n, 4)), np.broadcast_to(Q1, (n, 4)), s)
        if not st: dA[:] = 0
        a2 = a + dA; foot = mul(Q, raw); y2, p2, _ = angles(foot, sd)
        # never through the floor
        need = stand(y2, p2)[:, 1] + 0.; lift = np.maximum(need - a2[:, 1], 0) * (1 if not o.get('levels') else 0); lift = np.maximum(lift, low(maximum_filter1d(lift, 5), 12)) if lift.max() > .001 else lift; a2[:, 1] += np.where(toe > 0, 0, lift)
        new[sd] = dict(a=a2, foot=foot, y=y2, p=p2, toe=toe, raw=T[:, B['ball_' + sd]])
    # a standing leg that would be too short: first the heel comes up more, then the hips go down a little
    side = {s: rot(T[:, 0], RIG.t[B['thigh_' + s]] - HIPC) for s in 'lr'}; drop = np.zeros(F); lim = LEG * o.get('reach', .99)
    for sd in 'lr':
        n = new[sd]; h = hips + side[sd]; dist = lambda a: np.linalg.norm(a - h, axis=1); foot0 = n['a'] - stand(n['y'], n['p']); lo_, hi_ = np.zeros(F), np.where((n['toe'] > 0) & (n['p'] < 0), np.minimum(np.radians(30), -n['p'] * 1.5), 0); full = dist(foot0 + stand(n['y'], n['p'] - hi_)); 
        for _ in range(12): m = (lo_ + hi_) / 2; bad = dist(foot0 + stand(n['y'], n['p'] - m)) > lim; lo_ = np.where(bad, m, lo_); hi_ = np.where(bad, hi_, m)
        d = np.where(dist(n['a']) > lim, hi_, 0); n['p'] = n['p'] - d; n['a'] = foot0 + stand(n['y'], n['p']); n['foot'] = np.where((d > 0)[:, None], mul(turn(n['y'], n['p']), FOOT0[sd]), n['foot'])
        v = n['a'] - h; hor = np.linalg.norm(v[:, [0, 2]], axis=1); ok = np.sqrt(np.maximum(lim ** 2 - hor ** 2, 0)); drop = np.maximum(drop, np.where(n['toe'] > 0, -v[:, 1] - ok, 0))
    if drop.max() > 1e-4: k = 12; e = np.pad(maximum_filter1d(drop, 2 * k + 1), k, mode='edge'); hips = hips - np.outer(np.convolve(e, np.hanning(2 * k + 3)[1:-1] / np.hanning(2 * k + 3).sum(), 'valid'), Y)
    T = T.copy()
    for sd in 'lr':
        n = new[sd]; h = hips + side[sd]; old = joints(T, hips)[:, B['foot_' + sd]] - h; T[:, B['thigh_' + sd]], T[:, B['calf_' + sd]], a = two_bone(h, n['a'], old, rot(T[:, B['thigh_' + sd]], X), THIGH, CALF); T[:, B['foot_' + sd]] = n['foot']
        # toes: flat while he stands on them, then they relax
        flat = mul(axis(Y, np.degrees(n['y'])), TOE0[sd]); rel = mul(inv(n['foot']), flat); rest = mul(inv(FOOT0[sd]), TOE0[sd]); k = np.zeros(F); m = 0.
        on = n['toe'] > 0
        for i in range(F): m = 1. if on[i] else m * np.exp(-1 / FPS / .05); k[i] = m
        m = 0.
        for i in range(F - 1, -1, -1): m = 1. if on[i] else m * np.exp(-1 / FPS / .03); k[i] = max(k[i], m)
        k = np.where(n['p'] > 0, 0, k); T[:, B['ball_' + sd]] = mul(n['foot'], slerp(np.broadcast_to(rest, rel.shape), rel, k))
    for sd, i, j, *y in (hand_stands(T, hips) if o.get('hands') == 'auto' else [(s, *sorted((o['at'](i), o['at'](j))), *y) for s, i, j, *y in o.get('hands', [])]): hold(T, hips, sd, i, j, *y)
    return T, hips, {s: R[s]['on'] for s in 'lr'}, floor

BODY = [i for i, n in enumerate(BONES) if n[:-2] not in ('foot', 'ball', 'hand')]
def lowest(T, P, bones):
    """height of the lowest point of the skin of these bones"""
    return np.min([(P[:, b, None, 1] + rot(T[:, b, None], HULL[b])[..., 1]).min(1) for b in bones], 0)

def rest_on_floor(T, hips, lay):
    """how much the hips must go up so that no part of the body (feet and hands have their own rules) is below the floor; in the stretches of lay he lies on the floor and is also pulled down to it"""
    d = -lowest(T, joints(T, hips), BODY); up = np.maximum(d, 0)
    for i, j in lay: up[min(i, j):max(i, j)] = d[min(i, j):max(i, j)]
    if np.abs(up).max() < 1e-4: return up
    k = 8; w = np.hanning(2 * k + 3)[1:-1]; e = np.pad(np.where(up > 0, maximum_filter1d(up, 5), up), k, mode='edge'); return np.convolve(e, w / w.sum(), 'valid')

def hand_stands(T, hips, h=.15, v=.7):
    """the stretches in which a hand is close to the floor and still"""
    P = joints(T, hips); out = []
    for sd in 'lr':
        b = B['hand_' + sd]; near = (lowest(T, P, [b]) < h) & (np.linalg.norm(np.gradient(low(P[:, b], 12), axis=0), axis=1) * FPS < v); near = binary_closing(np.pad(near, 6, mode='edge'), np.ones(7))[6:-6]; out += [(sd, i, j) for i, j in runs(near) if j - i > 7]
    return out

def hold(T, hips, sd, i, j, level=0., fade=14):
    """a hand that leans on something: between the frames i and j it stays in one place, its lowest point at this height; the arm follows (changes T)"""
    P = joints(T, hips); u, l, h = [B[n + sd] for n in ('upperarm_', 'lowerarm_', 'hand_')]; m = slice(i, j); Q = continuous(T[m, h]); q0 = norm(Q.mean(0)); t = np.arange(len(T)); w = smooth(np.clip(np.minimum((t - i + fade) / fade, (j - 1 + fade - t) / fade), 0, 1)); old = T[:, h].copy()
    T[:, h] = slerp(old, np.broadcast_to(q0, old.shape), .85 * w); low = (P[:, h, 1:2] + rot(T[:, h, None], HULL[h])[..., 1]).min(1); g = np.median(P[m, h], 0); g[1] = np.median(P[m, h, 1] - low[m]) + level; goal = P[:, h] + (g - P[:, h]) * w[:, None]; k = w > 0
    a, b, _ = two_bone(P[:, u], goal, P[:, h] - P[:, u], rot(T[:, u], X), UPARM, LOARM); tw = twist(mul(inv(b), T[:, h]), Y); T[k, u] = a[k]; T[k, l] = mul(b, exp(log(tw) * .6))[k]

def two_bone(root, goal, old, hinge, l1, l2, soft=.985):
    """turns a leg or an arm so that its end reaches goal; the plane of the joint turns along with it. returns both bone rotations and the reached point"""
    L = l1 + l2; v = goal - root; d = np.linalg.norm(v, axis=-1, keepdims=True); m = soft * L; far = d > m; r = np.where(far, m + (L * .9995 - m) * (1 - np.exp(-(d - m) / (L * .9995 - m))), d); r = np.maximum(r, abs(l1 - l2) + .02); u = norm(v)
    h = rot(between(norm(old), u), hinge); h = norm(h - (h * u).sum(-1, keepdims=True) * u); f = np.cross(h, u)   # the knee (elbow) goes to -f
    c = np.clip((l1 * l1 + r * r - l2 * l2) / (2 * l1 * r), -1, 1); s = np.sqrt(1 - c * c); knee = root + u * c * l1 - f * s * l1; end = root + u * r; return frame(knee - root, h), frame(end - knee, h), end

# ================================================================ 2 smooth and edit
HZ = dict(pelvis=9, spine_01=8, spine_02=8, spine_03=8, neck_01=6, Head=6, clavicle_l=6, clavicle_r=6, upperarm_l=9, upperarm_r=9, lowerarm_l=9, lowerarm_r=9, hand_l=7, hand_r=7, thigh_l=12, thigh_r=12, calf_l=12, calf_r=12, foot_l=12, foot_r=12, ball_l=12, ball_r=12)

def filtered(T, hips, k=1.):
    """low pass for every bone in the space of its parent"""
    q, p = pose(T, hips); q = np.stack([low_q(q[:, i], HZ[n] * k) for i, n in enumerate(BONES)], 1); return world(q, low(p, 10 * k))

def flip(T, hips):
    """left <-> right"""
    M = np.array([1., -1, -1, 1]); D = mul(inv(REST_W), np.ones((22, 4)) * [0, 0, 0, 1])
    q, p = pose(T, hips); return world(*mirror(q, p))

def load(rec, a, e, o, pad=60):
    """frames a..e (numbers of the file) with some extra frames on both sides, at 120 fps; a > e: played backwards, rate: played faster, up: put higher. returns T, hips, index of a, index of e
    o['at'] turns a frame number of the file into an index (first piece of a cut)"""
    b = Bvh(path(rec)); a, e = min(a, b.F - 1), min(e, b.F - 1); s = rec.split('_')[0]; slow = rec in SLOW or s in SLOW; k = 2 if slow else 1; a0, e0 = max(1, min(a, e) - pad // k), min(b.F - 1, max(a, e) + pad // k); T, h = transfer(b, o['neutral'], a0, e0 + 1, **{x: o[x] for x in ('tilt', 'bend', 'head', 'look', 'out', 'share') if x in o})
    if slow: t = np.arange(len(T)); u = np.arange(2 * len(T) - 1) / 2; T = norm(CubicSpline(t, continuous(T))(u)); h = CubicSpline(t, h)(u)
    if o.get('mirror'): T, h = flip(T, h)
    T, h = filtered(T, h, o.get('smooth', 1.)); n = len(T) - 1; at = (lambda f: n - (f - a0) * k) if a > e else (lambda f: (f - a0) * k)
    if a > e: T, h = T[::-1].copy(), h[::-1].copy()
    r = o.get('rate', 1.)
    if r != 1: T, h = resample(T, h, np.arange(int(n / r)) * r); f_ = at; at = lambda f: int(round(f_(f) / r))
    h = h + np.array([0, o.get('up', 0), 0]); o.setdefault('at', at); return T, h, at(a), at(e)

def splice(A, B_, w):
    """goes over from one piece to the next: both are (T, h, i0, i1); the last w frames of the first are blended with the first w of the second, which is moved and turned to fit"""
    T1, h1, a0, a1 = A; T2, h2, b0, b1 = B_; yaw = lambda T, k: (lambda f: np.arctan2(f[0], f[2]))(rot(T[k, 0], Z) + rot(T[k, 3], Z)); Q = axis(Y, np.degrees(yaw(T1, a1 - w // 2) - yaw(T2, b0 + w // 2))); T2 = mul(Q, T2); h2 = rot(Q, h2); h2 = h2 + (h1[a1 - w // 2] - h2[b0 + w // 2]) * [1, 0, 1]
    s = smooth(np.arange(w) / (w - 1)); mT = slerp(T1[a1 - w:a1], T2[b0:b0 + w], s[:, None]); mh = h1[a1 - w:a1] * (1 - s[:, None]) + h2[b0:b0 + w] * s[:, None]; return np.concatenate([T1[:a1 - w], mT, T2[b0 + w:]]), np.concatenate([h1[:a1 - w], mh, h2[b0 + w:]]), a0, a1 - w + b1 - b0

def swing(T, h, k, m):
    """makes a movement larger or smaller around its mean pose: k = {start of bone name: factor}, 'hips': factor for the way of the hips; m = frames for the mean"""
    q, p = pose(T, h)
    for n, x in k.items():
        for b in [i for i, bn in enumerate(BONES) if bn.startswith(n)]: q[:, b] = continuous(q[:, b]); c = norm(q[m, b].mean(0)); q[:, b] = mul(c, exp(log(mul(inv(c), q[:, b])) * x))
    if 'hips' in k: c = p[m].mean(0); p = c + (p - c) * k['hips']
    return world(q, p)

# ================================================================ 4 take out travel, 5 sample
def finish(T, hips, on, i0, i1, o, name=''):
    """a cut that plays once: heading, travel and free flight are taken out; returns the clip as arrays at 30 fps"""
    P = joints(T, hips); c = com(T, P); F = len(T); fw = lambda i, j: norm((low(c, 2)[j] - low(c, 2)[i]) * [1, 0, 1]); face = lambda k: norm(rot(T[k, 3], Z) * [1, 0, 1]) + norm(rot(T[k, 0], Z) * [1, 0, 1])
    h = o.get('heading', 'move'); d = {'move': lambda: fw(i0, i1), 'end': lambda: fw(max(i1 - 40, i0), i1), 'begin': lambda: fw(i0, min(i0 + 40, i1)), 'face': lambda: face(i0), 'face_end': lambda: face(i1)}[h]() if isinstance(h, str) else np.array([np.sin(np.radians(h)), 0, np.cos(np.radians(h))])
    Q = inv(axis(Y, np.degrees(np.arctan2(d[0], d[2])))); T = mul(Q, T); hips = rot(Q, hips); c = rot(Q, c)
    root = c * [1, 0, 1]; pad = 90; ends = np.concatenate([root[:1] - (root[12:13] - root[:1]) / 12 * np.arange(pad, 0, -1)[:, None], root, root[-1:] + (root[-1:] - root[-13:-12]) / 12 * np.arange(1, pad + 1)[:, None]]); root = low(ends, o.get('path_hz', 1.8))[pad:-pad]
    if o.get('stay'): root = np.repeat(c[i0:i1 + 1].mean(0, keepdims=True) * [1, 0, 1], F, 0)   # he does not travel: the root stands still, the feet too
    if o.get('straight'): root[:, 0] = np.interp(np.arange(F), [i0, i1], [root[i0, 0], root[i1, 0]])
    marks = {}; J = o.get('jump')
    if J:
        # flight: from the last contact before to the first contact after the middle; the parabola that fits the centre of mass best
        mid = o['at'](J) if J > 1 else i0 + int(np.argmax(c[i0:i1, 1])); off = max([j for s in 'lr' for i, j in on[s] if j <= mid] or [i0]); land = o['at'](o['land']) if 'land' in o else min([i for s in 'lr' for i, j in on[s] if i > mid] or [i1]); t = np.arange(F); k = np.arange(off, land + 1); arc = (k - off) * (land - k) / FPS ** 2; g = 2 * ((c[k, 1] - np.interp(k, [off, land], c[[off, land], 1])) * arc).sum() / (arc ** 2).sum(); lv = o.get('ledge', 0)
        fl = (t >= off) & (t <= land); root[:, 1] = np.where(fl, g / 2 * ((t - off) / FPS) * ((land - t) / FPS) + lv * (land - t) / (land - off), np.where(t < off, lv, 0)); low_h = c[:, 1] - root[:, 1]
        marks = dict(squat=i0 + int(np.argmin(low_h[i0:max(off, i0) + 1])), off=max(off, i0), apex=(off + land) // 2, on=land, low=land + int(np.argmin(low_h[land:min(i1, land + 90) + 1])), end=i1); print(f'   {name}: flight {(land - off) / FPS:.2f} s, g {g:.1f}, distance {np.linalg.norm((root[land] - root[off])[[0, 2]]):.2f} m, rise {g / 8 * ((land - off) / FPS) ** 2:.2f} m')
    if 'climb' in o:   # from the floor below to the floor above: the root rises between these two moments
        a_, b_ = o['at'](o['climb'][0]), o['at'](o['climb'][1]); H = max(np.median(P[i:j, B['ball_' + s], 1]) - J_H for s in 'lr' for i, j in on[s]); root[:, 1] = H * smooth((np.arange(F) - a_) / (b_ - a_)); print(f'   {name}: climbs {H:.2f} m')
    n = (i1 - i0) // 4 + 1; k = i0 + np.arange(n) * 4; q, p = pose(T, hips - root); q, p, r = q[k], p[k], root[k]; sec = lambda i: round((i - i0) / FPS, 3); v = np.linalg.norm(np.gradient(root[:, [0, 2]], axis=0), axis=1) * FPS
    st = sorted([sec(i), s.upper()] for s in 'lr' for i, j in on[s] if i0 <= i < i1); for_ = {**marks, **{m: o['at'](x) for m, x in o.get('marks', {}).items()}}
    return dict(n=n, loop=False, q=q, p=p, speed=round(float(v[i0:i1 + 1].max()), 2), stride=round(float(np.linalg.norm((root[i1] - root[i0])[[0, 2]])), 2), marks={m: sec(i) for m, i in for_.items()}, strikes=st, root=r - r[0] * [1, 0, 1])

# ================================================================ loops
def tile(T, h, i0, i1, travel, n=3):
    """n copies of the cycle i0..i1 one after the other, each moved on by travel"""
    N = i1 - i0; return np.concatenate([T[i0:i1]] * n), np.concatenate([h[i0:i1] + travel * k for k in range(n)])

def straighten(T, h, i0, i1):
    """turns the walk so that it goes straight along +z at constant speed. returns T, h in the moving frame (without travel) and the travel of one cycle"""
    c = com(T, joints(T, h)); d = (c[i1] - c[i0]) * [1, 0, 1]; f = rot(T[:, 0], X); yaw = np.unwrap(np.arctan2(-f[:, 2], f[:, 0])); t = (np.arange(len(T)) - i0) / (i1 - i0); turn_ = yaw[i1] - yaw[i0]
    # direction of travel, the slow turn of a curved path is taken out linearly
    a = np.arctan2(d[0], d[2]) + (t - .5) * turn_; Q = axis(Y, -np.degrees(a)); mid = low(c, 1.2) * [1, 0, 1]; line = c[i0] * [1, 0, 1] + np.outer(t, d); s = np.linalg.norm(d); off = h - line; T = mul(Q[:, None], T); return T, rot(Q, off), np.array([0, 0, s])

def close(T, h, i0, i1, w):
    """makes the end of the cycle run into its beginning: the last w frames are blended with what came before the first frame"""
    N = i1 - i0; w = min(w, i0); T, h = T.copy(), h.copy(); k = np.arange(i1 - w, i1 + 1); s = smooth((k - (i1 - w)) / w); T[k] = slerp(T[k], T[k - N], s[:, None]); h[k] = h[k] + (h[k - N] - h[k]) * s[:, None]; return T, h

def find_loop(T, h, lo, hi, step=2):
    """the two moments that match best: (i, j) with lo <= j - i <= hi frames"""
    P = joints(T, h); c = P[:, 0] * [1, 0, 1]; f = rot(T[:, 3], Z); Q = axis(Y, -np.degrees(np.arctan2(f[:, 0], f[:, 2]))); L = rot(Q[:, None], P - c[:, None]); V = np.gradient(L, axis=0) * 12; F = np.concatenate([L, V], 1).reshape(len(T), -1)[::step]; best = (9e9, 0, 0)
    hi = min(hi, len(T) - 2 * step); lo = min(lo, hi)
    for n in range(lo // step, hi // step + 1):
        d = ((F[n:] - F[:-n]) ** 2).sum(1); k = int(d.argmin()); best = min(best, (float(d[k]), k * step, (k + n) * step))
    return best

def resample(T, h, u):
    """pose at the (fractional) frames u"""
    k = np.clip(np.floor(u).astype(int), 0, len(T) - 2); w = u - k; return slerp(T[k], T[k + 1], w[:, None]), h[k] + (h[k + 1] - h[k]) * w[:, None]

def gait(rec, a, e, o):
    """one clean cycle (left foot down at 0, right foot down at the middle) out of the frames a..e, made for the speed o['speed'] and the length o['time'] (seconds, a multiple of 1/30)"""
    T, h, i0, i1 = load(rec, a, e, o, 90); R, P = contacts(T, h, o); L = [i for i, j in R['l']['on']]; i0 = min(L, key=lambda x: abs(x - i0)); i1 = min([x for x in L if x > i0 + 40], key=lambda x: abs(x - i1)); on = {}
    ir = min([i for i, j in R['r']['on'] if i0 < i < i1], key=lambda x: abs(x - (i0 + i1) / 2)); off = {'l': next(j for i, j in R['l']['on'] if i == i0), 'r': next(j for i, j in R['r']['on'] if i == ir)}; T, h, tr = straighten(T, h, i0, i1); fl = (R['l']['floor'] + R['r']['floor']) / 2; h = h - np.outer(fl, Y); N = i1 - i0; v0 = tr[2] / N * FPS
    T, h = close(T, h, i0, i1, o.get('seam', 16)); T, h = tile(T, h, i0, i1, 0 * tr, 5); m = 2 * N   # the middle copy starts at m
    # time map: phase 0, 1/2, 1 are the foot strikes; stretches of the standing foot are played so that it moves back at the speed of travel
    M = 240; ph = {'l': (off['l'] - i0) / 2 / (ir - i0) if off['l'] < ir else .5 + (off['l'] - ir) / 2 / (i1 - ir), 'r': None}; f = PchipInterpolator(np.arange(-4, 5) / 2, [m + (k // 2) * N + (ir - i0 if k % 2 else 0) for k in range(-4, 5)]); T, h = resample(T, h, f(np.arange(3 * M) / M - 1)); g = lambda x: float(PchipInterpolator(f(np.linspace(-1, 2, 601)), np.linspace(-1, 2, 601))(x)); end = {'l': g(m + off['l'] - i0), 'r': g(m + off['r'] - i0) - .5}
    s = o.get('even', .5)
    if s:   # both halves alike: mix with the mirrored other half
        T2, h2 = flip(np.roll(T, -M // 2, 0), np.roll(h, -M // 2, 0)); T, h = slerp(T, T2, s / 2), h * (1 - s / 2) + h2 * s / 2; end = {k: end['l'] * (1 - s / 2) + end['r'] * s / 2 if k == 'l' else end['r'] * (1 - s / 2) + end['l'] * s / 2 for k in 'lr'}
    k = o.get('gain', {})
    if k:   # larger swing around the mean pose
        T, h = swing(T, h, k, slice(M, 2 * M))
    P = joints(T, h); D = o.get('time') or round(N / FPS * 30) / 30; v = o.get('speed') or tr[2] / D; rate = np.zeros(M); sweep = {}
    for sd, p0 in (('l', 0.), ('r', .5)):
        a_, b_ = int(round(p0 * M)), int(round((p0 + end[sd]) * M)); z = P[:, B['ball_' + sd], 2]; lo, hi = M + a_ + 3, M + b_ - 3; sweep[sd] = (z[lo] - z[hi]) / (hi - lo) * (b_ - a_)
    if max(end.values()) < .47:
        st = {k: sweep[k] / v for k in 'lr'}; air = D - st['l'] - st['r']; w = np.zeros(M)
        for sd, p0 in (('l', 0.), ('r', .5)): a_, b_ = int(round(p0 * M)), int(round((p0 + end[sd]) * M)); w[a_:b_] = st[sd] / (b_ - a_)
        gap = w == 0; w[gap] = air / gap.sum(); w = np.convolve(np.tile(w, 3), np.hanning(15)[1:-1] / np.hanning(15).sum(), 'same')[M:2 * M]; w *= D / w.sum(); info = f'stance {st["l"]:.3f}/{st["r"]:.3f} s, air {air / 2:.3f} s'
    else: w = np.full(M, D / M); info = f'duty {end["l"]:.2f}/{end["r"]:.2f}'
    tm = np.concatenate([[0], np.cumsum(w)]); N2 = int(round(D * FPS)); back = lambda t: np.floor(t / D) * M + np.interp(t % D, tm, np.arange(M + 1)); half = tm[M // 2]; fix = PchipInterpolator(np.array([-1, -.5, 0, .5, 1, 1.5, 2, 2.5, 3]) * D, [-D, half - D, 0, half, D, D + half, 2 * D, 2 * D + half, 3 * D]); T, h = resample(np.concatenate([T] * 2), np.concatenate([h] * 2), M + back(fix(np.arange(3 * N2) / FPS)))
    h = h + np.outer(np.arange(3 * N2) / FPS * v, Z); inv_t = lambda p: np.interp(p, np.arange(M + 1) / M, tm); on = {sd: [] for sd in 'lr'}
    for c in range(3):
        for sd, p0 in (('l', 0.), ('r', .5)): i = int(round((c + p0) * N2)); on[sd].append((i, min(3 * N2, i + int(round((inv_t(p0 + end[sd]) - inv_t(p0)) * FPS)))))
    T, h, on, fl = clean(T, h, {**o, 'on': on, 'contact': (.2, 9), 'plant': {}}); n = int(round(D * 30)); t = N2 + np.arange(n) * 4; root = np.outer(t / FPS * v, Z); cz = (com(T, joints(T, h))[N2:2 * N2] - np.outer(np.arange(N2, 2 * N2) / FPS * v, Z)).mean(0) * [1, 0, 1]; q, p = pose(T[t], h[t] - root - cz)
    print(f'   {rec}: recorded {v0:.2f} m/s, cycle {N / FPS:.3f} s, stride {tr[2]:.2f} m -> {v:.2f} m/s, {D:.3f} s; sweep {sweep["l"]:.2f}/{sweep["r"]:.2f} m, {info}')
    return dict(n=n, loop=True, q=q, p=p, speed=round(v, 2), stride=round(v * D, 2), marks={}, strikes=[[0, 'L'], [round(D / 2, 3), 'R']], root=root - root[0])

def stand_loop(rec, a, e, o):
    """a loop on the spot (idle, treading water): the two ends are blended over o['seam'] frames"""
    w = o.get('seam', 48); T, h, i0, i1 = load(rec, a, e, o, w + 12)
    if 'find' in o: s, x, y = find_loop(T[i0:i1], h[i0:i1], *[int(k * FPS) for k in o['find']]); i0, i1 = i0 + x, i0 + y; print(f'   {rec}: best loop {a + x} - {a + y}, difference {s:.3f}')
    N = i1 - i0; N -= N % 4; i1 = i0 + N; c = com(T, joints(T, h)) * [1, 0, 1]; d = c[i1] - c[i0]; f = rot(T[:, 3], Z); y = np.unwrap(np.arctan2(f[:, 0], f[:, 2])); t = (np.arange(len(T)) - i0) / N
    if o.get('drift', True): Q = axis(Y, -np.degrees((y[i1] - y[i0]) * t)); h = h - np.outer(t, d); c0 = c[i0]; T = mul(Q[:, None], T); h = rot(Q, h - c0) + c0
    T, h = close(T, h, i0, i1, w)
    if 'gain' in o: T, h = swing(T, h, o['gain'], slice(i0, i1))
    T, h = tile(T, h, i0, i1, np.zeros(3)); h = h + np.array([0, o.get('lift', 0), 0])
    if o.get('feet', True): T, h, on, fl = clean(T, h, o)
    m = slice(N, 2 * N); c = com(T, joints(T, h))[m].mean(0) * [1, 0, 1]; f = rot(T[m, 3], Z).mean(0) + rot(T[m, 0], Z).mean(0); Q = axis(Y, -np.degrees(np.arctan2(f[0], f[2])) + o.get('yaw', 0)); T = mul(Q, T); h = rot(Q, h - c); t = np.arange(N, 2 * N, 4); q, p = pose(T[t], h[t]); return dict(n=len(t), loop=True, q=q, p=p, speed=0., stride=0., marks={}, strikes=[], root=np.zeros((len(t), 3)))

# ================================================================ the list of cuts -> file
def cut(name, o):
    """one entry of the cut list -> clip"""
    o = dict(o); rec, a, e = o.pop('rec'); kind = o.pop('kind', 'once'); o.setdefault('neutral', stance(rec)); src = f'{rec} frames {a}-{e}'
    if kind == 'gait': c = gait(rec, a, e, o)
    elif kind == 'loop': c = stand_loop(rec, a, e, o)
    else:
        M = load(rec, a, e, o)
        for rec2, a2, e2, w, *x in o.get('then', []): M = splice(M, load(rec2, a2, e2, {**o, 'neutral': stance(rec2), 'rate': 1., 'up': 0, **(x[0] if x else {})}), w); src += f' + {rec2} frames {a2}-{e2}'
        T, h, i0, i1 = M; T, h, on, fl = clean(T, h, o); c = finish(T, h, on, i0, i1, o, name)
    return {**c, 'src': src + (', mirrored' if o.get('mirror') else '') + (', ' + o['note'] if 'note' in o else '')}

def stance(rec):
    """how this person stands straight: pitch of hips, lower back, back, chest, neck, head (measured once from all his calm frames)"""
    return NEUTRAL.get(rec.split('_')[0], NEUTRAL['127'])

def encode(c):
    q = np.where(c['q'][..., 3:] < 0, -c['q'], c['q']); a = np.concatenate([np.round(q.reshape(c['n'], -1) * 32767), np.round(c['p'] * 8192)], 1); assert np.abs(a).max() < 32768; return base64.b64encode(a.astype('<i2').tobytes()).decode()

def write(clips, out=OUT):
    d = {'fps': 30, 'bones': BONES, 'clips': {}}
    for name, c in clips.items():
        d['clips'][name] = {k: c[k] for k in ('n', 'loop', 'speed', 'stride', 'marks', 'strikes', 'src')}
        if not c['loop'] and c['stride'] > .3: d['clips'][name]['path'] = [[round(float(x), 2) for x in c['root'][:, i]] for i in (2, 0, 1)]   # way of the root in metres: forward, to the left, up
        d['clips'][name]['data'] = encode(c)
    os.makedirs(os.path.dirname(out), exist_ok=True); s = json.dumps(d, separators=(',', ':')); open(out + '.tmp', 'w').write(s); os.replace(out + '.tmp', out); print(f'{out}: {len(clips)} clips, {len(s) / 1e6:.2f} MB')

if __name__ == '__main__':
    into = '--into' in sys.argv; names = [x for x in sys.argv[1:] if x != '--into']; want = names or list(CUTS); clips = {}   # --into: only these are made anew, all others in the file stay
    for n in want: clips[n] = cut(n, CUTS[n]); print(n.ljust(12), clips[n]['n'], 'frames', clips[n]['speed'], 'm/s', clips[n]['marks'])
    if not names: write(clips)
    elif into:
        old = json.load(open(OUT)); write(clips, OUT + '.new'); new = json.load(open(OUT + '.new')); os.remove(OUT + '.new'); old['clips'].update(new['clips']); s = json.dumps(old, separators=(',', ':')); open(OUT, 'w').write(s); print(f'{OUT}: {len(old["clips"])} clips, {len(s) / 1e6:.2f} MB')
