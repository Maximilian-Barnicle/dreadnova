"""The hero's plasma pistol: an own design, all modelled here. y = barrel, z = up, grip at the origin, muzzle at y .30, z .066.
usage: build_pistol.py out.glb [preview.png]"""
import bpy,bmesh,sys,math
from mathutils import Vector,Matrix,Euler
out=sys.argv[1]; prev=sys.argv[2] if len(sys.argv)>2 else None; bpy.ops.wm.read_factory_settings(use_empty=True); D=bpy.data
def mat(n,c,r,m=0,e=0):
    x=D.materials.new(n); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=e
    return x
M=dict(gun=mat('gun',(.028,.032,.040),.42,.85),steel=mat('steel',(.36,.38,.41),.30,.95),shell=mat('shell',(.21,.235,.27),.38,.85),grip=mat('grip',(.014,.015,.018),.72),brass=mat('brass',(.46,.20,.085),.28,.95),plasma=mat('plasma',(1,.26,.06),.3,0,7),dark=mat('dark',(.007,.008,.010),.6,.3))
def add(m,build,bev=.0014,seg=2,ang=.45):
    bm=bmesh.new(); build(bm)
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if bev: bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0)>ang],offset=bev,segments=seg,affect='EDGES',profile=.6,clamp_overlap=True)
    me=D.meshes.new(m); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=.62); me.materials.append(M[m]); o=D.objects.new(m,me); bpy.context.collection.objects.link(o)
def prof(pts,w,x=0,taper=0):     # side view outline pushed out sideways; taper narrows the top
    zs=[z for _,z in pts]; lo,hi=min(zs),max(zs); W=lambda z:w/2*(1-taper*(z-lo)/(hi-lo+1e-9))
    def f(bm):
        a=[bm.verts.new((x-W(z),y,z)) for y,z in pts]; b=[bm.verts.new((x+W(z),y,z)) for y,z in pts]; n=len(pts); bm.faces.new(a); bm.faces.new(b[::-1])
        for i in range(n): bm.faces.new((a[i],b[i],b[(i+1)%n],a[(i+1)%n]))
    return f
def plate(pts,x0,x1): return prof(pts,abs(x1-x0),(x0+x1)/2)
def lathe(pts,z,n=24,x=0,rot=0):
    def f(bm):
        R=[[bm.verts.new((x+r*math.cos(rot+2*math.pi*i/n),y,z+r*math.sin(rot+2*math.pi*i/n))) for i in range(n)] for y,r in pts]
        for j in range(len(R)-1):
            for i in range(n): bm.faces.new((R[j][i],R[j][(i+1)%n],R[j+1][(i+1)%n],R[j+1][i]))
        bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    return f
def rod(p,q,r,n=10): p,q=Vector(p),Vector(q); d=q-p; return lambda bm:bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=d.length,matrix=Matrix.Translation((p+q)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4())
B=.070                              # height of the barrel axis
# grip: rubber core, side shells with grooves, steel strap, magazine foot with a light
add('grip',prof([(-.014,.034),(.026,.032),(.020,.000),(.009,-.038),(.003,-.080),(-.045,-.076),(-.043,-.055),(-.034,-.022),(-.031,.008),(-.042,.028)],.029),.006,3)
for s in(-1,1):
    add('gun',plate([(-.026,.022),(.014,.022),(.009,-.004),(-.001,-.036),(-.006,-.066),(-.036,-.063),(-.030,-.030),(-.023,.004)],s*.0135,s*.0172),.0012)
    for k in range(6): add('dark',plate([(-.024-.0015*k,.010-k*.012),(.006-.002*k,.012-k*.012),(.005-.002*k,.0085-k*.012),(-.025-.0015*k,.0065-k*.012)],s*.0165,s*.0179),0)
add('shell',prof([(-.047,-.076),(.005,-.081),(.008,-.090),(.004,-.099),(-.046,-.094),(-.052,-.085)],.034),.0025); add('plasma',prof([(-.036,-.0865),(-.004,-.0895),(-.004,-.0915),(-.036,-.0885)],.0348),0)
add('steel',prof([(-.0425,.028),(-.036,.026),(-.0275,.006),(-.032,-.022),(-.041,-.052),(-.0455,-.050),(-.0385,-.020),(-.0365,.004)],.012),.0015)
# frame under the barrel and a sharp trigger guard
add('gun',prof([(-.050,.030),(.030,.028),(.040,.036),(.170,.036),(.186,.046),(.186,.056),(-.058,.056),(-.060,.040)],.030),.0022,2)
add('gun',prof([(.026,.034),(.024,.004),(.030,-.004),(.066,-.004),(.078,.006),(.082,.034),(.075,.034),(.072,.010),(.063,.003),(.034,.003),(.031,.010),(.033,.034)],.011),.0014); add('brass',prof([(.048,.034),(.057,.034),(.055,.020),(.049,.010),(.045,.011),(.048,.021)],.007),.001)
# rear body: a closed block whose back carries the heat gauge the player always sees
add('shell',prof([(-.066,.050),(-.058,.044),(.024,.044),(.034,.054),(.034,.092),(.020,.104),(-.052,.104),(-.070,.088)],.040,taper=.28),.003,2)
add('gun',prof([(-.058,.098),(.030,.098),(.040,.090),(.150,.090),(.158,.096),(.150,.106),(.040,.108),(.030,.113),(-.044,.113),(-.056,.107)],.024,taper=.25),.002)      # top spine
add('dark',prof([(-.0705,.054),(-.066,.0535),(-.0665,.083),(-.0712,.0838)],.025),0)
for k in range(5): add('plasma',prof([(-.0716,.0565+k*.0054),(-.0690,.0565+k*.0054),(-.0690,.0598+k*.0054),(-.0716,.0598+k*.0054)],.019-.0022*abs(k-0)*.6),0)
for s in(-1,1):
    add('gun',plate([(-.050,.052),(.012,.052),(.020,.060),(.020,.078),(.008,.086),(-.046,.086),(-.056,.076),(-.056,.060)],s*.0165,s*.0215),.0015)
    for k in range(4): add('dark',plate([(-.040+k*.012,.058),(-.034+k*.012,.058),(-.028+k*.012,.080),(-.034+k*.012,.080)],s*.0205,s*.0222),0)
    add('steel',rod((s*.0185,.010,.069),(s*.0235,.010,.069),.0055,12),.0008); add('brass',rod((s*.0225,.010,.069),(s*.0242,.010,.069),.0028,6),0)
# open plasma chamber, held by three copper cage rings and four rods
add('plasma',lathe([(.034,.0135),(.040,.0155),(.106,.0155),(.112,.0135)],B,20),0)
for y in(.046,.071,.096): add('brass',lathe([(y-.0035,.0158),(y-.0035,.0205),(y+.0035,.0205),(y+.0035,.0158)],B,24),.0007)
for a in(.6,math.pi-.6,math.pi+.6,-.6): add('steel',rod((math.cos(a)*.0195,.030,B+math.sin(a)*.0195),(math.cos(a)*.0195,.120,B+math.sin(a)*.0195),.0022,8),0)
add('shell',lathe([(.026,.020),(.030,.0235),(.038,.0235),(.040,.020)],B,8,rot=math.pi/8),.001); add('shell',lathe([(.106,.020),(.110,.0245),(.124,.0245),(.130,.021)],B,8,rot=math.pi/8),.001)
# twin rails with the hot channel between them
add('gun',lathe([(.124,.0125),(.262,.0125)],B,12),.0006); add('plasma',lathe([(.134,.0132),(.140,.0132)],B,16),0)
for s in(-1,1):
    add('shell',plate([(.128,B-.012),(.134,B-.017),(.244,B-.014),(.268,B-.008),(.268,B+.008),(.244,B+.014),(.134,B+.017),(.128,B+.012)],s*.0115,s*.0185),.0018)
    for k in range(5): add('plasma',plate([(.150+k*.018,B-.0055),(.160+k*.018,B-.0055),(.164+k*.018,B+.0055),(.154+k*.018,B+.0055)],s*.0176,s*.0189),0)
    add('dark',plate([(.142,B-.0085),(.246,B-.0085),(.246,B+.0085),(.142,B+.0085)],s*.0172,s*.0187),0)
add('gun',prof([(.126,.050),(.232,.052),(.250,.058),(.250,.062),(.126,.062)],.020),.0016); add('gun',prof([(.126,.080),(.246,.080),(.258,.084),(.236,.092),(.126,.095)],.016),.0016)
# muzzle: eight sided brake with cooling cuts
add('steel',lathe([(.256,.0165),(.262,.0205),(.284,.0205),(.292,.0175),(.300,.0165),(.300,.0100),(.276,.0092)],B,8,rot=math.pi/8),.0010)
for i in range(4):
    a=i*math.pi/2; c=Vector((math.cos(a)*.0190,.274,B+math.sin(a)*.0190)); add('dark',lambda bm,c=c,a=a:bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation(c)@Euler((0,-a,0)).to_matrix().to_4x4()@Matrix.Diagonal((.0022,.012,.0075,1))),0)
add('plasma',lathe([(.280,.0088),(.286,.0088)],B,16),0)
# sights: two posts at the back, a lit blade in front
for s in(-1,1): add('gun',prof([(-.050,.111),(-.036,.111),(-.038,.1205),(-.048,.1205)],.0045,s*.0075),.0008); add('plasma',prof([(-.0506,.1150),(-.0490,.1150),(-.0487,.1180),(-.0497,.1180)],.0022,s*.0075),0)
add('gun',prof([(.226,.090),(.246,.088),(.243,.103),(.236,.103)],.004),.0008); add('plasma',prof([(.2345,.0985),(.2365,.0985),(.2375,.1025),(.2358,.1025)],.0024),0)
for y,z in((-.020,.040),(.110,.043),(.160,.043)):
    for s in(-1,1): add('steel',rod((s*.0145,y,z),(s*.0160,y,z),.0032,6),0)
# a cable of copper along the left side
def cable(bm):
    P=[Vector(p) for p in((-.017,-.030,.050),(-.024,.000,.043),(-.0245,.060,.044),(-.0215,.112,.050),(-.018,.128,.058))]; n=8; R=[]
    Q=[]; 
    for i in range(len(P)-1):
        a,b,c,d=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
        for k in range(6): t=k/6; Q.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    for i,p in enumerate(Q): d=(Q[min(len(Q)-1,i+1)]-Q[max(0,i-1)]).normalized(); u=d.orthogonal().normalized(); v=d.cross(u); R.append([bm.verts.new(p+(u*math.cos(j/n*6.283)+v*math.sin(j/n*6.283))*.0026) for j in range(n)])
    for i in range(len(R)-1):
        for j in range(n): bm.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j]))
add('brass',cable,0)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]; bpy.ops.object.join(); o=bpy.context.object; o.name='Pistol'; o.data.transform(Matrix.Translation((0,0,-.004)))
# contact shadows baked into the corners
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=48; w=D.worlds.new('w'); sc.world=w; w.light_settings.distance=.03; a=o.data.color_attributes.new('Col','BYTE_COLOR','CORNER'); o.data.color_attributes.active_color=a; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
print('PISTOL tris',sum(len(p.vertices)-2 for p in o.data.polygons)); bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_texcoords=False)
if prev:
    for m in M.values():
        t=m.node_tree; b=t.nodes['Principled BSDF']; v=t.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=b.inputs['Base Color'].default_value; t.links.new(v.outputs[0],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.6,.75,1); L=D.objects.new('s',D.lights.new('s','SUN')); L.data.energy=4; L.rotation_euler=(.6,.5,.3); sc.collection.objects.link(L); c=D.objects.new('c',D.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=55; sc.cycles.samples=40; sc.cycles.use_denoising=True; sc.render.resolution_x=900; sc.render.resolution_y=560; sc.view_settings.view_transform='AgX'
    for i,p in enumerate(((.62,.0,.22),(.16,-.42,.26))):
        c.location=p; c.rotation_euler=(Vector((0,.10,.03))-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=prev.replace('.png',f'{i}.png'); bpy.ops.render.render(write_still=True)
