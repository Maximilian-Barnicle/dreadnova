"""Builds the hero: clothes grown from the CC0 Quaternius base body, plus modelled gear.
usage: build_hero.py <human_male.glb> <hairstyles dir> <out.glb> [preview.png]"""
import bpy,bmesh,sys,math,random
from mathutils import Vector,Matrix,noise
src,hair,out=sys.argv[1:4]; prev=sys.argv[4] if len(sys.argv)>4 else None
random.seed(4)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
D=bpy.data
arm=[o for o in D.objects if o.type=='ARMATURE'][0]
for o in list(D.objects):
    if o.name.startswith('Icosphere'): D.objects.remove(o)
body=D.objects['SuperHero_Male']; brows=D.objects['Eyebrows']; eyes=D.objects['Eyes']
KEEP="""Idle_Loop Walk_Loop Jog_Fwd_Loop Sprint_Loop Crouch_Idle_Loop Crouch_Fwd_Loop Jump_Start Jump_Loop Jump_Land Roll
Slide_Start Slide_Loop Slide_Exit NinjaJump_Start NinjaJump_Idle_Loop NinjaJump_Land ClimbUp_1m LayToIdle Pistol_Idle_Loop
Pistol_Aim_Neutral Pistol_Aim_Up Pistol_Aim_Down Swim_Fwd_Loop Swim_Idle_Loop Hit_Chest Hit_Knockback Death01 Melee_Hook""".split()
arm.animation_data_clear()
for a in list(D.actions):
    n=a.name.split('_Armature')[0]
    if n not in KEEP: D.actions.remove(a)
print('ACTIONS',sorted(a.name for a in D.actions))
arm.data.pose_position='REST'

def mat(name,col,rough,metal=0,emit=None):
    m=D.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']
    c=[(x/255/12.92 if x/255<.04045 else ((x/255+.055)/1.055)**2.4) for x in col]
    b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=emit
    return m
M=dict(suit=mat('suit',(28,92,168),.22,1),canvas=mat('canvas',(150,120,78),.92),jacket=mat('jacket',(48,74,84),.82), trim=mat('trim',(205,196,176),.8), pants=mat('pants',(74,66,58),.9),
 leather=mat('leather',(96,58,34),.55), boot=mat('boot',(46,38,34),.6), scarf=mat('scarf',(196,84,38),.95),
 metal=mat('metal',(150,152,150),.35,.9), dark=mat('dark',(34,37,40),.5,.3), glow=mat('glow',(120,220,255),.4,0,4.0), lens=mat('lens',(214,120,40),.08,.6))

names={g.index:g.name for g in body.vertex_groups}
def dom(v):
    return names[max(v.groups,key=lambda g:g.weight).group] if v.groups else ''
def region(test,name,m,inflate,smooth=6,thick=0.0,extra=None):
    """copy body faces whose vertices pass test(co,bone), calm the muscles, push outwards"""
    o=body.copy(); o.data=body.data.copy(); o.name=name; bpy.context.collection.objects.link(o)
    o.data.materials.clear(); o.data.materials.append(M[m])
    doms=[dom(v) for v in o.data.vertices]
    bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    ok=[test(v.co,doms[v.index]) for v in bm.verts]
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if not all(ok[v.index] for v in f.verts)],context='FACES')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS')
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004)
    for _ in range(smooth): bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update()
    mv=[(v,v.normal.copy()) for v in bm.verts]
    for v,n in mv:
        k=inflate(v.co) if callable(inflate) else inflate
        v.co+=n*k
    if extra: extra(bm)
    bm.normal_update()
    if thick:
        # fold the open edge inwards so the cloth has a visible hem
        ed=[e for e in bm.edges if e.is_boundary]
        r=bmesh.ops.extrude_edge_only(bm,edges=ed); 
        for v in [g for g in r['geom'] if isinstance(g,bmesh.types.BMVert)]: v.co-=v.normal*thick if v.normal.length else Vector()
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth=True
    return o
def folds(co,amp=.006,f=16): return amp*noise.noise(Vector((co.x*f*.6,co.y*f,co.z*f*1.6)))
TORSO=('spine_01','spine_02','spine_03','clavicle_l','clavicle_r','upperarm_l','upperarm_r','lowerarm_l','lowerarm_r')
parts=[]
def jac_in(co):
    ax=abs(co.x)
    if ax>.26: return .012+(.006 if .44<ax<.5 else 0)    # sleeves
    hem=max(0,1.12-co.z)*.16
    return .014+hem
def jac(co,b):
    if b=='neck_01': return co.z<1.525
    if b in('pelvis','thigh_l','thigh_r'): return co.z>1.0 and abs(co.x)<.26
    return b in TORSO and abs(co.x)<.672
parts.append(region(jac,'Jacket','suit',jac_in,9,.012))
parts.append(region(lambda co,b:b in('thigh_l','thigh_r','calf_l','calf_r','pelvis') and .27<co.z<1.02,'Pants','pants',
    lambda co:.010+folds(co,.010,18)+(.012 if co.z<.36 else 0),7,.01))
parts.append(region(lambda co,b:(b.startswith(('foot','ball','calf'))) and co.z<.335,'Boots','suit',lambda co:.013+(.006 if co.z<.03 else 0)+(.007 if co.z>.29 else 0)+(.010 if co.z<.10 else 0),26,.012))
parts.append(region(lambda co,b:abs(co.x)>.655 and not b.startswith('upper'),'Gloves','suit',lambda co:.0045+(.007 if abs(co.x)<.70 else 0),1,.004))
# trim bands: cuffs and jacket hem
parts.append(region(lambda co,b:.628<abs(co.x)<.676 and b.startswith(('lower','hand')),'Cuffs','dark',.026,3,.008))

# keep only head and neck skin; everything else is covered
bm=bmesh.new(); bm.from_mesh(body.data); bm.verts.ensure_lookup_table()
bmesh.ops.delete(bm,geom=[f for f in bm.faces if not all(v.co.z>1.45 and abs(v.co.x)<.17 for v in f.verts)],context='FACES')
bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.to_mesh(body.data); bm.free()

def prim(name,m,bone,build,bevel=0,seg=2):
    me=D.meshes.new(name); bm=bmesh.new(); build(bm)
    if bevel: bmesh.ops.bevel(bm,geom=bm.edges[:],offset=bevel,segments=seg,affect='EDGES',profile=.6,clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    me.materials.append(M[m]); o=D.objects.new(name,me); bpy.context.collection.objects.link(o)
    g=o.vertex_groups.new(name=bone); g.add(range(len(me.vertices)),1,'REPLACE')
    mod=o.modifiers.new('Armature','ARMATURE'); mod.object=arm; o.parent=arm; parts.append(o); return o
def box(c,s,r=(0,0,0)):
    from mathutils import Euler
    return lambda bm: bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()@Matrix.Diagonal((*s,1)))
def cyl(c,r1,r2,h,rot=(0,0,0),n=20):
    from mathutils import Euler
    return lambda bm: bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h,matrix=Matrix.Translation(c)@Euler(rot).to_matrix().to_4x4())
def ring(rx,ry,z,w,h,cy=0,cx=0,wob=0,n=40,tilt=0):
    def f(bm):
        rows=[]
        prof=[(0,-h/2),(w,-h/2*.9),(w,h/2*.9),(0,h/2)]
        for i in range(n):
            a=2*math.pi*i/n; k=1+wob*noise.noise(Vector((math.cos(a)*2,math.sin(a)*2,z*9)))
            rows.append([bm.verts.new((cx+math.cos(a)*(rx+p[0])*k,cy+math.sin(a)*(ry+p[0])*k,z+p[1]+tilt*math.sin(a)+wob*.05*math.sin(3*a+z*40))) for p in prof])
        for i in range(n):
            for j in range(4): bm.faces.new((rows[i][j],rows[i][(j+1)%4],rows[(i+1)%n][(j+1)%4],rows[(i+1)%n][j]))
    return f

# coat skirt: a lofted, split panel that follows both the hips and the thighs
def skirt():
    me=D.meshes.new('Skirt'); bm=bmesh.new(); n=56; rows=7; R=[]
    for j in range(rows):
        t=j/(rows-1); z=1.05-.235*t
        r=[]
        for i in range(n+1):
            a=-math.pi/2+.16+t*.13+(2*math.pi-.32-t*.26)*i/n   # opening at the front, wider at the hem
            f=.012*math.sin(a*9)*t+.004*math.sin(a*23+2)*t
            r.append(bm.verts.new((math.cos(a)*(.192+.062*t+f),.022+math.sin(a)*(.139+.075*t+f),z+.020*t*math.cos(a*2))))
        R.append(r)
    for j in range(rows-1):
        for i in range(n): bm.faces.new((R[j][i],R[j+1][i],R[j+1][i+1],R[j][i+1]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    bmesh.ops.solidify(bm,geom=bm.faces[:],thickness=.007)
    bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    me.materials.append(M['canvas']); me.materials.append(M['canvas'])
    for p in me.polygons:
        if sum(me.vertices[i].co.z for i in p.vertices)/len(p.vertices)<.855: p.material_index=1
    o=D.objects.new('Skirt',me); bpy.context.collection.objects.link(o)
    gp,gl,gr=(o.vertex_groups.new(name=k) for k in('pelvis','thigh_l','thigh_r'))
    for v in me.vertices:
        t=min(1,max(0,(1.03-v.co.z)/.22)); side=min(1,abs(v.co.x)/.10); w=.62*t
        gp.add([v.index],1-w,'REPLACE')
        (gl if v.co.x>0 else gr).add([v.index],w*(.5+.5*side),'REPLACE'); (gr if v.co.x>0 else gl).add([v.index],w*(.5-.5*side),'REPLACE')
    mod=o.modifiers.new('Armature','ARMATURE'); mod.object=arm; o.parent=arm; parts.append(o)
skirt()
# scarf: three stacked, uneven wraps
for i,(z,r,w) in enumerate([(1.505,.098,.040),(1.532,.090,.040),(1.556,.078,.034)]):
    prim(f'Scarf{i}','scarf','neck_01',ring(r,r*1.06,z,w,.036,.020,0,.14,48,.016*(1 if i%2 else .4)),.007,2)
# belt, buckle, pouches, holsters
prim('Belt','leather','pelvis',ring(.196,.142,1.035,.012,.044,.022),.003)
prim('Buckle','metal','pelvis',box((0,-.148,1.035),(.058,.014,.042)),.004)
for s in(-1,1):
    sd='l' if s>0 else 'r'
    prim('Pouch'+sd,'leather','pelvis',box((s*.115,-.126,1.012),(.062,.04,.072),(0,0,s*.55)),.009)
    prim('PouchFlap'+sd,'trim','pelvis',box((s*.116,-.130,1.038),(.066,.043,.026),(0,0,s*.55)),.007)
    prim('Holster'+sd,'leather','thigh_'+sd,box((s*.246,.028,.850),(.034,.088,.175),(0,s*-.05,0)),.012)
    prim('HolsterRim'+sd,'metal','thigh_'+sd,box((s*.249,.028,.930),(.040,.094,.016),(0,s*-.05,0)),.004)
    prim('Strap'+sd,'leather','thigh_'+sd,ring(.108,.112,.80,.012,.03,.036,s*.118),.003)
    # knee and shoulder guards
    def cap(c,sx,sy,sz,rot=0):
        def f(bm):
            bmesh.ops.create_uvsphere(bm,u_segments=20,v_segments=12,radius=1,matrix=Matrix.Translation(c)@Matrix.Rotation(rot,4,'Y')@Matrix.Diagonal((sx,sy,sz,1)))
        return f
    prim('Knee'+sd,'suit','calf_'+sd,cap((s*.114,-.040,.535),.056,.040,.075))
    prim('KneeTrim'+sd,'metal','calf_'+sd,box((s*.114,-.079,.535),(.018,.010,.086)),.004)
    prim('Bracer'+sd,'suit','lowerarm_'+sd,box((s*.575,.066,1.522),(.115,.060,.020)),.007)
    prim('BracerGlow'+sd,'glow','lowerarm_'+sd,box((s*.575,.066,1.534),(.070,.010,.006)),.002)
prim('Shoulder','suit','upperarm_r',cap((-.245,.066,1.485),.098,.090,.068,.25))
prim('ShoulderTrim','metal','upperarm_r',ring(.064,.074,1.500,.010,.012,.066,-.247),.003)
# plasma pack on the back: two canisters in a frame
prim('PackFrame','suit','spine_03',box((0,.205,1.33),(.215,.075,.25)),.022,3)
prim('PackPlate','trim','spine_03',box((0,.247,1.345),(.105,.018,.165)),.007)
for s in(-1,1):
    prim(f'Can{s}','metal','spine_03',cyl((s*.082,.243,1.315),.034,.034,.225),.007)
    prim(f'CanGlow{s}','glow','spine_03',cyl((s*.082,.243,1.33),.0355,.0355,.05))
    prim(f'PackStrap{s}','leather','spine_03',box((s*.105,-.123,1.37),(.030,.016,.225),(.10,0,0)),.006)
# goggles pushed up on the forehead
def gog(bm):
    ring(.085,.104,1.765,.007,.022,.018,0,0,40,-.018)(bm)
prim('GogStrap','leather','Head',gog,.002)
for s in(-1,1):
    prim(f'GogCup{s}','metal','Head',cyl((s*.036,-.098,1.787),.034,.030,.034,(math.pi/2-.25,0,s*.30)),.004)
    prim(f'GogLens{s}','lens','Head',cyl((s*.041,-.116,1.792),.026,.026,.006,(math.pi/2-.25,0,s*.30)),.002)
# hair
before=set(D.objects)
bpy.ops.import_scene.gltf(filepath=hair+'/Hair_SimpleParted.gltf')
hs=[o for o in D.objects if o not in before]
for o in hs:
    if o.type=='MESH' and not o.name.startswith('Icosphere'):
        mw=o.matrix_world.copy(); o.parent=arm; o.matrix_world=mw
        for md in o.modifiers:
            if md.type=='ARMATURE': md.object=arm
        o.name='Hair'; parts.append(o)
for o in hs:
    if o.name!='Hair': D.objects.remove(o)
for m in D.materials:
    if m.name.startswith('MI_Hair'):   # warm dark brown hair instead of the grey base
        nt=m.node_tree; b=[n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'][0]; inp=b.inputs['Base Color']
        for l in list(inp.links): nt.links.remove(l)
        inp.default_value=(.055,.026,.014,1); b.inputs['Roughness'].default_value=.6
# shrink textures
for im in D.images:
    if im.size[0]>512: im.scale(512,512) if 'Hair' in im.name else im.scale(1024,1024)
# merge everything per material into one skinned mesh with few primitives
bpy.ops.object.select_all(action='DESELECT')
allp=[body,brows,eyes]+parts
for o in allp:
    for uv in list(o.data.uv_layers)[1:]: o.data.uv_layers.remove(uv)
    if o.data.uv_layers: o.data.uv_layers[0].name='UVMap'
    o.select_set(True)
bpy.context.view_layer.objects.active=body; bpy.ops.object.join(); body.name='Hero'
tris=sum(len(p.vertices)-2 for p in body.data.polygons); print('HERO tris',tris,'mats',[m.name for m in body.data.materials])
if prev:
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=False; sc.render.resolution_x=1200; sc.render.resolution_y=800
    w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.45,.55,.7,1)
    l=D.objects.new('s',D.lights.new('s','SUN')); l.data.energy=3; l.rotation_euler=(.8,.3,-.5); bpy.context.collection.objects.link(l)
    cam=D.objects.new('c',D.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera=cam; cam.data.type='ORTHO'; cam.data.ortho_scale=3.4
    arm.data.pose_position='POSE'
    act=[a for a in D.actions if a.name.startswith('Pistol_Idle_Loop')][0]
    arm.animation_data_create(); arm.animation_data.action=act
    if act.slots: arm.animation_data.action_slot=act.slots[0]
    sc.frame_set(5)
    # second view through a linked copy turned around
    c2=body.copy(); c2.parent=None; bpy.context.collection.objects.link(c2)
    dg=bpy.context.evaluated_depsgraph_get(); me=D.meshes.new_from_object(body.evaluated_get(dg)); D.objects.remove(c2)
    for i,a in enumerate((0,2.4,-1.1)):
        o=D.objects.new('v',me); o.matrix_world=Matrix.Translation(((i-1)*1.1,0,0))@Matrix.Rotation(a,4,'Z'); bpy.context.collection.objects.link(o)
    body.hide_render=True
    cam.location=(0,-6,1.35); cam.rotation_euler=(math.radians(86),0,0)
    sc.render.filepath=prev; bpy.ops.render.render(write_still=True)
    for o in [o for o in D.objects if o.name.startswith('v') or o.type in('LIGHT','CAMERA')]: D.objects.remove(o)
    arm.animation_data_clear()
arm.data.pose_position='POSE'; arm.animation_data_create()
for a in D.actions:
    tr=arm.animation_data.nla_tracks.new(); tr.name=a.name; st=tr.strips.new(a.name,int(a.frame_range[0]),a); tr.mute=True
    if a.slots and hasattr(st,'action_slot'): st.action_slot=a.slots[0]
bpy.ops.object.select_all(action='DESELECT'); body.select_set(True); arm.select_set(True)
bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animation_mode='NLA_TRACKS',export_image_format='JPEG',export_jpeg_quality=85,export_optimize_animation_size=True,export_def_bones=False)
