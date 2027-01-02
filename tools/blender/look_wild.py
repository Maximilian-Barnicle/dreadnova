"""One picture of everything small that grows and lies around, in Blender. usage: look_wild.py file.glb out.png [step of detail 0..3] [names]"""
import bpy, sys, math
src, dst = sys.argv[1:3]; d = sys.argv[3] if len(sys.argv) > 3 else '0'; only = sys.argv[4].split(',') if len(sys.argv) > 4 else None
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); S = bpy.context.scene; S.render.engine = 'CYCLES'; S.cycles.samples = 12; S.cycles.device = 'CPU'; S.view_settings.view_transform = 'Standard'
w = bpy.data.worlds.new('w'); S.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .65, .8, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .9
m = bpy.data.materials.new('m'); m.use_nodes = True; n = m.node_tree.nodes; l = m.node_tree.links; b = n['Principled BSDF']; b.inputs['Roughness'].default_value = .6; v = n.new('ShaderNodeVertexColor'); v.layer_name = 'Color'; l.new(v.outputs[0], b.inputs['Base Color'])
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.data.angle = .05; sun.rotation_euler = (math.radians(48), 0, math.radians(35)); S.collection.objects.link(sun)
obs = [o for o in S.objects if o.type == 'MESH']; row = [o for o in obs if o.name.endswith('_' + d) and (not only or o.name[:-2] in only)]; C = math.ceil(math.sqrt(len(row) * 1.6)); 
for o in obs: o.hide_render = o not in row
for i, o in enumerate(row): r = max(o.dimensions); o.data.materials.clear(); o.data.materials.append(m); k = 1.5 / r; o.scale = [k * c for c in o.scale]; o.location = ((i % C) * 2.0, -(i // C) * 2.3, 0); print(i, o.name)
R = math.ceil(len(row) / C); bpy.ops.mesh.primitive_plane_add(size=200); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.20, .17, .12, 1); bpy.context.object.data.materials.append(g)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); S.collection.objects.link(cam); S.camera = cam; cam.data.type = 'ORTHO'; cam.data.ortho_scale = C * 2.05; cam.location = ((C - 1), -(R - 1) * 1.15 - 30, 21); cam.rotation_euler = (math.atan2(30, 21 - .3), 0, 0); S.render.resolution_x = 1900; S.render.resolution_y = int(1900 * R * 1.55 / (C * 2.05)); S.render.filepath = dst; bpy.ops.render.render(write_still=True)
