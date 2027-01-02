"""Pictures of the creatures in Blender, to judge the shapes. usage: look_creatures.py file.glb out.png [names] [angle in degrees]"""
import bpy, sys, math, numpy as np
src, dst = sys.argv[1:3]; only = sys.argv[3].split(',') if len(sys.argv) > 3 and sys.argv[3] != '-' else None; turn = float(sys.argv[4]) if len(sys.argv) > 4 else 38
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 20; S.cycles.use_denoising = False; S.cycles.device = 'CPU'; S.render.resolution_x = S.render.resolution_y = 460; S.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .62, .72, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .6
v = n.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; sp = n.new('ShaderNodeSeparateColor'); l.new(v.outputs[0], sp.inputs[0]); mx = n.new('ShaderNodeMix'); mx.data_type = 'RGBA'; mx.inputs[6].default_value = (.10, .085, .075, 1); mx.inputs[7].default_value = (.62, .57, .48, 1); l.new(sp.outputs[0], mx.inputs[0]); dk = n.new('ShaderNodeMix'); dk.data_type = 'RGBA'; dk.inputs[7].default_value = (.015, .015, .02, 1); l.new(mx.outputs[2], dk.inputs[6]); ho = n.new('ShaderNodeMath'); ho.operation = 'MULTIPLY'; ho.inputs[1].default_value = .7; l.new(sp.outputs[2], ho.inputs[0]); l.new(ho.outputs[0], dk.inputs[0]); l.new(dk.outputs[2], b.inputs['Base Color']); b.inputs['Emission Color'].default_value = (.15, .8, 1., 1); l.new(sp.outputs[1], b.inputs['Emission Strength'])
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 3.2; sun.data.angle = .15; sun.rotation_euler = (math.radians(48), 0, math.radians(35)); S.collection.objects.link(sun); cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.lens = 70
from mathutils import Vector
obs = [o for o in S.objects if o.type == 'MESH']; tiles = []
for o in obs: o.data.materials.clear(); o.data.materials.append(m)
for o in obs:
    if only and o.name not in only: continue
    for q in obs: q.hide_render = q is not o
    P = np.array([o.matrix_world @ Vector(c) for c in o.bound_box]); c = (P.min(0) + P.max(0)) / 2; r = np.linalg.norm(P.max(0) - P.min(0)) / 2
    for a in (turn, turn + 180 - 50): t = math.radians(a); D = Vector((math.sin(t), math.cos(t), .30)).normalized(); cam.location = Vector(c) + D * r * 4.1; cam.rotation_euler = (-D).to_track_quat('-Z', 'Y').to_euler(); S.render.filepath = f'/tmp/look_{o.name}_{int(a)}.png'; bpy.ops.render.render(write_still=True); tiles.append(S.render.filepath)
    print(o.name, len(o.data.polygons))
from PIL import Image
n = min(6, len(tiles)); I = Image.new('RGB', (460 * n, 460 * math.ceil(len(tiles) / n)))
for i, f in enumerate(tiles): I.paste(Image.open(f).convert('RGB'), (460 * (i % n), 460 * (i // n)))
I.save(dst)
