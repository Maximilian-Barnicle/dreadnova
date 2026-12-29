"""Pistol (modelled here), rocks and trees reduced from CC0 Poly Haven scans.
usage: build_props.py <polyhaven-models-nature dir> <outdir>"""
import bpy,bmesh,sys,math,random
from mathutils import Vector,Matrix,Euler
src,out=sys.argv[1:3]; D=bpy.data; random.seed(11)
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def lin(c): return [(x/255/12.92 if x/255<.04045 else ((x/255+.055)/1.055)**2.4) for x in c]
def mat(name,col,rough,metal=0,emit=0):
    m=D.materials.new(name); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; c=lin(col)
    b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=metal
    if emit: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=emit
    return m
def export(name,**k):
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(filepath=f'{out}/{name}.glb',use_selection=True,export_animations=False,export_image_format=k.get('fmt','JPEG'),export_jpeg_quality=82)
def render(path,cam_loc,rot,scale,res,samples=48,transparent=False,world=(1,1,1),strength=1.0,sun=0):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=samples; sc.cycles.use_denoising=False
    sc.render.film_transparent=transparent; sc.render.resolution_x,sc.render.resolution_y=res; sc.view_settings.view_transform='Standard'
    w=D.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=w.node_tree.nodes['Background']; bg.inputs[0].default_value=(*world,1); bg.inputs[1].default_value=strength
    c=D.objects.new('cam',D.cameras.new('cam')); bpy.context.collection.objects.link(c); c.location=cam_loc; c.rotation_euler=rot; c.data.type='ORTHO'; c.data.ortho_scale=scale; sc.camera=c
    L=None
    if sun: L=D.objects.new('sun',D.lights.new('sun','SUN')); L.data.energy=sun; L.rotation_euler=(.7,.5,0); bpy.context.collection.objects.link(L)
    sc.render.filepath=path; bpy.ops.render.render(write_still=True); D.objects.remove(c)
    if L: D.objects.remove(L)

# ---------------------------------------------------------------- pistol
reset()
M=dict(gun=mat('gun',(58,62,66),.38,.85),steel=mat('steel',(168,166,158),.28,.95),grip=mat('grip',(92,52,30),.62),brass=mat('brass',(176,126,62),.32,.9),plasma=mat('plasma',(255,150,84),.3,0,6),dark=mat('dark',(20,22,25),.6,.3))
def add(m,build,bev=.0015,seg=2):
    me=D.meshes.new(m); bm=bmesh.new(); build(bm)
    if bev:
        e=[x for x in bm.edges if x.is_manifold and x.calc_face_angle(0)>.5]
        bmesh.ops.bevel(bm,geom=e,offset=bev,segments=seg,affect='EDGES',profile=.6,clamp_overlap=True)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=.6)
    me.materials.append(M[m]); o=D.objects.new(m,me); bpy.context.collection.objects.link(o); return o
def prof(pts,w,x=0):   # side silhouette (y forward, z up) pushed out sideways
    def f(bm):
        a=[bm.verts.new((x-w/2,y,z)) for y,z in pts]; b=[bm.verts.new((x+w/2,y,z)) for y,z in pts]; n=len(pts)
        bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(n): bm.faces.new((a[i],b[i],b[(i+1)%n],a[(i+1)%n]))
    return f
def lathe(pts,z,n=24,x=0,cap=True):  # (y, radius) turned around the barrel axis
    def f(bm):
        R=[[bm.verts.new((x+r*math.cos(2*math.pi*i/n),y,z+r*math.sin(2*math.pi*i/n))) for i in range(n)] for y,r in pts]
        for j in range(len(R)-1):
            for i in range(n): bm.faces.new((R[j][i],R[j][(i+1)%n],R[j+1][(i+1)%n],R[j+1][i]))
        if cap: bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    return f
Z=.062
add('grip',prof([(-.012,.030),(.028,.028),(.022,-.004),(.010,-.040),(.004,-.078),(-.004,-.092),(-.046,-.088),(-.044,-.066),(-.034,-.030),(-.030,.006),(-.040,.026)],.030),.007,3)
add('brass',prof([(-.046,-.088),(-.003,-.092),(-.005,-.099),(-.047,-.096)],.033),.002)
add('gun',prof([(-.048,.030),(.034,.026),(.040,.034),(.040,.044),(.128,.044),(.134,.050),(.134,.098),(-.004,.098),(-.036,.090),(-.054,.066)],.026),.004,2)       # frame
add('gun',prof([(.128,.036),(.250,.044),(.262,.054),(.262,.078),(.128,.080)],.030),.005,2)                                                                        # barrel shroud
add('steel',prof([(-.004,.096),(.262,.090),(.262,.082),(.240,.076),(.120,.078),(-.004,.080)],.018),.002)                                                          # top rib
for i in range(5): add('dark',prof([(.150+i*.020,.050),(.160+i*.020,.050),(.166+i*.020,.072),(.156+i*.020,.072)],.0325),0)                                       # cooling slots
add('steel',lathe([(.255,.013),(.276,.013),(.280,.016),(.292,.016),(.294,.0145),(.294,.009),(.268,.009)],Z+.004),.0008)                                             # muzzle
add('plasma',lathe([(.262,.0085),(.272,.0085)],Z+.004,16),0)
add('steel',lathe([(.044,.020),(.048,.0265),(.060,.0265),(.062,.0245)],Z+.006),.0008); add('steel',lathe([(.106,.0245),(.108,.0265),(.120,.0265),(.124,.020)],Z+.006),.0008)
add('plasma',lathe([(.060,.0205),(.108,.0205)],Z+.006),0)                                                                                                          # plasma cylinder
for i in range(6):
    a=i*math.pi/3
    def rod(bm,a=a): bmesh.ops.create_cone(bm,cap_ends=True,segments=8,radius1=.0042,radius2=.0042,depth=.05,matrix=Matrix.Translation((math.cos(a)*.0232,.084,Z+.006+math.sin(a)*.0232))@Euler((math.pi/2,0,0)).to_matrix().to_4x4())
    add('brass',rod,0)
def guard(bm):
    n=14; R=[]
    for i in range(n+1):
        a=math.pi*(1.0+i/n); c=(.064+math.cos(a)*.030,.043+math.sin(a)*.036)
        R.append([bm.verts.new((x,c[0]+math.cos(a)*r,c[1]+math.sin(a)*r)) for x,r in((-.005,0),(.005,0),(.005,.0045),(-.005,.0045))])
    for i in range(n):
        for j in range(4): bm.faces.new((R[i][j],R[i][(j+1)%4],R[i+1][(j+1)%4],R[i+1][j]))
add('steel',guard,.001); add('brass',prof([(.056,.046),(.066,.046),(.062,.026),(.055,.017),(.053,.022)],.007),.0015)
add('steel',prof([(-.034,.088),(-.020,.094),(-.034,.116),(-.050,.120),(-.052,.113),(-.044,.106)],.011),.002)  # hammer
add('brass',prof([(.244,.090),(.258,.090),(.256,.102),(.250,.102)],.004),.0008)
for s in(-1,1): add('dark',prof([(.000,.096),(.012,.096),(.012,.104),(.000,.104)],.004,s*.006),.0008)
for s in(-1,1):
    def screw(bm,s=s): bmesh.ops.create_cone(bm,cap_ends=True,segments=14,radius1=.0055,radius2=.0055,depth=.004,matrix=Matrix.Translation((s*.0135,.012,.046))@Euler((0,math.pi/2,0)).to_matrix().to_4x4())
    add('brass',screw,.0006)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]; bpy.ops.object.join()
o=bpy.context.object; o.name='Pistol'; print('PISTOL tris',sum(len(p.vertices)-2 for p in o.data.polygons))
export('pistol')
render(out+'/pistol_preview.png',(3,.10,.02),(math.pi/2,0,math.pi/2),.46,(1000,560),32,False,(.55,.62,.7),1,3)

# ---------------------------------------------------------------- rocks
import os
for name,tris in(('boulder_01',1500),('coast_rocks_05',2600),('coastal_cliff_02',4200)):
    reset(); bpy.ops.import_scene.gltf(filepath=f'{src}/{name}/1k/{name}_1k.gltf')
    o=[x for x in D.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=o; o.select_set(True)
    bm=bmesh.new(); bm.from_mesh(o.data); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0005); bm.to_mesh(o.data); bm.free()
    n=sum(len(p.vertices)-2 for p in o.data.polygons); md=o.modifiers.new('d','DECIMATE'); md.ratio=tris/n; bpy.ops.object.modifier_apply(modifier='d')
    for p in o.data.polygons: p.use_smooth=True
    print('ROCK',name,n,'->',len(o.data.polygons),[round(x,2) for x in o.dimensions],[i.name for i in D.images])
    for im in D.images:
        if im.size[0]>512: im.scale(512 if 'arm' in im.name else 1024,512 if 'arm' in im.name else 1024)
    export(name)

# ---------------------------------------------------------------- fir branch card
reset(); bpy.ops.import_scene.gltf(filepath=f'{src}/fir_sapling_medium/1k/fir_sapling_medium_1k.gltf')
os_=[x for x in D.objects if x.type=='MESH']; keep=os_[1]
for x in os_:
    if x!=keep: D.objects.remove(x)
keep.location=(0,0,0); bpy.context.view_layer.update(); bb=[keep.matrix_world@Vector(c) for c in keep.bound_box]
x0,x1=min(b.x for b in bb),max(b.x for b in bb); z0,z1=min(b.z for b in bb),max(b.z for b in bb); print('FIR',x0,x1,z0,z1)
h=z1-z0
render(out+'/fir_branch.png',((x0+x1)/2,-9,(z0+z1)/2),(math.pi/2,0,0),h,(512,1024),40,True,(1,1,1),1.6)
