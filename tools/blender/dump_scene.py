import bpy,sys,math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=sys.argv[-1])
for o in bpy.data.objects:
    print(o.name,o.type,o.parent and o.parent.name,[round(x,2) for x in o.dimensions], len(o.data.vertices) if o.type=='MESH' else '', [m.name for m in o.data.materials] if o.type=='MESH' else '')
arm=[o for o in bpy.data.objects if o.type=='ARMATURE'][0]
print(arm.matrix_world)
for b in ['pelvis','spine_01','spine_02','spine_03','neck_01','Head','upperarm_l','lowerarm_l','hand_l','index_01_l','thigh_l','calf_l','foot_l','ball_l']:
    bb=arm.data.bones[b]; print(b,[round(x,3) for x in arm.matrix_world@bb.head_local],[round(x,3) for x in arm.matrix_world@bb.tail_local])
for i in bpy.data.images: print(i.name,i.size[:])
