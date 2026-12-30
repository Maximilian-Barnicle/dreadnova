"""The house fronts of the drowned city: 4 bays of 4 m by 4 floors of 4.5 m, modelled once in detail and drawn straight from the front.
usage: python3 build_facade.py workdir size   ->  workdir/facade_c.png (colour, a = opening), facade_n.png (normal, a = roughness), relief.glb (light 3D parts for close by)"""
import bpy, bmesh, math, sys, os, numpy as np, random
from mathutils import Vector
W, SIZE = sys.argv[1], int(sys.argv[2]); BW, FH, NX, NY = 4.0, 4.5, 4, 4; R = random.Random(5)
bpy.ops.wm.read_factory_settings(use_empty=True); S = bpy.context.scene; C = S.collection
STONE, BRASS, GLASS, HOLE, PLATE = 0, 1, 2, 3, 4
class Mesh:
    def __init__(s): s.b = bmesh.new()
    def box(s, x0, x1, y0, y1, z0, z1, m=0, bev=.03, n=1, tilt=0):
        t = bmesh.new(); r = bmesh.ops.create_cube(t, size=1); 
        for v in t.verts: v.co = Vector((v.co.x * (x1 - x0), v.co.y * (y1 - y0), v.co.z * (z1 - z0)))
        if bev: bmesh.ops.bevel(t, geom=list(t.edges), offset=bev, segments=n, affect='EDGES')
        if tilt: bmesh.ops.rotate(t, verts=t.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(tilt, 3, 'Z'))
        for v in t.verts: v.co += Vector(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))
        s.add(t, m)
    def add(s, t, m):
        for f in t.faces: f.material_index = m
        me = bpy.data.meshes.new('t'); t.to_mesh(me); t.free(); s.b.from_mesh(me); bpy.data.meshes.remove(me)
    def arch(s, cx, y0, ys, r0, r1, z0, z1, m=0, seg=14, keyed=False):
        """a band from the floor up, round at the top: inner half width r0, outer r1"""
        P = [(-1, y0)] + [(-1, ys)] ; pts = lambda r: [(cx - r, y0), (cx - r, ys)] + [(cx - r * math.cos(k / seg * math.pi), ys + r * math.sin(k / seg * math.pi)) for k in range(1, seg)] + [(cx + r, ys), (cx + r, y0)]
        a, b = pts(r0), pts(r1); t = bmesh.new(); V = [[t.verts.new((x, y, z)) for x, y in p] for p, z in ((a, z0), (a, z1), (b, z1), (b, z0))]
        for i in range(len(a) - 1):
            for u, v in ((0, 1), (1, 2), (2, 3)): t.faces.new((V[u][i], V[u][i + 1], V[v][i + 1], V[v][i]))
        bmesh.ops.recalc_face_normals(t, faces=t.faces); 
        for f in t.faces:
            if f.calc_center_median().z > z1 - 1e-4 and f.normal.z < 0: f.normal_flip()
        s.add(t, m)
    def obj(s, name, mats):
        me = bpy.data.meshes.new(name); s.b.to_mesh(me); o = bpy.data.objects.new(name, me); C.objects.link(o)
        for m in mats: me.materials.append(m)
        return o
def bay(M, i, j, full=True):
    """one window; z = 0 is the glass, +z comes out of the wall"""
    x, y = i * BW, j * FH; cx = x + BW / 2; ro = R.random()
    if full:
        # wall with the opening left free, made from strips; the arch hides the corners
        r = 1.18; ys = y + 2.75
        M.box(x, cx - r, y, y + FH, -.1, .30, STONE, 0); M.box(cx + r, x + BW, y, y + FH, -.1, .30, STONE, 0); M.box(cx - r, cx + r, y, y + .72, -.1, .30, STONE, 0); M.box(cx - r, cx + r, ys + r, y + FH, -.1, .30, STONE, 0)
        for s in (-1, 1):       # spandrels beside the round top
            t = bmesh.new(); n = 12; O = [(cx + s * r, ys + r)] + [(cx + s * r * math.cos(k / n * math.pi / 2), ys + r * math.sin(k / n * math.pi / 2)) for k in range(n + 1)]; vs = [t.verts.new((a, b, .30)) for a, b in O]
            for k in range(1, n + 1):
                f = t.faces.new((vs[0], vs[k], vs[k + 1])); f.normal_update(); 
                if f.normal.z < 0: f.normal_flip()
            M.add(t, STONE)
        kind = 'open' if ro < .34 else 'broken' if ro < .62 else 'glass'
        M.box(cx - r, cx + r, y + .7, ys + r, -.95, -.9, HOLE, 0)
        if kind != 'open':
            for a in range(4):
                for b in range(6):
                    if kind == 'broken' and R.random() < .55 or R.random() < .08: continue
                    gx, gy = cx - r + a * r / 2, y + .75 + b * .56; M.box(gx + .02, gx + r / 2 - .02, gy + .02, gy + .54, -.012, .0, GLASS, 0)
        for k in (-1, 0, 1):
            if kind == 'open' and k: continue
            M.box(cx + k * .59 - .035, cx + k * .59 + .035, y + .72, ys + r * (.98 if k == 0 else .85), -.03, .07, BRASS, .012)
        for b in range(6):
            if kind == 'open' and b % 2: continue
            w = r if b < 4 else r * math.sqrt(max(0, 1 - ((.75 + b * .56 - 2.75) / r) ** 2)); M.box(cx - w, cx + w, y + .72 + b * .56, y + .77 + b * .56, -.025, .055, BRASS, .01)
    seg = 14 if full else 6
    M.arch(cx, y + .72, y + 2.75, 1.10, 1.36, .0 if full else .28, .46, STONE, seg); 
    if full: M.arch(cx, y + .72, y + 2.75, 1.10, 1.16, .3, .50, BRASS, seg)
    # sill with two brackets, keystone
    M.box(cx - 1.55, cx + 1.55, y + .56, y + .74, .1, .66, STONE, .03 if full else 0)
    if full:
        for s in (-1, 1): M.box(cx + s * 1.15 - .11, cx + s * 1.15 + .11, y + .22, y + .56, .25, .52, STONE, .04)
        # sunburst of eight rays in the panel under the window: the mark of the Eight
        M.box(cx - 1.0, cx + 1.0, y + .05, y + .52, .28, .36, PLATE, .02)
        for k in range(8):
            a = math.pi * (k + .5) / 8; dx, dy = math.cos(a), math.sin(a); L = min(.92 / max(.01, abs(dx)), .40 / dy); t = bmesh.new(); p = [(dx * .14, dy * .14), (dx * L, dy * L)]; nx, ny = -dy * .022, dx * .022
            vs = [t.verts.new((cx + a_, y + .08 + b_, .385)) for a_, b_ in ((p[0][0] + nx, p[0][1] + ny), (p[0][0] - nx, p[0][1] - ny), (p[1][0] - nx * 2, p[1][1] - ny * 2), (p[1][0] + nx * 2, p[1][1] + ny * 2))]; f = t.faces.new(vs); f.normal_update(); 
            if f.normal.z < 0: f.normal_flip()
            M.add(t, BRASS)
        if R.random() < .5: M.box(cx - .2, cx + .2, y + 3.72, y + 4.15, .3, .60, STONE, .05)
    else: M.box(cx - .2, cx + .2, y + 3.72, y + 4.15, .3, .58, STONE, 0)
def ribs(M, i, full=True, y0=0, y1=NY * FH):
    x = i * BW; w = .34
    if full:
        M.box(x - w - .10, x + w + .10, y0 - .1, y1 + .1, .2, .42, STONE, .02)
        for k in range(3): M.box(x - w + k * .235 + .02, x - w + k * .235 + .19, y0 - .1, y1 + .1, .3, .72, STONE, .045, 2)
    else: M.box(x - w, x + w, y0, y1, .28, .72, STONE, .07)
def cornice(M, j, full=True, x0=0, x1=NX * BW):
    y = j * FH; M.box(x0 - .1 * full, x1 + .1 * full, y - .16, y + .06, .1, .60, STONE, .03 if full else 0)
    if full:
        M.box(x0 - .1, x1 + .1, y - .26, y - .16, .1, .48, STONE, .02)
        for k in range(int((x1 - x0) * 2)): M.box(x0 + k * .5 + .13, x0 + k * .5 + .37, y - .40, y - .26, .25, .42, STONE, .015)

def emit(name):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; n.nodes.clear(); o = n.nodes.new('ShaderNodeOutputMaterial'); e = n.nodes.new('ShaderNodeEmission'); n.links.new(e.outputs[0], o.inputs[0]); return m, n, e
IDS = [emit(f'm{k}') for k in range(5)]
M = Mesh()
for j in range(NY):
    for i in range(NX): bay(M, i, j)
for i in range(NX + 1): ribs(M, i)
for j in range(NY + 1): cornice(M, j)
o = M.obj('front', [m for m, _, _ in IDS])
for a in (-1, 0, 1):
    for b in (-1, 0, 1):
        if a or b: q = bpy.data.objects.new('c', o.data); q.location = (a * NX * BW, b * NY * FH, 0); C.objects.link(q)
cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = max(NX * BW, NY * FH); co = bpy.data.objects.new('cam', cam); co.location = (NX * BW / 2, NY * FH / 2, 20); C.objects.link(co); S.camera = co
S.render.engine = 'CYCLES'; S.cycles.device = 'CPU'; S.render.resolution_x = SIZE; S.render.resolution_y = SIZE; S.render.pixel_aspect_x = 1; S.view_settings.view_transform = 'Raw'; S.render.image_settings.file_format = 'OPEN_EXR'; S.render.image_settings.color_depth = '32'; S.render.film_transparent = True; S.cycles.use_denoising = False
# the picture is square but the piece is 16 x 18 m: stretch the x axis so that both fill it
for ob in list(C.objects):
    if ob.type == 'MESH': ob.scale.x = NY * FH / (NX * BW); ob.location.x *= NY * FH / (NX * BW)
co.location.x = NY * FH / 2; K = NX * BW / (NY * FH)
def shoot(name, samples):
    S.cycles.samples = samples; S.render.filepath = f'{W}/{name}.exr'; bpy.ops.render.render(write_still=True); im = bpy.data.images.load(f'{W}/{name}.exr'); im.colorspace_settings.name = 'Non-Color'; a = np.empty(SIZE * SIZE * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(SIZE, SIZE, 4)[::-1, :, :3].copy()
for k, (_, n, e) in enumerate(IDS): e.inputs[0].default_value = (k / 4, 0, 0, 1)
ids = np.round(shoot('id', 1)[..., 0] * 4).astype(int)
for _, n, e in IDS: g = n.nodes.new('ShaderNodeNewGeometry'); n.links.new(g.outputs['Normal'], e.inputs[0]); 
def enc():
    for _, n, e in IDS:
        g = n.nodes.new('ShaderNodeNewGeometry'); a = n.nodes.new('ShaderNodeVectorMath'); a.operation = 'MULTIPLY_ADD'; a.inputs[1].default_value = (.5, .5, .5); a.inputs[2].default_value = (.5, .5, .5); n.links.new(g.outputs['Normal'], a.inputs[0]); n.links.new(a.outputs[0], e.inputs[0])
enc(); nor = shoot('nor', 16) * 2 - 1
for _, n, e in IDS:
    g = n.nodes.new('ShaderNodeNewGeometry'); x = n.nodes.new('ShaderNodeSeparateXYZ'); a = n.nodes.new('ShaderNodeMath'); a.operation = 'ADD'; a.inputs[1].default_value = 1; n.links.new(g.outputs['Position'], x.inputs[0]); n.links.new(x.outputs[2], a.inputs[0]); n.links.new(a.outputs[0], e.inputs[0])
dep = shoot('dep', 8)[..., 0] - 1
for _, n, e in IDS:
    a = n.nodes.new('ShaderNodeAmbientOcclusion'); a.inputs['Distance'].default_value = 1.1; a.samples = 8; n.links.new(a.outputs['Color'], e.inputs[0])
ao = shoot('ao', 24)[..., 0]
np.savez(f'{W}/pass.npz', ids=ids, nor=nor, dep=dep, ao=ao)
# light parts for close by
bpy.ops.object.select_all(action='DESELECT'); 
for ob in list(C.objects): bpy.data.objects.remove(ob)
M = Mesh(); R.seed(1); bay(M, 0, 0, False); ribs(M, 0, False, 0, FH); cornice(M, 1, False, 0, BW); q = M.obj('relief', [bpy.data.materials.new('r')])
b = bmesh.new(); b.from_mesh(q.data); b.faces.ensure_lookup_table(); bmesh.ops.delete(b, geom=[f for f in b.faces if f.normal.z < -.5], context='FACES'); bmesh.ops.triangulate(b, faces=b.faces); b.to_mesh(q.data); print('relief triangles', len(b.faces)); q.select_set(True)
bpy.ops.export_scene.gltf(filepath=f'{W}/relief.glb', use_selection=True, export_yup=False, export_materials='NONE')
