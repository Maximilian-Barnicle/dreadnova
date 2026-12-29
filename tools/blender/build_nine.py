"""Colossus Nine, second body: big curved armour shells over a dark frame of pistons and cables, with paint wear, shade, rust and
rounded edges baked to its own texture. Every part is its own object with the origin in its joint. Front = +Y here (-Z in the game).
The left limbs are mirrored copies and share the texture of the right ones.
usage: build_nine.py out.glb texdir size [preview.png] [nobake]"""
import bpy,bmesh,sys,math,random
from mathutils import Vector,Matrix,Euler
out,texdir,SIZE=sys.argv[1],sys.argv[2],int(sys.argv[3]); prev=sys.argv[4] if len(sys.argv)>4 else None; BAKE='nobake' not in sys.argv
random.seed(9); bpy.ops.wm.read_factory_settings(use_empty=True); D=bpy.data; H=math.pi/2
RED,COAL,STEEL,BONE,BRASS=(.25,.020,.014),(.032,.034,.038),(.15,.155,.165),(.46,.42,.35),(.34,.19,.06)
HOT=(1,.16,.03)
def mat(n): m=D.materials.new(n); m.use_nodes=True; return m
MM={n:mat(n) for n in('metal','lamp','cell')}
def clip(poly,a,b,c):
    """keeps the side of a convex outline where a*x+b*y+c >= 0"""
    r=[]
    for i,p in enumerate(poly):
        q=poly[(i+1)%len(poly)]; dp=a*p[0]+b*p[1]+c; dq=a*q[0]+b*q[1]+c
        if dp>=0: r.append(p)
        if dp*dq<0: t=dp/(dp-dq); r.append((p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t))
    return r
def area(p): return abs(sum(p[i][0]*p[(i+1)%len(p)][1]-p[(i+1)%len(p)][0]*p[i][1] for i in range(len(p))))/2
class Part:
    def __init__(s,name): s.name=name; s.bm=bmesh.new(); s.col=s.bm.loops.layers.float_color.new('Col'); s.twin=False
    def add(s,tmp,color,mi=0):
        vm={v:s.bm.verts.new(v.co) for v in tmp.verts}
        for f in tmp.faces:
            try: n=s.bm.faces.new([vm[v] for v in f.verts])
            except ValueError: continue
            n.material_index=mi; n.smooth=f.smooth
            for l in n.loops: l[s.col]=(*color,1)
        if s.twin:
            tw={v:s.bm.verts.new((-v.co.x,v.co.y,v.co.z)) for v in tmp.verts}
            for f in tmp.faces:
                n=s.bm.faces.new([tw[v] for v in reversed(f.verts)]); n.material_index=mi; n.smooth=f.smooth
                for l in n.loops: l[s.col]=(*color,1)
        tmp.free(); return s
    def both(s):
        """everything built in this loop also appears mirrored on the left"""
        s.twin=True; yield 1; s.twin=False
    # ---- the frame below the armour
    def box(s,c,sz,color=COAL,r=(0,0,0),bev=.08,taper=(1,1),shear=(0,0),mi=0,seg=2):
        b=bmesh.new(); bmesh.ops.create_cube(b,size=1)
        for v in b.verts:
            if v.co.z>0: v.co.x=v.co.x*taper[0]+shear[0]; v.co.y=v.co.y*taper[1]+shear[1]
            v.co=Vector((v.co.x*sz[0],v.co.y*sz[1],v.co.z*sz[2]))
        if bev: bmesh.ops.bevel(b,geom=b.edges[:],offset=min(bev,min(sz)*.3),segments=seg,affect='EDGES',clamp_overlap=True)
        bmesh.ops.recalc_face_normals(b,faces=b.faces); b.transform(Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()); return s.add(b,color,mi)
    def cyl(s,c,r1,r2,h,color=STEEL,r=(0,0,0),n=24,mi=0,bev=.03):
        b=bmesh.new(); bmesh.ops.create_cone(b,cap_ends=True,segments=n,radius1=r1,radius2=r2,depth=h)
        for f in b.faces: f.smooth=len(f.verts)==4
        if bev: bmesh.ops.bevel(b,geom=[e for e in b.edges if e.calc_face_angle(0)>1],offset=min(bev,h*.2),segments=2 if n>14 else 1,affect='EDGES')
        b.transform(Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()); return s.add(b,color,mi)
    def lathe(s,c,prof,color=STEEL,r=(0,0,0),n=28,mi=0):
        """turned part: prof = [(radius, height)]"""
        b=bmesh.new(); R=[[b.verts.new((q*math.cos(2*math.pi*j/n),q*math.sin(2*math.pi*j/n),z)) for j in range(n)] for q,z in prof]
        for i in range(len(R)-1):
            for j in range(n): f=b.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j])); f.smooth=False
        for q in(R[0],R[-1]): b.faces.new(q)
        bmesh.ops.recalc_face_normals(b,faces=b.faces); b.transform(Matrix.Translation(c)@Euler(r).to_matrix().to_4x4()); return s.add(b,color,mi)
    def ball(s,c,r,color=STEEL,mi=0,sz=(1,1,1)):
        b=bmesh.new(); bmesh.ops.create_uvsphere(b,u_segments=22,v_segments=12,radius=r)
        for f in b.faces: f.smooth=True
        b.transform(Matrix.Translation(c)@Matrix.Diagonal((*sz,1))); return s.add(b,color,mi)
    def tube(s,pts,r,color=COAL,n=8,rib=1.16,step=5):
        P=[Vector(p) for p in pts]; Q=[]
        for i in range(len(P)-1):
            p0,p1,p2,p3=P[max(0,i-1)],P[i],P[i+1],P[min(len(P)-1,i+2)]
            for k in range(step): t=k/step; Q.append(.5*((2*p1)+(p2-p0)*t+(2*p0-5*p1+4*p2-p3)*t*t+(3*p1-p0-3*p2+p3)*t**3))
        Q.append(P[-1]); b=bmesh.new(); R=[]
        for i,p in enumerate(Q):
            d=(Q[min(len(Q)-1,i+1)]-Q[max(0,i-1)]).normalized(); u=d.orthogonal().normalized(); w=d.cross(u); k=r*(rib if i%2==0 else 1)
            R.append([b.verts.new(p+u*math.cos(a)*k+w*math.sin(a)*k) for a in (2*math.pi*j/n for j in range(n))])
        for i in range(len(R)-1):
            for j in range(n): f=b.faces.new((R[i][j],R[i][(j+1)%n],R[i+1][(j+1)%n],R[i+1][j])); f.smooth=True
        bmesh.ops.recalc_face_normals(b,faces=b.faces); s.add(b,color)
        for e in(0,-1): d=(Q[1]-Q[0]) if e==0 else (Q[-1]-Q[-2]); s.cyl(Q[e],r*1.5,r*1.5,r*1.6,BRASS,d.to_track_quat('Z','Y').to_euler(),10,0,r*.2)
        return s
    def piston(s,a,b,r=.13):
        a,b=Vector(a),Vector(b); d=b-a; e=d.to_track_quat('Z','Y').to_euler(); L=d.length
        s.cyl(a+d*.32,r,r,L*.62,COAL,e,16); s.cyl(a+d*.62,r*1.16,r*1.16,L*.06,BRASS,e,16); s.cyl(a+d*.78,r*.58,r*.58,L*.46,BONE,e,14); s.cyl(a+d*.06,r*1.14,r*1.14,L*.07,STEEL,e,16)
        for q in(a,b): s.cyl(q,r*1.25,r*1.25,r*1.9,STEEL,(0,H,0),16)
        return s
    # ---- armour
    def plate(s,c,n,up,w,h,Ru=0,Rv=0,th=.10,color=RED,ch=(.18,.18,.18,.18),top=1,bot=1,cuts=(),gap=.028,res=.55,bolts=0,shift=0,edge=.035):
        """a curved shell: c middle, n outward, up along the height. ch cuts corners (bottom left, bottom right, top right, top left),
        cuts are lines (x0,y0,x1,y1) in -1..1 that split it with a real gap, Ru and Rv the bending radius (0 = flat)"""
        n=Vector(n).normalized(); up=Vector(up); up=(up-n*up.dot(n)).normalized(); rt=up.cross(n); c=Vector(c); hb,ht=w/2*bot,w/2*top
        o=[]
        for (x,y),k,(dx,dy) in(((-hb,-h/2),ch[0],(1,1)),((hb,-h/2),ch[1],(-1,1)),((ht+shift,h/2),ch[2],(-1,-1)),((-ht+shift,h/2),ch[3],(1,-1))):
            a,b=(x,y+dy*k),(x+dx*k,y)
            if k<.01: o.append((x,y))
            elif dx*dy>0: o+= [a,b]
            else: o+=[b,a]
        ps=[o]
        for x0,y0,x1,y1 in cuts:
            x0,x1,y0,y1=x0*w/2,x1*w/2,y0*h/2,y1*h/2; a,b=y1-y0,x0-x1; l=math.hypot(a,b); a/=l; b/=l; k=-(a*x0+b*y0); N=[]
            for p in ps: N+=[clip(p,a,b,k-gap/2),clip(p,-a,-b,-k-gap/2)]
            ps=[p for p in N if len(p)>2 and area(p)>.01]
        def at(x,y,t):
            au=x/Ru if Ru else 0; av=y/Rv if Rv else 0; X=Ru*math.sin(au) if Ru else x; Y=Rv*math.sin(av) if Rv else y; Z=(Ru*(math.cos(au)-1) if Ru else 0)+(Rv*(math.cos(av)-1) if Rv else 0)
            nn=(n*math.cos(au)*math.cos(av)+rt*math.sin(au)+up*math.sin(av)).normalized(); return c+rt*X+up*Y+n*Z+nn*t
        for p in ps:
            b=bmesh.new(); f=b.faces.new([b.verts.new((x,y,0)) for x,y in p]); xs=[q[0] for q in p]; ys=[q[1] for q in p]
            rs=(res*min(1,max(.35,(Ru or 3)/2.2)),res*min(1,max(.35,(Rv or 3)/2.2)))
            for ax,(lo,hi,R) in enumerate(((min(xs),max(xs),rs[0]),(min(ys),max(ys),rs[1]))):
                if not(Ru,Rv)[ax]: continue
                m=max(1,math.ceil((hi-lo)/R))
                for i in range(1,m): no=(1,0,0) if ax==0 else (0,1,0); q=lo+(hi-lo)*i/m; bmesh.ops.bisect_plane(b,geom=b.verts[:]+b.edges[:]+b.faces[:],plane_co=(q,0,0) if ax==0 else (0,q,0),plane_no=no)
            r=bmesh.ops.extrude_face_region(b,geom=b.faces[:]); topv={v for v in r['geom'] if isinstance(v,bmesh.types.BMVert)}
            bottom=[f for f in b.faces if all(v not in topv for v in f.verts)]; bmesh.ops.delete(b,geom=bottom,context='FACES_ONLY'); b.verts.ensure_lookup_table(); b.edges.ensure_lookup_table()
            for v in b.verts: v.co=at(v.co.x,v.co.y,th if v in topv else -.02)
            rim=[e for e in b.edges if e.verts[0] in topv and e.verts[1] in topv and any(any(v not in topv for v in f.verts) for f in e.link_faces)]
            wall=[e for e in b.edges if (e.verts[0] in topv)!=(e.verts[1] in topv) and e.calc_face_angle(0)>.3]
            for f in b.faces: f.smooth=all(v in topv for v in f.verts) and bool(Ru or Rv)
            bmesh.ops.recalc_face_normals(b,faces=b.faces)
            # outward check: the largest top face has to look along n
            tf=max((f for f in b.faces if all(v in topv for v in f.verts)),key=lambda f:f.calc_area()); tf.normal_update()
            if tf.normal.dot(n)<0: bmesh.ops.reverse_faces(b,faces=b.faces)
            bmesh.ops.bevel(b,geom=rim+wall,offset=min(edge,th*.45),segments=2,affect='EDGES',clamp_overlap=True); s.add(b,color)
        if bolts:
            for x,y in((-1,-1),(1,-1),(1,1),(-1,1)):
                k=(bot if y<0 else top); X=x*(w/2*k-max(.16,ch[0]*.75+.06)); Y=y*(h/2-max(.16,ch[0]*.75+.06)); a0,a1=at(X,Y,th),at(X,Y,th+.1); s.cyl(a0,bolts,bolts*.86,.07,STEEL,(a1-a0).to_track_quat('Z','Y').to_euler(),6,0,.012)
        return s
    def strip(s,c,n,up,w,h,color=HOT,frame=COAL):
        """a lamp that sits in a dark frame"""
        n=Vector(n).normalized(); up=Vector(up); up=(up-n*up.dot(n)).normalized(); rt=up.cross(n); R=Matrix((rt,up,n)).transposed(); e=R.to_euler()
        s.box(c,(w+.12,h+.12,.10),frame,e,.03,seg=1); return s.box(Vector(c)+n*.035,(w,h,.05),color,e,.012,mi=1,seg=1)
    def vent(s,c,n,up,w,h,k,glow=True):
        n=Vector(n).normalized(); up=Vector(up); up=(up-n*up.dot(n)).normalized(); rt=up.cross(n); M=Matrix((rt,up,n)).transposed(); c=Vector(c)
        for q in(-1,1): s.box(c+rt*q*(w/2+.05),(.10,h+.20,.24),STEEL,M.to_euler(),.03); s.box(c+up*q*(h/2+.05),(w+.2,.10,.24),STEEL,M.to_euler(),.03)
        for i in range(k):
            y=((i+.5)/k-.5)*h; s.box(c+up*y+n*.05,(w,h/k*.72,.035),COAL,(M@Euler((-.75,0,0)).to_matrix() if False else (M@Matrix.Rotation(-.75,3,'X'))).to_euler(),.01,seg=1)
        if glow: s.box(c-n*.06,(w,h,.03),HOT,M.to_euler(),0,mi=1)
        return s
    def done(s):
        kx,ky=THICK.get(s.name,(1,1))
        for v in s.bm.verts: v.co.x*=kx; v.co.y*=ky
        me=D.meshes.new(s.name); s.bm.normal_update(); s.bm.to_mesh(me); me.polygons.foreach_set('use_smooth',[True]*len(me.polygons)); me.set_sharp_from_angle(angle=math.radians(33)); s.bm.free(); o=D.objects.new(s.name,me); bpy.context.collection.objects.link(o)
        for m in MM.values(): me.materials.append(m)
        me.color_attributes.active_color_name='Col'; return o
THICK={'armR':(1.10,1.10),'foreR':(1.22,1.18),'fistR':(1.18,1.18),'thighR':(1.22,1.18),'shinR':(1.20,1.20),'footR':(1.12,1.08),'kneeR':(1.12,1.05)}
parts=[]; P=lambda n:(parts.append(Part(n)) or parts[-1]); X,Y,Z=(1,0,0),(0,1,0),(0,0,1)
def joint(p,c,r,w,s=1):
    """a big hinge: drum, brass rings and a cap with a hexagon"""
    p.lathe(c,[(r*.80,-w/2),(r*.80,-w*.42),(r,-w*.38),(r,-w*.16),(r*.88,-w*.12),(r*.88,w*.12),(r,w*.16),(r,w*.38),(r*.80,w*.42),(r*.80,w/2)],STEEL,(0,H,0),30)
    p.cyl((c[0]+s*(w/2+.02),c[1],c[2]),r*.62,r*.56,.12,BRASS,(0,s*H,0),24); p.cyl((c[0]+s*(w/2+.09),c[1],c[2]),r*.30,r*.27,.10,COAL,(0,s*H,0),6)
# ================= pelvis
p=P('pelvis'); p.box((0,0,-.02),(2.1,1.35,.85),COAL,bev=.2,taper=(.9,.9)); p.lathe((0,0,.70),[(.98,-.32),(1.06,-.22),(1.06,-.10),(.90,-.06),(.90,.10),(1.0,.14),(1.0,.26),(.8,.32)],COAL,n=30)
p.plate((0,.74,-.45),(0,1,.10),Z,1.35,1.75,1.3,0,.13,RED,(.38,.38,.16,.16),1.25,.62,((-2,.42,2,.42),),bolts=.05); p.plate((0,.92,.02),(0,1,.18),Z,.62,.70,.9,0,.10,BONE,(.2,.2,.1,.1),1.2,.7)
p.plate((0,-.72,-.35),(0,-1,.12),Z,1.6,1.45,1.6,0,.12,RED,(.4,.4,.15,.15),1.15,.7,((-2,.3,2,.3),),bolts=.05)
for s in p.both():
    joint(p,(s*1.36,0,-.3),.74,.82,s); p.plate((s*1.02,.60,.18),(s*.50,1,.35),Z,1.10,.95,1.1,1.6,.12,RED,(.3,.3,.12,.12),1.1,.8); p.plate((s*1.45,.05,.55),(s*.55,0,1),(0,1,0),1.15,1.5,1.2,1.4,.13,RED,(.3,.3,.3,.3),cuts=((-2,-.25,2,-.25),),bolts=.05)
    p.plate((s*1.0,-.62,.12),(s*.45,-1,.3),Z,1.0,.95,1.1,1.6,.12,COAL,(.25,.25,.12,.12)); p.tube([(s*.45,.72,.45),(s*.85,1.02,.15),(s*1.12,.72,-.35)],.07); p.tube([(s*.35,-.7,.5),(s*.8,-1.02,.1),(s*1.1,-.7,-.45)],.08)
# ================= torso, hunched and very wide
t=P('torso'); t.lathe((0,-.05,.55),[(.82,-.55),(.95,-.45),(.80,-.35),(.95,-.22),(.80,-.10),(.98,.04),(.84,.16),(1.05,.32),(.95,.5)],COAL,n=26)
t.box((0,-.15,1.55),(2.5,1.55,1.2),COAL,bev=.25,taper=(1.35,1.15)); t.box((0,-.15,2.55),(3.9,1.95,1.7),COAL,bev=.45,taper=(1.05,.80),seg=3)
for s in t.both():
    # chest: a big shell in three plates, a second layer at the shoulder, a dark one below
    t.plate((s*1.52,.93,2.72),(s*.34,1,.14),(s*-.10,0,1),1.85,1.75,2.3,2.6,.17,RED,(.55,.18,.40,.22),1.05,.86,((-2,-.42,2,-.12),(.35,-.3,.55,2)),bolts=.055)
    t.plate((s*1.80,1.02,3.32),(s*.38,1,.55),(s*-.1,0,1),1.45,.72,2.0,1.4,.12,RED,(.25,.12,.2,.2),.9,1.05); t.strip((s*1.45,1.245,3.02),(s*.34,1,.2),(s*-.06,0,1),1.05,.085)
    t.plate((s*1.22,.98,1.50),(s*.35,1,-.18),(s*-.16,0,1),1.25,.85,1.8,2.2,.14,RED,(.34,.2,.12,.3),1.2,.72,((.1,-2,.3,2),),bolts=.045)
    for k in range(3): t.plate((s*(.46-.03*k),.86+.05*k,.98-.36*k),(s*.32,1,.12),(s*-.05,0,1),.78-.07*k,.42,1.2,1.4,.10,BONE if k==0 else STEEL,(.12,.12,.06,.06),1,.86)
    # ribs around the side
    for k in range(4): t.plate((s*(1.62+.13*k),-.12,1.15+.42*k),(s*1,.05,-.18),(0,0,1),1.75,.40,1.25,1.5,.11,STEEL if k%2 else COAL,(.12,.12,.08,.08),1,.92)
    # shoulder drum
    t.lathe((s*2.62,-.05,3.0),[(.80,-.60),(1.10,-.52),(1.14,-.36),(1.14,-.20),(.94,-.14),(.94,.10),(1.04,.16),(1.04,.44),(.86,.50),(.80,.60)],STEEL,(0,s*H,0),34); t.lathe((s*2.38,-.05,3.0),[(1.18,-.09),(1.22,-.05),(1.22,.05),(1.18,.09)],BRASS,(0,H,0),34)
    # collar and back
    t.plate((s*1.05,.30,3.62),(s*.45,.35,1),(0,1,0),1.35,1.45,1.5,1.6,.15,RED,(.35,.35,.35,.35),.85,1.1,((-2,-.1,2,.1),),bolts=.05); t.plate((s*1.15,-.85,3.35),(s*.35,-.75,1),(0,1,.6),1.5,1.25,1.7,1.5,.14,RED,(.3,.3,.2,.2),1,1,((0,-2,.15,2),))
    t.plate((s*1.35,-1.08,2.35),(s*.28,-1,-.05),(0,0,1),1.35,1.6,1.9,2.6,.14,RED,(.4,.3,.2,.2),1.1,.8,((-2,.2,2,.32),),bolts=.05)
    t.tube([(s*.5,.95,.15),(s*1.15,1.08,.55),(s*1.72,.78,1.1),(s*2.05,.62,2.0),(s*2.2,.72,2.7)],.10); t.tube([(s*.42,.80,.05),(s*1.25,.82,.35),(s*1.90,.45,1.0),(s*2.12,.40,1.9)],.065,BRASS); t.tube([(s*.6,-.8,.1),(s*1.4,-1.12,.6),(s*1.75,-1.22,1.5),(s*1.9,-1.0,2.4)],.12)
    for k in range(2):                                      # exhaust stacks: turned pipes with a burnt mouth
        x=s*(.72+k*.70); t.lathe((x,-1.52,3.35-k*.28),[(.24,-1.1),(.30,-1.05),(.30,-.85),(.25,-.80),(.25,.35),(.31,.40),(.31,.58),(.26,.62),(.26,.86),(.35,.92),(.35,1.22),(.30,1.28),(.23,1.28),(.21,1.05)],COAL if k else STEEL,(.24,0,0),20); t.cyl((x,-1.80,4.50-k*.28),.21,.21,.04,HOT,(.24,0,0),14,1,0); t.cyl((x,-1.46,3.12-k*.28),.33,.33,.10,BRASS,(.24,0,0),20)
t.vent((0,-1.32,2.25),(0,-1,0),Z,1.05,1.45,6)
for k in range(5): t.box((0,-1.02-.05*k*(1-k/5),.35+k*.32),(.46,.42,.24),STEEL,(-.12+.05*k,0,0),.06,(.8,.8)); t.box((0,-1.26-.05*k*(1-k/5),.38+k*.32),(.14,.30,.20),BONE,(-.35,0,0),.03,(.6,.5),(0,-.2))
t.lathe((0,1.10,2.05),[(1.10,-.35),(1.10,-.02),(1.02,.04),(1.02,.10),(.94,.14),(.94,.22),(.84,.24),(.84,-.05)],STEEL,(-H,0,0),44); t.lathe((0,1.20,2.05),[(1.17,-.08),(1.20,-.04),(1.20,.04),(1.17,.08),(1.06,.08)],BRASS,(-H,0,0),44)
for i in range(9):                                          # the nine cells: lamps in a ring around the core
    a=math.pi/2-(i-4)*.52; c=(math.cos(a)*1.32,1.36,2.05+math.sin(a)*1.32); t.lathe(c,[(.21,-.22),(.21,.06),(.17,.10),(.15,.10),(.15,.04)],COAL,(-H,0,0),16); t.cyl((c[0],1.46,c[2]),.135,.12,.08,((i+.5)/9,0,0),(H,0,0),14,2,0)
t.lathe((0,.42,3.72),[(.80,-.30),(.86,-.20),(.70,-.14),(.78,-.04),(.62,.02),(.70,.12),(.56,.20)],COAL,(-.30,0,0),26)
for s in t.both(): t.tube([(s*.55,.95,3.2),(s*.72,1.02,3.75),(s*.45,.95,4.1)],.07,BRASS)
# ================= iris over the core: three heavy petals, moved by the game
for i in range(3):
    q=P(f'petal{i}'); a=i*2*math.pi/3; b=bmesh.new(); n=9; ring=[]
    for y,k0 in((.0,1),(.13,1),(.24,.72)):
        ring.append([b.verts.new((math.cos(a)*.05,y,math.sin(a)*.05))]+[b.verts.new((math.cos(a+(k/(n-1)-.5)*2.05*(1 if k0==1 else .86))*.88*k0,y,math.sin(a+(k/(n-1)-.5)*2.05*(1 if k0==1 else .86))*.88*k0)) for k in range(n)])
    m=len(ring[0]); b.faces.new(ring[2])
    for r0,r1 in((0,1),(1,2)):
        for k in range(m): b.faces.new((ring[r0][k],ring[r0][(k+1)%m],ring[r1][(k+1)%m],ring[r1][k]))
    bmesh.ops.recalc_face_normals(b,faces=b.faces); 
    if max(b.faces,key=lambda f:f.calc_area()).normal.y<0: bmesh.ops.reverse_faces(b,faces=b.faces)
    bmesh.ops.bevel(b,geom=[e for e in b.edges if e.calc_face_angle(0)>.4],offset=.022,segments=2,affect='EDGES'); q.add(b,RED); q.box((math.cos(a)*.46,.27,math.sin(a)*.46),(.11,.09,.40),BONE,(0,H-a,0),.025); q.cyl((math.cos(a)*.74,.17,math.sin(a)*.74),.06,.05,.08,STEEL,(H,0,0),6,0,.01)
c=P('core'); c.ball((0,0,0),.74,HOT,1,(1,.55,1))
for i in range(6): a=i*math.pi/3; c.box((math.cos(a)*.62,.24,math.sin(a)*.62),(.09,.30,.34),COAL,(0,H-a,0),.02)
# ================= head: a skull of plates around one burning slit, with a jaw
h=P('head'); h.lathe((0,-.10,-.15),[(.46,-.36),(.52,-.28),(.42,-.22),(.50,-.12),(.42,-.04),(.50,.06),(.42,.14),(.48,.26)],COAL,n=22); h.box((0,.20,.42),(1.15,1.45,.72),COAL,(-.06,0,0),.18,(.78,.74),(0,-.06),seg=3)
h.plate((0,.30,.93),(0,.22,1),(0,-1,.2),1.05,1.45,.85,2.2,.12,RED,(.30,.30,.16,.16),.72,1,((-2,.15,2,.15),(0,-2,0,.15))); h.plate((0,-.42,.82),(0,-.75,1),(0,-1,-.6),.80,.65,.8,1,.10,COAL,(.2,.2,.2,.2))
h.plate((0,1.06,.66),(0,1,.45),Z,1.22,.34,.95,0,.17,RED,(.05,.05,.14,.14),.8,1.05,((0,-2,0,2),)); h.strip((0,1.035,.415),(0,1,0),Z,1.0,.115)
h.plate((0,1.00,.12),(0,1,-.12),Z,1.02,.40,.75,0,.15,STEEL,(.24,.24,.05,.05),1,.72,((-.42,-2,-.36,2),(.42,-2,.36,2))); h.box((0,.72,-.10),(.80,.62,.20),COAL,(.18,0,0),.06)
for k in range(6): h.box(((k-2.5)*.135,1.13,.06),(.055,.07,.25),BONE,(.12,0,0),.012,seg=1)
for s in h.both():
    h.plate((s*.62,.38,.50),(s*1,.22,.18),(0,.05,1),1.15,.78,1.3,1.1,.12,RED,(.22,.30,.12,.25),.85,1,((.1*s,-2,.35*s,2),),bolts=.035); h.plate((s*.60,-.35,.42),(s*1,-.35,.1),Z,.75,.66,.9,1,.10,COAL,(.15,.15,.15,.15))
    h.lathe((s*.74,.28,.28),[(.20,-.06),(.23,.0),(.23,.08),(.17,.12),(.09,.12),(.09,.04)],BRASS,(0,s*H,0),20)
    h.box((s*.72,-.66,1.02),(.13,.24,1.15),BONE,(.92,s*.30,0),.035,(.5,.30)); h.box((s*.50,-.72,1.08),(.09,.16,.80),STEEL,(.95,s*.14,0),.025,(.5,.35)); h.tube([(s*.38,-.05,-.35),(s*.62,.35,-.18),(s*.50,.70,.02)],.045,BRASS)
# ================= limbs: only the right side is built, the left one is its mirror
s=1; a=P('armR'); joint(a,(0,0,0),.68,1.05); a.box((.02,0,-1.25),(.72,.78,2.1),COAL,bev=.16,taper=(1,1),seg=2)
# shoulder guard: three shells that overlap like scales
a.plate((.42,0,.62),(.62,0,1),(0,1,0),2.15,2.35,1.45,1.55,.18,RED,(.5,.5,.5,.5),1,1,((-.15,-2,-.15,2),(-.15,.0,2,.0)),bolts=.07); a.plate((.98,0,.14),(1,0,.28),(0,1,0),1.10,2.25,1.4,1.5,.15,RED,(.42,.42,.35,.35),1,1,((-2,.0,2,.0),)); a.plate((1.08,0,-.42),(1,0,-.05),(0,1,0),.90,1.85,1.6,1.35,.12,COAL,(.35,.35,.25,.25))
a.plate((.20,.98,.35),(.25,1,.35),Z,1.55,1.05,1.7,1.3,.14,RED,(.45,.3,.25,.25),.9,1); a.strip((.34,1.10,.10),(.28,1,.12),Z,.85,.085); a.plate((.20,-.98,.35),(.25,-1,.35),Z,1.55,1.05,1.7,1.3,.14,RED,(.45,.3,.25,.25),.9,1)
for k,y in enumerate((-.72,0,.72)): a.box((1.05-.10*abs(k-1),y,1.18-.12*abs(k-1)),(.15,.34,1.15-.22*abs(k-1)),BONE,(0,.62,0),.035,(.35,.25),(0,0)); a.cyl((.78-.08*abs(k-1),y,.86-.1*abs(k-1)),.24,.20,.16,STEEL,(0,.62,0),12)
a.plate((.44,.02,-1.45),(1,0,0),Z,1.15,1.65,.75,0,.13,RED,(.25,.25,.18,.18),1,.88,((-2,-.35,2,-.35),),bolts=.045); a.plate((.02,.46,-1.40),(0,1,0),Z,.70,1.35,.7,0,.11,STEEL,(.14,.14,.14,.14),1,.9); a.plate((-.02,-.46,-1.40),(0,-1,0),Z,.70,1.35,.7,0,.11,COAL,(.14,.14,.14,.14),1,.9)
a.piston((-.42,.40,-.45),(-.40,.55,-2.35),.12); a.piston((-.42,-.40,-.45),(-.40,-.50,-2.30),.12); a.tube([(.05,-.70,-.35),(.30,-.86,-1.25),(.05,-.62,-2.35)],.09); a.tube([(.2,.72,-.35),(.05,.82,-1.2),(.1,.66,-2.3)],.06,BRASS)
f=P('foreR'); joint(f,(0,0,0),.62,1.25); f.box((0,.02,-1.55),(1.0,1.05,2.25),COAL,bev=.22,taper=(.85,.85),seg=2)
f.plate((.60,.05,-1.50),(1,0,.06),Z,1.65,2.45,1.05,5,.17,RED,(.30,.30,.45,.45),.86,1.04,((-2,.36,2,.36),(.0,-2,.0,.36)),bolts=.06); f.plate((.70,.05,-.62),(1,0,.30),Z,1.35,.85,1.0,1.5,.14,RED,(.15,.15,.4,.4),.7,1); f.plate((0,.66,-1.60),(0,1,.05),Z,1.10,2.15,.95,5,.15,RED,(.28,.28,.32,.32),.85,1,((-2,-.38,2,-.38),),bolts=.05)
f.strip((0,.845,-1.32),(0,1,.05),Z,.12,1.15); f.plate((-.55,.05,-1.60),(-1,0,.04),Z,1.25,2.0,1.0,5,.12,COAL,(.25,.25,.25,.25),.85,1,((-2,0,2,0),)); f.vent((0,-.62,-1.55),(0,-1,0),Z,.62,1.35,6); f.plate((.40,-.62,-1.55),(.55,-1,0),Z,.42,1.9,.6,0,.12,STEEL,(.1,.1,.1,.1)); f.plate((-.40,-.62,-1.55),(-.55,-1,0),Z,.42,1.9,.6,0,.12,STEEL,(.1,.1,.1,.1))
f.lathe((0,.05,-2.76),[(.60,-.16),(.66,-.10),(.66,.02),(.56,.06),(.56,.12),(.62,.16)],BRASS,n=26); f.tube([(-.35,.60,-.35),(-.62,.72,-1.2),(-.50,.62,-2.5)],.07); f.box((.92,.05,-.10),(.16,.62,1.10),BONE,(0,.42,0),.04,(.4,.3))
g=P('fistR'); g.lathe((0,0,.02),[(.46,-.24),(.54,-.16),(.46,-.08),(.54,.0),(.46,.08),(.54,.16),(.48,.24)],COAL,n=24); g.box((0,.02,-.62),(1.22,.92,.95),COAL,bev=.2,taper=(.82,.9),seg=2)
g.plate((0,-.42,-.58),(0,-1,.12),Z,1.38,1.05,1.2,1.6,.15,RED,(.2,.2,.3,.3),.78,1,((-2,-.35,2,-.35),(0,-2,0,-.35)),bolts=.05); g.plate((.58,.05,-.55),(1,0,.1),Z,.95,.80,.9,0,.12,RED,(.15,.15,.25,.25),.8,1); g.plate((0,.44,-.55),(0,1,0),Z,1.0,.75,1,0,.10,STEEL,(.18,.18,.18,.18))
def finger(p,b,d,side,k,L=(.62,.52,.50),bend=(.35,.62,.55)):
    """three links with hinges and a claw; bends forward around x"""
    M=Matrix.Rotation(d,3,'Y')@Matrix.Rotation(side,3,'Z'); q=Vector(b); an=0
    for i in range(3):
        an+=bend[i]; R=M@Matrix.Rotation(an,3,'X'); dn=R@Vector((0,0,-1)); w=(.34-.045*i)*k; p.cyl(q,w*.62,w*.62,w*1.10,STEEL,(M@Matrix.Rotation(H,3,'Y')).to_euler(),16); m=q+dn*L[i]*k*.52
        if i<2: p.box(m,(w*.80,w*.86,L[i]*k*.92),COAL,R.to_euler(),.05,(1.05,1.05)); p.plate(m+R@Vector((0,-w*.42,0)),R@Vector((0,-1,0)),R@Vector((0,0,1)),w*1.10,L[i]*k*.82,w*.75,0,.07,RED if i==0 else STEEL,(.05,.05,.07,.07),1.05,.92)
        else: p.box(m,(w*.66,w*.80,L[i]*k*1.15),BONE,(R@Matrix.Rotation(math.pi,3,'X')).to_euler(),.035,(.28,.30),(0,-.30))
        q=q+dn*L[i]*k
for k in(-1.5,-.5,.5,1.5): finger(g,(k*.345,.10,-1.06),k*-.07,0,1.0)
finger(g,(-.62,.18,-.62),.55,-1.15,.98,(.55,.50,.46),(.25,.55,.5))
l=P('thighR'); joint(l,(0,0,0),.70,.92); l.box((0,0,-1.55),(.88,.92,2.35),COAL,bev=.2,seg=2)
l.plate((.02,.52,-1.38),(0,1,.06),Z,1.35,2.15,.95,4,.17,RED,(.35,.35,.40,.40),.86,1,((-2,.30,2,.30),(0,-2,0,.30)),bolts=.055); l.plate((.54,0,-1.42),(1,0,.04),Z,1.10,1.9,.95,4,.14,RED,(.25,.25,.35,.35),.85,1,((-2,-.1,2,.12),),bolts=.05); l.plate((0,-.50,-1.42),(0,-1,0),Z,1.0,1.8,.9,0,.12,COAL,(.25,.25,.25,.25),1,.85,((-2,.2,2,.2),)); l.plate((-.48,0,-1.55),(-1,0,0),Z,.85,1.5,.9,0,.10,STEEL,(.2,.2,.2,.2))
l.piston((.48,-.52,-.55),(.42,-.58,-2.65),.13); l.piston((-.42,-.50,-.55),(-.40,-.55,-2.65),.13); l.tube([(-.35,.55,-.45),(-.62,.62,-1.4),(-.40,.52,-2.6)],.08); l.plate((.0,.60,-.38),(0,1,.5),Z,1.0,.62,.8,1,.12,BONE,(.2,.2,.2,.2),.8,1)
k=P('shinR'); joint(k,(0,0,0),.64,1.45); k.box((0,-.05,-1.60),(.90,.95,2.45),COAL,bev=.2,taper=(1,.95),seg=2)
k.plate((0,.52,-1.72),(0,1,-.04),Z,1.42,2.25,.95,5,.18,RED,(.34,.34,.46,.46),.90,1,((-2,.34,2,.34),(-2,-.42,2,-.42)),bolts=.06); k.plate((0,.72,-.62),(0,1,.32),Z,.98,1.02,.85,1.5,.16,BONE,(.26,.26,.32,.32),.75,1); k.strip((0,.745,-1.92),(0,1,-.04),Z,.11,.62)
for q in(-1,1): k.plate((q*.55,-.02,-1.65),(q,0,.02),Z,1.05,1.95,.95,5,.13,RED if q>0 else COAL,(.25,.25,.32,.32),.88,1,((-2,-.15,2,.05),),bolts=.045); k.piston((q*.42,-.62,-.55),(q*.34,-.74,-2.80),.12)
k.vent((0,-.60,-1.55),(0,-1,0),Z,.50,1.30,5); k.plate((0,-.50,-2.45),(0,-1,-.1),Z,.9,.55,.8,0,.12,STEEL,(.15,.15,.15,.15)); k.tube([(-.58,.40,-.35),(-.76,.42,-1.4),(-.55,.38,-2.6)],.065,BRASS)
j=P('kneeR'); j.ball((0,.18,0),.60,HOT,1,(1,.8,1)); j.lathe((0,.18,0),[(.60,-.18),(.71,-.14),(.71,.14),(.60,.18)],COAL,(0,H,0),26)
for q in range(4): aa=q*H+.78; j.box((0,.18+math.cos(aa)*.6,math.sin(aa)*.6),(1.1,.20,.20),STEEL,(aa,0,0),.04)
o=P('footR'); joint(o,(0,0,0),.48,1.15); o.box((0,.10,-.45),(1.35,2.1,.52),COAL,bev=.16,taper=(.78,.75),shear=(0,-.05))
o.plate((0,.72,-.12),(0,.55,1),(0,1,-.5),1.25,1.35,1.0,1.8,.15,RED,(.22,.22,.18,.18),.88,1,((-2,.10,2,.10),),bolts=.05); 
for q in(-1,1): o.plate((q*.66,.10,-.40),(q,0,.30),(0,1,0),.62,1.75,1.4,3,.12,RED if q>0 else STEEL,(.15,.15,.15,.15),.9,1,((-2,.1,2,.1),)); o.piston((q*.34,.42,.35),(q*.36,1.05,-.22),.08)
for q in(-1,0,1): o.box((q*.50,1.30,-.52),(.42,.72,.44),STEEL,(-.08,0,0),.09,(.86,.8)); o.plate((q*.50,1.34,-.30),(0,.25,1),(0,1,0),.44,.62,.5,0,.07,RED,(.08,.08,.08,.08)); o.box((q*.52,1.86,-.58),(.30,.62,.30),BONE,(-H-.12,0,0),.045,(.35,.4),(0,-.22))
o.box((0,-1.12,-.50),(.72,.62,.46),STEEL,(.1,0,0),.1,(.8,.6)); o.box((0,-1.45,-.52),(.36,.45,.34),BONE,(H,0,0),.05,(.4,.4),(0,-.2))
pod=P('pod'); pod.box((0,0,.55),(1.45,1.5,1.0),COAL,bev=.12); pod.plate((0,.02,1.08),(0,0,1),Y,1.75,1.65,2.2,0,.12,RED,(.25,.25,.25,.25),1,1,((0,-2,0,2),),bolts=.05)
for q in(-1,1): pod.plate((q*.74,0,.55),(q,0,0),Z,1.5,.95,0,0,.11,RED,(.2,.2,.2,.2),1,1,((-2,0,2,0),),bolts=.045)
for i in range(3):
    for j2 in range(3): x,z=(i-1)*.44,.55+(j2-1)*.31; pod.lathe((x,.80,z),[(.17,-.12),(.17,.10),(.15,.13),(.12,.13),(.12,.02)],STEEL,(-H,0,0),14); pod.cyl((x,.86,z),.10,.02,.14,HOT,(-H,0,0),10,1,0)
O={q.name:q.done() for q in parts}
print('TRIS one side',sum(len(f.vertices)-2 for o in O.values() for f in o.data.polygons),{n:sum(len(f.vertices)-2 for f in o.data.polygons) for n,o in O.items()})
exec(open(__file__.replace('build_nine.py','bake_nine.py')).read())
