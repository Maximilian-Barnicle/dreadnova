"""The broken shell the buddy fell from the sky in: six armoured petals burst open around an empty cradle. z = up, metres, ground at 0.
usage: build_pod.py out.glb [preview.png]"""
import bpy,bmesh,sys,math
from mathutils import Vector,Matrix,Euler
out=sys.argv[1]; prev=sys.argv[2] if len(sys.argv)>2 else None; bpy.ops.wm.read_factory_settings(use_empty=True); D=bpy.data
def mat(n,c,r,m=0,e=0):
    x=D.materials.new(n); x.use_nodes=True; b=x.node_tree.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(*c,1); b.inputs['Roughness'].default_value=r; b.inputs['Metallic'].default_value=m
    if e: b.inputs['Emission Color'].default_value=(*c,1); b.inputs['Emission Strength'].default_value=e
    return x
M=dict(shell=mat('shell',(.105,.12,.145),.36,.9),gun=mat('gun',(.030,.034,.042),.45,.85),steel=mat('steel',(.34,.36,.39),.32,.95),dark=mat('dark',(.008,.009,.012),.7,.2),glow=mat('glow',(.05,.55,1),.3,0,6),burnt=mat('burnt',(.05,.040,.034),.85,.3),earth=mat('earth',(.050,.036,.024),.95))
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
import random
random.seed(9)
"""egg: s 0 (bottom) .. 1 (top); angle a around z"""
H=3.1
def eggr(s): return 1.18*math.sin(math.pi*min(1,max(0,s))**.86)**.80
def eggz(s): return H*(.5-.5*math.cos(math.pi*s))
def egg(s,a,off=0):
    e=.002; dr=(eggr(s+e)-eggr(s-e)); dz=(eggz(s+e)-eggz(s-e)); l=math.hypot(dr,dz); r=eggr(s)+dz/l*off; z=eggz(s)-dr/l*off; return Vector((r*math.cos(a),r*math.sin(a),z))
def scale(s0,s1,a0,a1,o0,o1,T,n=5,m=7,jag=0):          # a curved plate between two shells; jag: torn upper edge
    J=[random.uniform(0,jag) for _ in range(m+1)]
    def f(bm):
        g=[[[bm.verts.new(T@egg(s0+(s1-J[j]-s0)*i/n,a0+(a1-a0)*j/m,o)) for j in range(m+1)] for i in range(n+1)] for o in(o0,o1)]
        for k in(0,1):
            for i in range(n):
                for j in range(m):
                    q=(g[k][i][j],g[k][i][j+1],g[k][i+1][j+1],g[k][i+1][j]); bm.faces.new(q if k else q[::-1])
        ring=[(0,j) for j in range(m)]+[(i,m) for i in range(n)]+[(n,j) for j in range(m,0,-1)]+[(i,0) for i in range(n,0,-1)]
        for x in range(len(ring)):
            (i,j),(p,q)=ring[x],ring[(x+1)%len(ring)]; bm.faces.new((g[0][i][j],g[0][p][q],g[1][p][q],g[1][i][j]))
    return f
def tube(P,r,T,n=8):
    P=[T@p for p in P]
    def f(bm):
        R=[]
        for i,p in enumerate(P): d=(P[min(len(P)-1,i+1)]-P[max(0,i-1)]).normalized(); u=d.orthogonal().normalized(); v=d.cross(u); R.append([bm.verts.new(p+(u*math.cos(j/n*6.283)+v*math.sin(j/n*6.283))*r) for j in range(n)])
        for i in range(len(R)-1):
            for j in range(n): bm.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j]))
        bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
    return f
tilt=Matrix.Translation((0,0,.0))@Euler((.10,-.13,0)).to_matrix().to_4x4()
N=6; S0=.235; W=2*math.pi/N
def petal(a,T,top=.97,torn=0):
    h=W/2-.035
    cuts=[S0,.44,.64,.83,top]; cuts=[c for c in cuts if c<top-.03]+[top]
    add('gun',scale(S0,top,a-h+.01,a+h-.01,-.075,-.015,T,14,8,torn*.8),.006,1)                                  # carrying layer
    for i in range(len(cuts)-1):
        s0,s1=cuts[i]+.012,cuts[i+1]-.012; j=torn if i==len(cuts)-2 else 0
        if i%2: add('shell',scale(s0,s1,a-h,a-.035,0,.055,T,6,5,j),.014,2,.5); add('shell',scale(s0,s1,a+.035,a+h,0,.055,T,6,5,j),.014,2,.5)
        else: add('shell',scale(s0,s1,a-h,a+h,0,.055,T,6,9,j),.014,2,.5)
        if i<len(cuts)-2: add('glow',scale(s1+.006,s1+.018,a-h*.86,a+h*.86,-.012,.018,T,1,8),0)
        add('burnt',scale(s0+.02,s0+.05,a-h*.7,a-h*.3,.05,.062,T,1,3),.003,1); add('steel',scale(s1-.05,s1-.03,a+h*.35,a+h*.7,.05,.064,T,1,3),.003,1)
    add('glow',tube([egg(S0+(top-.05-S0)*k/16,a,-.085) for k in range(17)],.016,T),0)
    for q in(-.62,.62): add('steel',tube([egg(S0+(top-.03-S0)*k/16,a+h*q,-.095) for k in range(17)],.030,T),0)
    for k in range(1,6):                                                                                       # ribs across the inside
        s=S0+(top-S0)*k/6.4; add('dark',scale(s-.010,s+.010,a-h*.9,a+h*.9,-.125,-.07,T,1,8),.006,1)
    for q in(-.5,.5): b=egg(S0,a+h*q,-.03); add('steel',lathe_at(T@b,(T.to_3x3()@Vector((-math.sin(a),math.cos(a),0))),.055,.20),.008,1)
def lathe_at(p,d,r,l): return lambda bm:bmesh.ops.create_cone(bm,cap_ends=True,segments=12,radius1=r,radius2=r,depth=l,matrix=Matrix.Translation(p)@d.to_track_quat('Z','Y').to_matrix().to_4x4())
def hinge(a,ang): p=egg(S0,a,0); ax=Vector((-math.sin(a),math.cos(a),0)); return tilt@Matrix.Translation(p)@Matrix.Rotation(ang,4,ax)@Matrix.Translation(-p)
OPEN=[1.32,.98,.20,.08,.42,None]; TOP=[.97,.95,.80,.97,.88,.9]; TORN=[0,.05,.16,0,.12,.08]
for i in range(N):
    a=i*W-.9
    if OPEN[i] is None: continue
    petal(a,hinge(a,OPEN[i]),TOP[i],TORN[i])
# one petal lies torn off in the grass
a=5*W-.9; c=egg(.55,a,0); petal(a,Matrix.Translation((3.3,-2.5,.14))@Euler((.0,0,1.9)).to_matrix().to_4x4()@Matrix.Rotation(1.38,4,Vector((-math.sin(a),math.cos(a),0)))@Matrix.Translation(-c),.9,.1)
# the bowl at the bottom with the empty cradle
add('gun',scale(.05,S0-.012,0,2*math.pi-.0001,-.09,.0,tilt,6,40),.0); add('shell',scale(.10,S0-.02,0,2*math.pi-.0001,.0,.05,tilt,4,40),.0)
zc=eggz(S0)
for r,z,t,m in((1.02,zc-.02,.045,'steel'),(.80,zc-.10,.030,'glow'),(.62,zc-.13,.050,'gun'),(.36,zc-.16,.022,'glow')): add(m,tube([Vector((r*math.cos(k/40*6.2832),r*math.sin(k/40*6.2832),z)) for k in range(41)],t,tilt),0)
add('dark',lathe_z(1.0,zc-.20,.05,tilt),0) if False else add('dark',lambda bm:bmesh.ops.create_cone(bm,cap_ends=True,segments=40,radius1=.98,radius2=.98,depth=.05,matrix=tilt@Matrix.Translation((0,0,zc-.17))),0)
for k in range(12):
    a=k/12*6.2832; d=Vector((math.cos(a),math.sin(a),0)); add('steel',tube([d*.40+Vector((0,0,zc-.13)),d*.72+Vector((0,0,zc-.09)),d*.98+Vector((0,0,zc-.03))],.020 if k%3 else .042,tilt),0)
for k in range(5):                                                                                                 # torn cables
    a=k*1.31+.4; p=Vector((math.cos(a)*.95,math.sin(a)*.95,zc)); P=[p]; v=Vector((math.cos(a)*.5,math.sin(a)*.5,.9))
    for i in range(9): P.append(P[-1]+v*.10); v+=Vector((random.uniform(-.3,.3),random.uniform(-.3,.3),-.32))
    add('dark',tube(P,.017,tilt,6),0); add('glow',tube([P[-1],P[-1]+v.normalized()*.03],.013,tilt,6),0)
# thrown-up earth around it, open on the side he slid in from
def clod(p,r,m='earth'):
    def f(bm):
        g=bmesh.ops.create_icosphere(bm,subdivisions=2 if r>.15 else 1,radius=r,matrix=Matrix.Translation(p)@Euler((random.random()*6,random.random()*6,0)).to_matrix().to_4x4()@Matrix.Diagonal((1.25,1,.72,1)))
        for v in g['verts']: v.co+=(v.co-Vector(p))*random.uniform(-.22,.16)
    return f
for k in range(70):
    a=random.uniform(-2.6,2.6)+2.2; q=random.random(); r=1.55+q*1.15; add('earth',clod((r*math.cos(a),r*math.sin(a),.16*(1-q)-.05),random.uniform(.08,.34)*(1-.55*q)),0)
bpy.ops.object.select_all(action='SELECT'); bpy.context.view_layer.objects.active=bpy.context.selected_objects[0]; bpy.ops.object.join(); o=bpy.context.object; o.name='Pod'
# contact shadows baked into the corners
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=16; w=D.worlds.new('w'); sc.world=w; w.light_settings.distance=.8; a=o.data.color_attributes.new('Col','BYTE_COLOR','CORNER'); o.data.color_attributes.active_color=a; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
print('POD tris',sum(len(p.vertices)-2 for p in o.data.polygons)); bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_texcoords=False)
if prev:
    for m in M.values():
        t=m.node_tree; b=t.nodes['Principled BSDF']; v=t.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; mx.inputs[6].default_value=b.inputs['Base Color'].default_value; t.links.new(v.outputs[0],mx.inputs[7]); t.links.new(mx.outputs[2],b.inputs['Base Color'])
    bpy.ops.mesh.primitive_plane_add(size=40); w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.5,.6,.75,1); L=D.objects.new('s',D.lights.new('s','SUN')); L.data.energy=4; L.rotation_euler=(.6,.5,.3); sc.collection.objects.link(L); c=D.objects.new('c',D.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.lens=55; sc.cycles.samples=10; sc.cycles.use_denoising=True; sc.render.resolution_x=900; sc.render.resolution_y=560; sc.view_settings.view_transform='AgX'
    for i,p in enumerate(((5.2,-5.6,2.6),(-1.6,-6.2,4.6))):
        c.location=p; c.rotation_euler=(Vector((0,0,.75))-Vector(p)).to_track_quat('-Z','Y').to_euler(); sc.render.filepath=prev.replace('.png',f'{i}.png'); bpy.ops.render.render(write_still=True)
