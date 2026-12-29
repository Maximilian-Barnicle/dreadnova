"""Builds Colossus Nine from code: every part is its own object with the origin in its joint. Front = +Y here (-Z in the game).
usage: build_colossus.py out.glb [preview.png]"""
import bpy,bmesh,sys,math,random
from mathutils import Vector,Matrix,Euler
out=sys.argv[1]; prev=sys.argv[2] if len(sys.argv)>2 else None
random.seed(9); bpy.ops.wm.read_factory_settings(use_empty=True); D=bpy.data
RED,COAL,STEEL,BONE,BRASS,EDGE=(.23,.022,.016),(.030,.032,.036),(.16,.165,.17),(.50,.46,.38),(.34,.19,.06),(.42,.40,.37)
def mat(n):
    m=D.materials.new(n); m.use_nodes=True; return m
MM={n:mat(n) for n in('metal','lamp','cell')}
class Part:
    def __init__(s,name): s.name=name; s.bm=bmesh.new(); s.col=s.bm.loops.layers.float_color.new('Col')
    def add(s,tmp,color,mi=0,edge=None):
        """moves a temporary bmesh in, painting faces; thin bevel faces get the worn edge colour"""
        vm={v:s.bm.verts.new(v.co) for v in tmp.verts}
        big=max((f.calc_area() for f in tmp.faces),default=1)
        for f in tmp.faces:
            try: n=s.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            n.material_index=mi; n.smooth=f.smooth; c=color
            if edge and f.material_index==1: c=tuple(a*.55+b*.45 for a,b in zip(color,EDGE))
            for l in n.loops: l[s.col]=(*c,1)
        tmp.free()
    def box(s,c,sz,color=RED,r=(0,0,0),bev=.06,taper=(1,1),shear=(0,0),mi=0,cuts=2,panel=0):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1)
        for v in b.verts:                                   # taper: top face scale, shear: top face offset
            if v.co.z>0: v.co.x=v.co.x*taper[0]+shear[0]; v.co.y=v.co.y*taper[1]+shear[1]
            v.co=Vector((v.co.x*sz[0],v.co.y*sz[1],v.co.z*sz[2]))
        if panel:                                           # recessed panels with a raised rim
            fs=[f for f in b.faces if f.calc_area()>panel]
            bmesh.ops.inset_individual(b,faces=fs,thickness=min(sz)*.10,depth=0); 
            bmesh.ops.inset_individual(b,faces=fs,thickness=min(sz)*.03,depth=-min(.09,min(sz)*.05))
        if bev: bmesh.ops.bevel(b,geom=[e for e in b.edges if len(e.link_faces)==2 and e.calc_face_angle(0)>.5],offset=min(bev,min(sz)*.3),segments=1,affect='EDGES',material=1,clamp_overlap=True)
        if cuts: 
            L=[e for e in b.edges if e.calc_length()>.9]
            if L: bmesh.ops.subdivide_edges(b,edges=L,cuts=1,use_grid_fill=True)
        bmesh.ops.recalc_face_normals(b,faces=b.faces)
        b.transform(Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()); s.add(b,color,mi,True); return s
    def cyl(s,c,r1,r2,h,color=STEEL,r=(0,0,0),n=18,mi=0,bev=.03):
        b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h)
        for f in b.faces: f.smooth=len(f.verts)==4
        if bev: bmesh.ops.bevel(b,geom=[e for e in b.edges if e.calc_face_angle(0)>1],offset=min(bev,h*.2),segments=1,affect='EDGES',material=1)
        b.transform(Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()); s.add(b,color,mi,True); return s
    def ball(s,c,r,color=STEEL,mi=0,sz=(1,1,1)):
        b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=20,v_segments=12,radius=r)
        for f in b.faces: f.smooth=True
        b.transform(Matrix.Translation(c)@Matrix.Diagonal((*sz,1))); s.add(b,color,mi); return s
    def tube(s,pts,r,color=BRASS,n=8):
        P=[Vector(p) for p in pts]; Q=[]
        for i in range(len(P)-1):
            p0,p1,p2,p3=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
            for k in range(6):
                t=k/6; Q.append(.5*((2*p1)+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3))
        Q.append(P[-1]); b=bmesh.new(); R=[]
        for i,p in enumerate(Q):
            d=(Q[min(len(Q)-1,i+1)]-Q[max(0,i-1)]).normalized(); u=d.orthogonal().normalized(); w=d.cross(u); k=r*(1.18 if i%3==0 else 1)
            R.append([b.verts.new(p+u*math.cos(a)*k+w*math.sin(a)*k) for a in (2*math.pi*j/n for j in range(n))])
        for i in range(len(R)-1):
            for j in range(n): f=b.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j])); f.smooth=True
        bmesh.ops.recalc_face_normals(b,faces=b.faces); s.add(b,color); return s
    def piston(s,a,b,r=.13):
        a,b=Vector(a),Vector(b); d=b-a; e=d.to_track_quat('Z','Y').to_euler(); L=d.length
        s.cyl(a+d*.30,r,r,L*.6,COAL,e,12); s.cyl(a+d*.75,r*.6,r*.6,L*.5,(.45,.45,.46),e,10); s.ball(a,r*1.25,STEEL); s.ball(b,r*1.1,STEEL); return s
    def bolts(s,c,u,v,nu,nv,r=.05,axis='Y'):
        for i in range(nu):
            for j in range(nv):
                p=Vector(c)+Vector(u)*(i/(max(1,nu-1))-.5)+Vector(v)*(j/(max(1,nv-1))-.5); s.cyl(p,r,r*.8,.05,STEEL,(math.pi/2,0,0) if axis=='Y' else (0,math.pi/2,0) if axis=='X' else (0,0,0),6,0,0)
        return s
    def vent(s,c,w,h,n,rx=0,color=COAL,glow=True):
        s.box(c,(w+.16,.16,h+.16),color,(rx,0,0),.04)
        for i in range(n):
            z=(i+.5)/n-.5; s.box(Vector(c)+Matrix.Rotation(rx,3,'X')@Vector((0,.09,z*h)),(w,.10,h/n*.45),STEEL,(rx-.5,0,0),.012,cuts=0)
            if glow: s.box(Vector(c)+Matrix.Rotation(rx,3,'X')@Vector((0,.078,(z+.5/n)*h)),(w*.94,.02,h/n*.22),(1,.16,.03),(rx,0,0),0,mi=1,cuts=0)
        return s
    def done(s):
        me=D.meshes.new(s.name); s.bm.normal_update(); s.bm.to_mesh(me); s.bm.free(); o=D.objects.new(s.name,me); bpy.context.collection.objects.link(o)
        for m in MM.values(): me.materials.append(m)
        me.color_attributes.active_color_name='Col'; return o
H=math.pi/2; parts=[]; P=lambda n:(parts.append(Part(n)) or parts[-1])
# ---------------- pelvis
p=P('pelvis'); p.box((0,0,0),(2.5,1.7,1.0),COAL,bev=.12,panel=1); p.box((0,.75,-.25),(1.1,.5,1.5),RED,(-.18,0,0),.1,(1.5,1),panel=.5); p.box((0,-.8,-.15),(1.5,.45,1.3),RED,(.2,0,0),.1,(1.3,1),panel=.6)
for s in(-1,1): p.cyl((s*1.35,0,-.3),.78,.78,.9,STEEL,(0,H,0),24); p.cyl((s*1.78,0,-.3),.5,.42,.25,BRASS,(0,s*H,0),20); p.box((s*1.55,.15,.42),(1.2,1.5,.35),RED,(0,s*.35,0),.08,(.8,.8)); p.tube([(s*.5,.7,.4),(s*.9,1.05,.1),(s*1.1,.7,-.3)],.08)
p.cyl((0,0,.75),.95,.85,.7,COAL,n=24); p.cyl((0,0,.72),1.05,1.05,.18,BRASS,n=24)
# ---------------- torso, hunched and very wide
t=P('torso'); t.box((0,-.05,.7),(2.3,1.7,1.5),COAL,bev=.14,taper=(1.35,1.15),panel=1.5)
t.box((0,-.1,2.35),(4.4,2.3,2.2),COAL,bev=.22,taper=(1.12,.86),panel=2.5)
for s in(-1,1):
    t.box((s*1.42,1.02,2.55),(1.75,.55,1.75),RED,(-.10,0,s*-.22),.10,(1.12,1),panel=1.0); t.box((s*1.25,1.02,1.32),(1.35,.45,.85),RED,(.16,0,s*-.20),.08,(1.25,1),panel=.5)
    t.box((s*.62,1.02,.62),(.62,.35,.75),BONE,(.10,0,s*-.12),.05,(1.2,1)); t.box((s*1.52,1.33,3.05),(1.25,.12,.10),(1,.16,.03),(-.10,0,s*-.22),0,mi=1)
    t.cyl((s*2.75,-.05,3.0),.95,.95,1.1,STEEL,(0,H,0),26); t.cyl((s*2.3,-.05,3.0),1.12,1.12,.25,BRASS,(0,H,0),26)
    t.tube([(s*.5,.9,.2),(s*1.2,1.1,.55),(s*1.75,.75,1.2),(s*2.1,.45,2.0)],.11); t.tube([(s*.7,-.7,.1),(s*1.5,-1.1,.7),(s*1.7,-1.3,1.8)],.13)
    for k in range(2):                                      # exhaust stacks
        x=s*(.75+k*.72); t.cyl((x,-1.45,3.3+k*-.25),.27,.25,2.3,COAL,(.22,0,0),16); t.cyl((x,-1.72,4.4+k*-.25),.34,.31,.35,BRASS,(.22,0,0),16); t.cyl((x,-1.755,4.56+k*-.25),.20,.20,.10,(1,.16,.03),(.22,0,0),12,1,0)
    t.bolts((s*1.42,1.36,2.55),(1.3,0,0),(0,-.12,1.3),4,2)
t.vent((0,-1.28,2.2),2.0,1.4,6,math.pi)
t.cyl((0,1.02,2.05),1.02,1.02,.55,STEEL,(H,0,0),32); t.cyl((0,1.25,2.05),.98,.90,.25,BRASS,(H,0,0),32)
for i in range(9):                                          # the nine cells: lamps in a ring around the core
    a=math.pi/2-(i-4)*.52; c=(math.cos(a)*1.32,1.33,2.05+math.sin(a)*1.32); t.cyl(c,.19,.19,.22,COAL,(H,0,0),12); t.cyl((c[0],1.46,c[2]),.135,.12,.08,((i+.5)/9,0,0),(H,0,0),12,2,0)
t.box((0,.35,3.75),(1.9,1.3,.55),COAL,(-.25,0,0),.1)
# ---------------- iris that covers the core: three heavy petals, moved by the game
for i in range(3):
    q=P(f'petal{i}'); a=i*2*math.pi/3; b=bmesh.new(); n=9; ring=[]
    for y in(.0,.16):
        ring.append([b.verts.new((0,y,0))]+[b.verts.new((math.cos(a+(k/(n-1)-.5)*2.05)*.88,y,math.sin(a+(k/(n-1)-.5)*2.05)*.88)) for k in range(n)])
    m=len(ring[0])
    b.faces.new(ring[1]); b.faces.new(ring[0][::-1])
    for k in range(m): b.faces.new((ring[0][k],ring[0][(k+1)%m],ring[1][(k+1)%m],ring[1][k]))
    bmesh.ops.recalc_face_normals(b,faces=b.faces); bmesh.ops.bevel(b,geom=b.edges[:],offset=.03,segments=1,affect='EDGES',material=1); q.add(b,RED,0,True); q.box((math.cos(a)*.5,.17,math.sin(a)*.5),(.12,.08,.45),BONE,(0,H-a,0),.02)
c=P('core'); c.ball((0,0,0),.74,(1,.3,.06),1,(1,.55,1))
for i in range(6): a=i*math.pi/3; c.box((math.cos(a)*.62,.24,math.sin(a)*.62),(.09,.30,.34),COAL,(0,H-a,0),.02)
# ---------------- head: a low wedge with one burning slit
h=P('head'); h.cyl((0,-.1,-.15),.48,.42,.7,COAL,n=18); h.box((0,.25,.42),(1.35,1.65,.75),COAL,(-.06,0,0),.12,(.72,.70),(0,-.06),panel=.9); h.box((0,.42,.86),(.95,1.35,.30),RED,(-.10,0,0),.07,(.6,.75),(0,-.1)); h.box((0,1.10,.42),(1.06,.10,.13),(1,.16,.03),(-.06,0,0),0,mi=1)
h.box((0,1.06,.60),(1.30,.32,.18),RED,(-.35,0,0),.05,(.8,1)); h.box((0,.98,.08),(.90,.55,.42),STEEL,(.18,0,0),.07,(1.25,1))
for k in range(5): h.box(((k-2)*.17,1.27,.05),(.07,.10,.40),BONE,(.18,0,0),.015,(1,1),cuts=0)
for s in(-1,1): h.box((s*.70,.05,.62),(.16,1.2,.62),RED,(.32,s*.18,0),.05,(1,.35),(0,-.55),panel=.4); h.box((s*.78,-.55,1.12),(.11,1.0,.26),BONE,(.62,s*.22,0),.03,(1,.3),(0,-.4)); h.cyl((s*.66,.35,.30),.20,.17,.16,BRASS,(0,s*H,0),14)
# ---------------- limbs
for s,S in((1,'R'),(-1,'L')):
    a=P('arm'+S); a.cyl((0,0,0),.70,.70,1.0,COAL,(0,H,0),22); a.box((s*.25,0,.42),(2.0,2.15,1.15),RED,(0,s*.20,0),.15,(.68,.74),(s*-.05,0),panel=1.2); a.box((s*.62,.0,1.02),(.35,1.7,.55),BONE,(0,s*.45,0),.06,(.6,.4)); a.box((s*.42,1.03,.33),(1.05,.10,.09),(1,.16,.03),(0,s*.20,0),0,mi=1)
    for k in(-1,0,1): a.box((s*.95,k*.62,.86),(.16,.22,.95),STEEL,(0,s*.55,0),.04,(.3,.3),cuts=0)
    a.box((0,0,-1.45),(.95,1.0,1.9),COAL,bev=.10,panel=.9); a.box((s*.42,0,-1.35),(.35,1.15,1.3),RED,(0,0,0),.07,(1,.85),panel=.6); a.piston((s*-.35,.62,-.5),(s*-.35,.72,-2.35)); a.tube([(0,-.62,-.4),(s*.2,-.85,-1.3),(0,-.6,-2.4)],.10)
    f=P('fore'+S); f.cyl((0,0,0),.62,.62,1.25,STEEL,(0,H,0),22); f.cyl((s*.66,0,0),.40,.34,.18,BRASS,(0,s*H,0),18); f.box((0,.05,-1.55),(1.35,1.45,2.3),COAL,bev=.14,taper=(.80,.80),panel=1.2)
    f.box((s*.62,.05,-1.5),(.42,1.65,2.45),RED,(0,s*.05,0),.10,(1,.80),panel=1); f.box((0,.80,-1.55),(1.0,.32,1.9),RED,(.03,0,0),.08,(.9,1),panel=.8); f.box((0,.98,-1.55),(.12,.06,1.4),(1,.16,.03),(.03,0,0),0,mi=1); f.vent((0,-.76,-1.5),.8,1.2,5,math.pi); f.piston((s*-.72,.2,-.3),(s*-.62,.3,-2.6),.11); f.bolts((s*.85,.05,-1.5),(0,1.1,0),(0,0,1.8),2,4,.06,'X')
    g=P('fist'+S); g.cyl((0,0,.0),.50,.55,.4,BRASS,n=20); g.box((0,.05,-.55),(1.45,1.5,1.0),COAL,bev=.16,taper=(.86,.86),panel=1); g.box((0,.10,-.42),(1.6,1.0,.55),RED,bev=.1)
    for k in(-1,0,1): g.box((k*.50,.50,-1.25),(.42,.62,.75),STEEL,(.18,0,0),.09,(1.1,1)); g.box((k*.50,.42,-1.80),(.36,.50,.62),COAL,(-.45,0,0),.08,(1.15,1.2)); g.box((k*.50,.12,-2.12),(.22,.30,.55),BONE,(-1.0,0,0),.03,(1.4,1.5),cuts=0)
    g.box((s*-.62,-.35,-1.15),(.40,.55,.85),STEEL,(-.2,s*.35,0),.08); g.box((s*-.46,-.22,-1.72),(.24,.34,.55),BONE,(.4,s*.1,0),.03,(1.5,1.5),cuts=0)
    l=P('thigh'+S); l.cyl((0,0,0),.72,.72,.8,COAL,(0,H,0),22); l.box((0,0,-1.55),(1.15,1.25,2.3),COAL,bev=.14,panel=1); l.box((0,.60,-1.35),(1.25,.45,2.1),RED,(-.05,0,0),.11,(1.1,1),panel=1); l.box((s*.60,0,-1.4),(.35,1.3,1.9),RED,(0,0,0),.09,(1,.85),panel=.8); l.piston((s*-.3,-.72,-.3),(s*-.3,-.62,-2.9),.15); l.box((s*.79,0,-1.4),(.05,.10,1.2),(1,.16,.03),(0,0,0),0,mi=1)
    k=P('shin'+S); k.cyl((0,0,0),.66,.66,1.35,STEEL,(0,H,0),22); k.box((0,-.05,-1.55),(1.2,1.25,2.5),COAL,bev=.14,taper=(1,.85),panel=1); k.box((0,.62,-1.65),(1.3,.55,2.3),RED,(.05,0,0),.12,(1.05,.8),panel=1.2); k.box((0,.88,-.55),(.9,.35,.95),BONE,(-.25,0,0),.08,(.55,.5),panel=.3)
    for q in(-1,1): k.piston((q*.45,-.72,-.6),(q*.35,-.80,-2.8),.13)
    k.vent((s*.0,-.78,-1.5),.55,1.3,5,math.pi)
    j=P('knee'+S); j.ball((0,.18,0),.60,(1,.3,.06),1,(1,.8,1)); j.cyl((0,.18,0),.70,.70,.32,COAL,(0,H,0),20)
    for q in range(4): aa=q*H+.78; j.box((0,.18+math.cos(aa)*.6,math.sin(aa)*.6),(1.1,.20,.20),STEEL,(aa,0,0),.03,cuts=0)
    o=P('foot'+S); o.cyl((0,0,0),.50,.50,1.2,STEEL,(0,H,0),18); o.box((0,.25,-.42),(1.7,2.5,.62),COAL,bev=.12,taper=(.75,.72),shear=(0,-.05),panel=1.4); o.box((0,.45,-.12),(1.15,1.5,.42),RED,(-.22,0,0),.09,(.8,.7),panel=.7)
    for q in(-1,0,1): o.box((q*.58,1.62,-.50),(.44,.85,.46),STEEL,(-.12,0,0),.08,(.8,.5),(0,-.2))
    o.box((0,-1.2,-.48),(.8,.7,.5),STEEL,(.1,0,0),.08,(.8,.6))
pod=P('pod'); pod.box((0,0,.55),(1.6,1.7,1.1),COAL,bev=.12,panel=1); pod.box((0,.02,1.13),(1.75,1.5,.2),RED,bev=.05)
for i in range(3):
    for j2 in range(3): x,z=(i-1)*.46,.55+(j2-1)*.32; pod.cyl((x,.86,z),.16,.16,.12,STEEL,(H,0,0),12); pod.cyl((x,.91,z),.11,.02,.16,(1,.16,.03),(-H,0,0),10,1,0)
O={q.name:q.done() for q in parts}
print('TRIS',sum(len(f.vertices)-2 for o in O.values() for f in o.data.polygons),len(O))
# contact shadows baked into the paint, one part at a time so joints stay clean
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.samples=20; w=D.worlds.new('w'); sc.world=w; w.light_settings.distance=1.1
for n,o in O.items():
    me=o.data; a=me.color_attributes.new('AO','FLOAT_COLOR','CORNER'); me.color_attributes.active_color=a
    for x in O.values(): x.hide_render=x is not o; x.select_set(x is o)
    bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='AO',target='VERTEX_COLORS')
    c=me.color_attributes['Col']; ao=[d.color[0] for d in a.data]
    # smooth the bake over each vertex
    sm={}; 
    for l in me.loops: sm.setdefault(l.vertex_index,[]).append(ao[l.index])
    for l in me.loops:
        k=c.data[l.index].color; v=.5*ao[l.index]+.5*sum(sm[l.vertex_index])/len(sm[l.vertex_index]); c.data[l.index].color=(k[0],k[1],k[2],max(.12,min(1,v)))
    me.color_attributes.remove(me.color_attributes['AO']); me.color_attributes.active_color=me.color_attributes['Col']; me.color_attributes.render_color_index=0
if prev:
    L={'pelvis':(0,0,6.6),'torso':(0,0,7.5),'head':(0,.95,11.4),'core':(0,1.08,9.55),'pod':(-2.2,-.6,11.2)}
    for i in range(3): L[f'petal{i}']=(0,1.36,9.55)
    for s,S in((1,'R'),(-1,'L')): L.update({'arm'+S:(s*3.1,0,10.5),'fore'+S:(s*3.25,.1,7.8),'fist'+S:(s*3.25,.4,4.9),'thigh'+S:(s*1.35,0,6.3),'shin'+S:(s*1.45,.25,3.2),'knee'+S:(s*1.45,.35,3.2),'foot'+S:(s*1.5,0,.75)})
    for n,o in O.items(): o.location=L[n]; o.hide_render=False
    for n,m in MM.items():
        nt=m.node_tree; b=nt.nodes['Principled BSDF']; v=nt.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; mx=nt.nodes.new('ShaderNodeVectorMath'); mx.operation='SCALE'; nt.links.new(v.outputs[0],mx.inputs[0]); nt.links.new(v.outputs[1],mx.inputs['Scale']); nt.links.new(mx.outputs[0],b.inputs['Base Color']); b.inputs['Metallic'].default_value=.5; b.inputs['Roughness'].default_value=.45
        if n!='metal': b.inputs['Emission Color'].default_value=(1,.12,.02,1); b.inputs['Emission Strength'].default_value=4
    sc.render.resolution_x=1200; sc.render.resolution_y=900; sc.cycles.samples=24; sc.cycles.use_denoising=False; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.45,.55,.7,1)
    l=D.objects.new('s',D.lights.new('s','SUN')); l.data.energy=4; l.rotation_euler=(-.7,.35,.3); bpy.context.collection.objects.link(l)
    cam=D.objects.new('c',D.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera=cam; cam.data.lens=40
    e=D.objects.new('t',None); e.location=(0,0,6.6); bpy.context.collection.objects.link(e); cam.location=(9,19,4); k=cam.constraints.new('TRACK_TO'); k.target=e; k.track_axis='TRACK_NEGATIVE_Z'; k.up_axis='UP_Y'
    sc.render.filepath=prev; bpy.ops.render.render(write_still=True)
    for o in O.values(): o.location=(0,0,0)
bpy.ops.object.select_all(action='DESELECT')
for o in O.values(): o.hide_render=False; o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_texcoords=False)
