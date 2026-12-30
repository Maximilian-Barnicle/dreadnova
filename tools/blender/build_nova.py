"""One of the Twin Novas: no gun at all, but claws of dark metal that float around a small caged star in front of his fist. All modelled here.
y = where it shoots, z = up, the middle of his fist at the origin, the star at y .185. Every moving part is an object of its own:
mount (on the back of his hand), ring and claw (turn around y, the claw folds at its foot), hoop1 and hoop2 (turn around the star).
usage: build_nova.py out.glb [preview.png or -] [low], low = for phones"""
import bpy,bmesh,sys,math
from mathutils import Vector,Matrix
out=sys.argv[1]; prev=sys.argv[2] if len(sys.argv)>2 and sys.argv[2]!='-' else None; LOW='low' in sys.argv; bpy.ops.wm.read_factory_settings(use_empty=True); D=bpy.data
STAR=.185; FOOT=(.088,.086)          # where a claw is held: y, distance from the axis
def mat(n,c,r,m=0,e=0):
    x=D.materials.new(n); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=e
    return x
M=dict(gun=mat('gun',(.016,.024,.042),.34,.92),shell=mat('shell',(.115,.165,.245),.30,.90),edge=mat('edge',(.50,.60,.72),.20,1),liquid=mat('liquid',(.018,.115,.46),.10,.95),plasma=mat('plasma',(.10,.55,1),.3,0,5),dark=mat('dark',(.005,.007,.011),.6,.3))
PART={}
def add(part,m,build,bev=.0012,seg=2,ang=.45,sharp=.6):
    bm=bmesh.new(); build(bm); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-6); bmesh.ops.recalc_face_normals(bm,faces=bm.faces)
    if LOW: seg=1
    if bev and not(LOW and bev<.0011): bmesh.ops.bevel(bm,geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0)>ang],offset=bev,segments=seg,affect='EDGES',profile=.6,clamp_overlap=True)
    me=D.meshes.new(part); bm.to_mesh(me); bm.free()
    for p in me.polygons: p.use_smooth=True
    me.set_sharp_from_angle(angle=sharp); me.materials.append(M[m]); o=D.objects.new(part,me); bpy.context.collection.objects.link(o); PART.setdefault(part,[]).append(o)
def spline(P,n):
    Q=[]
    for i in range(len(P)-1):
        a,b,c,d=(Vector(P[k]) for k in (max(0,i-1),i,i+1,min(len(P)-1,i+2)))
        for k in range(n): t=k/n; Q.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t*t+(3*b-a-3*c+d)*t**3))
    return Q+[Vector(P[-1])]
def loft(rows):
    """rows of points, one ring after the other, closed at both ends"""
    def f(bm):
        R=[[bm.verts.new(p) for p in r] for r in rows]; n=len(R[0])
        for i in range(len(R)-1):
            for j in range(n): bm.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j]))
        bm.faces.new(R[0]); bm.faces.new(R[-1][::-1])
    return f
def arc(r0,r1,y0,y1,a0,a1,n):
    """a piece of a ring around y"""
    n=max(2,n//2) if LOW else n
    return loft([[(r*math.cos(a),y,r*math.sin(a)) for r,y in ((r0,y0),(r1,y0),(r1,y1),(r0,y1))] for a in (a0+(a1-a0)*i/n for i in range(n+1))])
def hoop(r,w,h,n,at=0):
    """a thin ring around the star, lying in the plane across y: w wide, h along y"""
    n=n*3//5 if LOW else n
    def f(bm):
        S=[(-w/2,-h/2),(0,-h/2-w*.18),(w/2,-h/2),(w/2,h/2),(0,h/2+w*.18),(-w/2,h/2)]; R=[[bm.verts.new(((r+s)*math.cos(a),at+t,(r+s)*math.sin(a))) for s,t in S] for a in (2*math.pi*i/n for i in range(n))]
        for i in range(n):
            for j in range(6): bm.faces.new((R[i][j],R[i][(j+1)%6],R[(i+1)%n][(j+1)%6],R[(i+1)%n][j]))
    return f
def box(c,s,m=None): return lambda bm:bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Translation(c)@(m or Matrix.Identity(4))@Matrix.Diagonal((*s,1)))
def rod(p,q,r,n=12): n=8 if LOW else n; p,q=Vector(p),Vector(q); d=q-p; return lambda bm:bmesh.ops.create_cone(bm,cap_ends=True,segments=n,radius1=r,radius2=r,depth=d.length,matrix=Matrix.Translation((p+q)/2)@d.to_track_quat('Z','Y').to_matrix().to_4x4())

# ---- a claw: stands at the top (z), x is across. It swings out like a talon and comes back to a point in front of the star
Y0,R0=FOOT; path=[(Y0-.012,R0-.002),(Y0+.022,R0+.016),(Y0+.072,R0+.028),(Y0+.128,R0+.020),(Y0+.182,R0-.010),(Y0+.226,R0-.046),(Y0+.252,R0-.072)]
C=[Vector((p[0],p[1])) for p in spline([(*p,0) for p in path],2 if LOW else 4)]; L=len(C)-1
def frame(i): d=(C[min(L,i+1)]-C[max(0,i-1)]).normalized(); return C[i],Vector((-d.y,d.x))     # place, and outwards
def W(t): return .0200*(1-t)**.62+.0009+.0062*math.exp(-((t-.30)/.17)**2)      # half width
def H(t): return .0078*(1-t)**.55+.0010                                            # half height
def blade(t0,t1,ws,lift,h0,h1,point=True):
    rows=[]
    for i in range(L+1):
        t=i/L
        if t<t0-1e-6 or t>t1+1e-6: continue
        p,o=frame(i); k=(t-t0)/(t1-t0); e=min(1,(1-k)*5+.12) if not point else 1; w=W(t)*ws*e; a=H(t)*lift
        S=[(-w,a*.10+H(t)*h0*.5),(-w*.52,a+H(t)*h1),(0,a+H(t)*h1*1.28),(w*.52,a+H(t)*h1),(w,a*.10+H(t)*h0*.5),(w*.62,-H(t)*h0),(0,-H(t)*h0*1.5),(-w*.62,-H(t)*h0)]
        rows.append([(x,p.x+o.x*z,p.y+o.y*z) for x,z in S])
    return loft(rows)
add('claw','gun',blade(0,1,1,0,1,1),.0007,1,.5)
add('claw','shell',blade(.04,.60,.78,1.0,-.75,.62,False),.0011,2,.5)                  # armour that floats a little above the blade
add('claw','plasma',blade(.06,.62,.50,.42,-.2,.58,False),0)                            # light in the gap between both
for s in(-1,1):
    rows=[]                                                                             # bright cutting edges
    for i in range(L+1):
        t=i/L
        if t<.30: continue
        p,o=frame(i); w=W(t); q=.0016*(1-t)+.0004; rows.append([(s*(w+q*1.5),p.x,p.y),(s*(w-q),p.x+o.x*q*1.2,p.y+o.y*q*1.2),(s*(w-q*2.4),p.x,p.y),(s*(w-q),p.x-o.x*q*1.2,p.y-o.y*q*1.2)])
    add('claw','edge',loft(rows),0)
rows=[]                                                                                 # the hot line on the side of the star
for i in range(L+1):
    t=i/L
    if t<.14 or t>.93: continue
    p,o=frame(i); w=.0034*(1-t)**.4+.0006; z=-H(t)*1.42; rows.append([(-w,p.x+o.x*z,p.y+o.y*z),(w,p.x+o.x*z,p.y+o.y*z),(w*.6,p.x+o.x*(z-.0016),p.y+o.y*(z-.0016)),(-w*.6,p.x+o.x*(z-.0016),p.y+o.y*(z-.0016))])
add('claw','plasma',loft(rows),0)
for k in range(3):                                                                      # cooling cuts across the armour
    i=round(L*(.20+k*.105)); p,o=frame(i); t=i/L; d=Vector((o.y,-o.x)); z=H(t)*1.72; m=Matrix(((1,0,0,0),(0,d.x,o.x,0),(0,d.y,o.y,0),(0,0,0,1))); add('claw','dark',box((0,p.x+o.x*z,p.y+o.y*z),(W(t)*.95,.0034,.0036),m),0)
add('claw','edge',rod((-.0205,Y0,R0),(.0205,Y0,R0),.0072,16),.0010); add('claw','plasma',rod((-.0216,Y0,R0),(.0216,Y0,R0),.0038,12),0)
add('claw','gun',box((0,Y0-.004,R0),(.022,.022,.018)),.0022,2)

# ---- the ring that carries the claws: three heavy pieces between them, light on the outside and on the back, which he always sees
for k in range(3):
    a=math.pi/2+math.pi/3+k*2*math.pi/3; w=.70
    add('ring','gun',arc(.0790,.0930,.0720,.0980,a-w,a+w,14),.0022,2); add('ring','shell',arc(.0880,.0962,.0755,.0945,a-w*.80,a+w*.80,12),.0016,2); add('ring','plasma',arc(.0945,.0970,.0832,.0868,a-w*.66,a+w*.66,12),0)
    add('ring','plasma',arc(.0838,.0872,.0708,.0735,a-w*.72,a+w*.72,12),0)
    for s in(-1,1): add('ring','edge',arc(.0775,.0950,.0735,.0965,a+s*(w-.055)-.030,a+s*(w-.055)+.030,2),.0012,1)
    for q in range(5): b=a+(q-2)*.17; add('ring','dark',arc(.0960,.0966,.0895,.0925,b-.045,b+.045,2),0)
add('ring','liquid',hoop(.0770,.0062,.0062,42,.0850),0)                                      # Nuvok's own metal runs through it

# ---- two hoops around the star
for n,r in(('hoop1',.0640),('hoop2',.0510)):
    add(n,'edge' if n=='hoop1' else 'liquid',hoop(r,.0042,.0050,40),0); add(n,'plasma',hoop(r-.0023,.0010,.0022,40),0)
    for k in range(4 if n=='hoop1' else 3): a=k*2*math.pi/(4 if n=='hoop1' else 3); add(n,'gun',arc(r-.0050,r+.0058,-.0058,.0058,a-.13,a+.13,3),.0010,1)

# ---- the mount on the back of his hand
def plate(x0,x1,y0,y1,z0,z1,c=.012):
    return loft([[(sx*(w-c*(1-e)),y,z) for sx,z in ((-1,z0),(1,z0),(.72,z1),(-.72,z1))] for y,w,e in ((y0,x0,0),(y0+c,x0,1),(y1-c,x1,1),(y1,x1,0))])
add('mount','gun',plate(.030,.036,-.060,.066,.040,.052),.0022,2); add('mount','shell',plate(.021,.027,-.050,.058,.051,.0585),.0018,2); add('mount','plasma',box((0,.004,.0592),(.0052,.078,.0016)),0)
for s in(-1,1): add('mount','edge',rod((s*.0265,.030,.0500),(s*.0265,.074,.0560),.0036,8),.0006); add('mount','dark',box((s*.0195,-.012,.0580),(.0055,.030,.0016)),0)
for s in(-1,1):                                                                         # two arms around the fist
    P=[Vector(p) for p in spline([(s*.030,.052,.048),(s*.056,.060,.034),(s*.068,.066,.006),(s*.060,.070,-.030)],2 if LOW else 4)]; rows=[]
    for i,p in enumerate(P):
        d=(P[min(len(P)-1,i+1)]-P[max(0,i-1)]).normalized(); u=Vector((0,1,0)); v=d.cross(u).normalized(); w=.0062-.0030*i/(len(P)-1); rows.append([p+u*a*w*1.7+v*b*w for a,b in ((-1,-.5),(-.5,-1),(.5,-1),(1,-.5),(1,.5),(.5,1),(-.5,1),(-1,.5))])
    add('mount','shell',loft(rows),.0006,1)

# ---- one object for every part, shadows in the corners baked into its points
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=64; w=D.worlds.new('w'); sc.world=w; w.light_settings.distance=.03; tris=0; done=[]
for n,L_ in PART.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in L_: o.select_set(True)
    bpy.context.view_layer.objects.active=L_[0]; bpy.ops.object.join(); o=bpy.context.object; o.name=n; done.append(o)
for o in done:
    for p in done: p.hide_render=p is not o
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o; a=o.data.color_attributes.new('Col','BYTE_COLOR','CORNER'); o.data.color_attributes.active_color=a; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS'); t=sum(len(p.vertices)-2 for p in o.data.polygons); tris+=t; print(o.name,t)
for o in done: o.hide_render=False; o.select_set(True)
print('NOVA tris',tris,'in the game',tris+2*next(sum(len(p.vertices)-2 for p in o.data.polygons) for o in done if o.name=='claw')); bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_texcoords=False)
if prev:
    claw=next(o for o in done if o.name=='claw')
    for k in(1,2): c=claw.copy(); c.rotation_euler=(0,k*2*math.pi/3,0); sc.collection.objects.link(c)
    for n,e in(('hoop1',(.5,0,.9)),('hoop2',(1.2,0,-.4))): o=next(o for o in done if o.name==n); o.location=(0,STAR,0); o.rotation_euler=e
    for m in list(M.values()):
        t=m.node_tree; b=t.nodes['Principled BSDF']; v=t.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=b.inputs['Base Color'].default_value; t.links.new(v.outputs[0],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    s=D.meshes.new('star'); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=4,radius=.027,matrix=Matrix.Translation((0,STAR,0))); bm.to_mesh(s); bm.free(); x=mat('st',(.55,.85,1),.5,0,16); s.materials.append(x); sc.collection.objects.link(D.objects.new('star',s)); l=D.objects.new('p',D.lights.new('p','POINT')); l.data.energy=.9; l.data.color=(.25,.65,1); l.data.shadow_soft_size=.03; l.location=(0,STAR,0); sc.collection.objects.link(l)
    f=D.meshes.new('fist'); bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1,matrix=Matrix.Diagonal((.085,.085,.075,1))); bmesh.ops.bevel(bm,geom=bm.edges[:],offset=.022,segments=4,affect='EDGES'); bmesh.ops.create_cone(bm,segments=20,cap_ends=True,radius1=.040,radius2=.034,depth=.2,matrix=Matrix.Translation((0,-.13,-.004))@Matrix.Rotation(-math.pi/2,4,'X')); bm.to_mesh(f); bm.free(); f.materials.append(mat('fi',(.02,.05,.16),.3,.6)); sc.collection.objects.link(D.objects.new('fist',f))
    w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.42,.52,.68,1); w.node_tree.nodes['Background'].inputs[1].default_value=.9; L2=D.objects.new('s',D.lights.new('s','SUN')); L2.data.energy=3.5; L2.rotation_euler=(.6,.5,.3); sc.collection.objects.link(L2); c=D.objects.new('c',D.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=50; sc.cycles.samples=40; sc.cycles.use_denoising=True; sc.render.resolution_x=760; sc.render.resolution_y=560; sc.view_settings.view_transform='AgX'
    for i,p in enumerate(((.55,-.05,.24),(.10,-.46,.20),(.40,.62,.16))):
        c.location=p; c.rotation_euler=(Vector((0,.12,.0))-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=prev.replace('.png',f'{i}.png'); bpy.ops.render.render(write_still=True)
