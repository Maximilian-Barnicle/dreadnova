"""A surface out of a block of distances (surface nets): one point in every cell that the surface crosses, in the middle of the crossings. Only numpy, and smoother than marching cubes.
Same call as skimage.measure.marching_cubes, so the sculptors here work without that package."""
import numpy as np
def marching_cubes(D, level=0., **_):
    D = np.asarray(D, np.float32) - level; n = np.array(D.shape) - 1; I = D < 0; c = np.zeros(n, np.int8)
    at = lambda A, i, j, k: A[i:i + n[0], j:j + n[1], k:k + n[2]]; C = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]
    for o in C: c += at(I, *o)
    cell = np.argwhere((c > 0) & (c < 8)); idx = np.full(n, -1, np.int64); idx[tuple(cell.T)] = np.arange(len(cell)); P = np.zeros((len(cell), 3), np.float64); W = np.zeros(len(cell)); val = {o: D[cell[:, 0] + o[0], cell[:, 1] + o[1], cell[:, 2] + o[2]] for o in C}
    for a in C:
        for ax in range(3):
            if a[ax]: continue
            b = list(a); b[ax] = 1; u, v = val[a], val[tuple(b)]; x = (u < 0) != (v < 0); t = np.where(x, u / np.where(x, u - v, 1), 0); q = np.tile(np.array(a, float), (len(cell), 1)); q[:, ax] = t; P[x] += q[x]; W[x] += 1
    V = P / W[:, None] + cell; F = []
    for ax in range(3):
        u, v = (ax + 1) % 3, (ax + 2) % 3; lo = [slice(None)] * 3; hi = [slice(None)] * 3; lo[ax] = slice(0, -1); hi[ax] = slice(1, None); A, B = I[tuple(lo)], I[tuple(hi)]; e = np.argwhere(A != B); ok = (e[:, u] > 0) & (e[:, v] > 0) & (e[:, u] < n[u]) & (e[:, v] < n[v]); e = e[ok]; s = A[tuple(e.T)]
        def g(du, dv): q = e.copy(); q[:, u] += du; q[:, v] += dv; return idx[tuple(q.T)]
        a, b, c2, d = g(-1, -1), g(0, -1), g(0, 0), g(-1, 0); Q = np.stack([a, b, c2, d], 1); Q[~s] = Q[~s][:, ::-1]
        # cut each square along its shorter side, so that thin ridges stay sharp
        k = ((V[Q[:, 0]] - V[Q[:, 2]]) ** 2).sum(1) <= ((V[Q[:, 1]] - V[Q[:, 3]]) ** 2).sum(1); F += [Q[k][:, [0, 1, 2]], Q[k][:, [0, 2, 3]], Q[~k][:, [0, 1, 3]], Q[~k][:, [1, 2, 3]]]
    return V, np.concatenate(F), None, None
