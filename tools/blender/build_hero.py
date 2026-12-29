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
M=dict(armor=mat('armor',(58,64,74),.38,.9),armor2=mat('armor2',(128,136,148),.34,.9),core=mat('core',(90,200,255),.2,0,3),helm=mat('helm',(58,64,74),.38,.9),helm2=mat('helm2',(128,136,148),.34,.9),helmglow=mat('helmglow',(120,220,255),.3,0,3),visor=mat('visor',(20,60,110),.06,.6),suit=mat('suit',(28,92,168),.22,1),canvas=mat('canvas',(150,120,78),.92),jacket=mat('jacket',(48,74,84),.82), trim=mat('trim',(205,196,176),.8), pants=mat('pants',(74,66,58),.9),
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
parts.append(region(lambda co,b:b in('thigh_l','thigh_r','calf_l','calf_r','pelvis') and .27<co.z<1.02,'Pants','suit',
    lambda co:.009,7,.01))
parts.append(region(lambda co,b:(b.startswith(('foot','ball','calf'))) and co.z<.335,'Boots','suit',lambda co:.010,26,0))
parts.append(region(lambda co,b:abs(co.x)>.585 and not b.startswith('upper'),'Gloves','suit',lambda co:.0012+.009*max(0,min(1,(.72-abs(co.x))/.06)),1,.004))
# trim bands: cuffs and jacket hem
0 and parts.append(region(lambda co,b:.628<abs(co.x)<.676 and b.startswith(('lower','hand')),'Cuffs','dark',.026,3,.008))

SKIN=body.copy(); SKIN.data=body.data.copy()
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


# ---- armour: plates cut cleanly out of the body's own surface, so they follow every movement
HEADSRC=None
def plate(name,m,bones,cuts,off,thick=.012,smooth=10,keep=None,src=None,flare=None):
    """cuts: (point, outward normal) planes; everything beyond a plane is removed"""
    o=(src or SKIN).copy(); o.data=(src or SKIN).data.copy(); o.name=name; bpy.context.collection.objects.link(o); o.data.materials.clear(); o.data.materials.append(M[m])
    doms=[dom(v) for v in o.data.vertices]; bm=bmesh.new(); bm.from_mesh(o.data); bm.verts.ensure_lookup_table()
    ok=[doms[v.index].startswith(bones) for v in bm.verts]
    bmesh.ops.delete(bm,geom=[f for f in bm.faces if not any(ok[v.index] for v in f.verts)],context='FACES')
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004)
    for _ in range(smooth): bmesh.ops.smooth_vert(bm,verts=[v for v in bm.verts if not v.is_boundary],factor=.5,use_axis_x=True,use_axis_y=True,use_axis_z=True)
    bm.normal_update(); mv=[(v,v.normal.copy()) for v in bm.verts]
    for v,n in mv: v.co+=n*(off(v.co) if callable(off) else off)
    for p,n in cuts: bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=Vector(p),plane_no=Vector(n),clear_outer=True)
    if keep: bmesh.ops.delete(bm,geom=[f for f in bm.faces if not keep(f.calc_center_median())],context='FACES')
    bmesh.ops.delete(bm,geom=[v for v in bm.verts if not v.link_faces],context='VERTS'); bm.normal_update()
    if thick and bm.faces:
        ns={v:v.normal.copy() for v in bm.verts}
        # a chamfer first, then the wall: gives a bright edge that reads as thick metal
        e1=bmesh.ops.extrude_edge_only(bm,edges=[e for e in bm.edges if e.is_boundary]); v1=[g for g in e1['geom'] if isinstance(g,bmesh.types.BMVert)]
        cen={}
        for v in v1:
            near=[e.other_vert(v) for e in v.link_edges if e.other_vert(v) in ns]; n=ns[near[0]] if near else Vector((0,0,1))
            out=Vector(); 
            if near:
                for f in near[0].link_faces: 
                    if all(w in ns for w in f.verts): out+=near[0].co-f.calc_center_median()
            out-=n*out.dot(n); out=out.normalized() if out.length else out; cen[v]=n; v.co+=out*.005-n*.005
        e2=bmesh.ops.extrude_edge_only(bm,edges=[e for e in bm.edges if e.is_boundary and all(v in cen for v in e.verts)])
        for v in [g for g in e2['geom'] if isinstance(g,bmesh.types.BMVert)]:
            near=[e.other_vert(v) for e in v.link_edges if e.other_vert(v) in cen]
            if near: v.co-=cen[near[0]]*thick
        bm.normal_update()
        for e in bm.edges: e.smooth=not(len(e.link_faces)==2 and e.calc_face_angle(0)>(1.0 if name.startswith('Forearm') else .45))
    bm.to_mesh(o.data); bm.free()
    for p in o.data.polygons: p.use_smooth=True
    parts.append(o); return o
def X(x,s=1): return ((x*s,0,0),(s,0,0))       # keep inside of x
def Xi(x,s=1): return ((x*s,0,0),(-s,0,0))     # keep outside of x
def Yb(y): return ((0,y,0),(0,1,0))            # keep the front
def Yf(y): return ((0,y,0),(0,-1,0))           # keep the back
def Zt(z,k=0): return ((0,0,z),(k,0,1))
def Zb(z,k=0): return ((0,0,z),(k,0,-1))
SP=('spine','clavicle','upperarm','neck','pelvis')
for s in(-1,1):
    sd='_l' if s>0 else '_r'
    plate('Chest'+sd,'armor',SP,[Xi(.010,s),X(.172,s),Yb(-.005),Zt(1.462,s*.28),Zb(1.262,-s*.55)],.046,.030,16)
    plate('ChestTop'+sd,'armor2',SP,[Xi(.060,s),X(.150,s),Yb(-.02),Zt(1.478,s*.28),Zb(1.412,-s*.25)],.056,.012,16)
    plate('ChestLine'+sd,'glow',SP,[Xi(.052,s),X(.158,s),Yb(-.03),Zt(1.352,s*.50),Zb(1.343,-s*.50)],.0485,.004,16)
    plate('Rib'+sd,'armor',SP,[Xi(.085,s),Zt(1.235,s*.35),Zb(1.135,-s*.35),Yf(-.10),Yb(.10)],.030,.018,10)
    plate('RibLine'+sd,'glow',SP,[Xi(.10,s),Zt(1.190,s*.35),Zb(1.183,-s*.35),Yf(-.07),Yb(.07)],.0325,.004,10)
    plate('Hip'+sd,'armor',('pelvis','thigh'),[Xi(.075,s),Zt(1.0),Zb(.885,s*.35),Yf(-.10),Yb(.115)],.040,.020,12)
    plate('HipLine'+sd,'glow',('pelvis','thigh'),[Xi(.09,s),Zt(.948,s*.2),Zb(.941,-s*.2),Yf(-.07),Yb(.09)],.0425,.004,12)
    # shoulders: two overlapping heavy shells
    plate('Pauldron'+sd,'armor2',('clavicle','upperarm','spine_03'),[Xi(.170,s),X(.300,s),((0,0,1.452),(0,0,-1))],lambda co:.062-.09*abs(abs(co.x)-.225),.026,18)
    plate('PauldronLow'+sd,'armor',('upperarm',),[Xi(.285,s),X(.375,s),((0,0,1.455),(0,0,-1))],.036,.016,12)
    plate('PauldronLine'+sd,'glow',('clavicle','upperarm','spine_03'),[Xi(.272,s),X(.281,s),((0,0,1.475),(0,0,-1))],lambda co:.0645-.09*abs(abs(co.x)-.225),.004,18)
    # forearms: a full guard with an open light slot
    plate('Forearm'+sd,'armor',('lowerarm',),[Xi(.468,s),X(.640,s)],lambda co:.030+.07*(abs(co.x)-.468),.018,8)
    plate('ForearmTop'+sd,'armor2',('lowerarm',),[Xi(.490,s),X(.622,s),((0,0,1.500),(0,0,-1))],lambda co:.040+.07*(abs(co.x)-.468),.010,8)
    plate('ForearmLine'+sd,'glow',('lowerarm',),[Xi(.505,s),X(.606,s),((0,.052,0),(0,-1,0)),((0,.062,0),(0,1,0)),((0,0,1.49),(0,0,-1))],lambda co:.0425+.07*(abs(co.x)-.468),.004,8)
    # legs
    plate('Thigh'+sd,'armor',('thigh',),[Xi(.02,s),Zt(.862,-s*.25),Zb(.632,s*.2),Yb(.085)],lambda co:.036,.022,12)
    plate('ThighTop'+sd,'armor2',('thigh',),[Xi(.055,s),Zt(.835,-s*.25),Zb(.735,-s*.5),Yb(.01)],.046,.012,12)
    plate('ThighLine'+sd,'glow',('thigh',),[Xi(.10,s),Zt(.830),Zb(.655),((0,.006,0),(0,-1,0)),((0,.015,0),(0,1,0))],.0385,.004,12)
    plate('Shin'+sd,'armor',('calf',),[Zt(.462),Zb(.135),Yb(.060)],lambda co:.032+.05*max(0,co.z-.28),.018,10)
    plate('ShinTop'+sd,'armor2',('calf',),[Zt(.440),Zb(.215),Yb(-.012),Xi(.065,s),X(.165,s)],.050,.014,10,keep=lambda c,s=s:c.x*s>0)
    plate('ShinLine'+sd,'glow',('calf',),[Zt(.41),Zb(.185),Xi(.02,s),((0,.030,0),(0,-1,0)),((0,.038,0),(0,1,0))],.0365,.004,10,keep=lambda c,s=s:c.x*s>.115)
    plate('Calf'+sd,'armor',('calf',),[Zt(.40),Zb(.20),Yf(.070)],.028,.010,10)
    plate('Foot'+sd,'armor',('foot','ball'),[Zt(.118),Yb(.02)],lambda co:.026+(.010 if co.z<.035 else 0),.012,20)
    plate('Heel'+sd,'armor2',('foot','calf'),[Zt(.120),Yf(.045)],.032,.012,20)
    def cap(c,sx,sy,sz,rot=0):
        def f(bm): bmesh.ops.create_uvsphere(bm,u_segments=6,v_segments=6,radius=1,matrix=Matrix.Translation(c)@Matrix.Rotation(rot,4,'Y')@Matrix.Diagonal((sx,sy,sz,1)))
        return f
    prim('Knee'+sd,'armor2','calf'+sd,cap((s*.114,-.030,.535),.064,.052,.082),.007,2)
    prim('KneeGlow'+sd,'glow','calf'+sd,box((s*.114,-.083,.535),(.012,.006,.050)),.002)
    prim('Holster'+sd,'armor','thigh'+sd,box((s*.222,.030,.850),(.034,.080,.150),(0,s*-.05,0)),.010)
for i,(zt,zb) in enumerate(((1.232,1.178),(1.170,1.116),(1.108,1.054))):
    plate(f'Abs{i}','armor',SP,[X(.090-.006*i),Xi(-.090+.006*i),Yb(-.04),Zt(zt),Zb(zb)],.030,.016,10)
plate('Cod','armor',('pelvis','thigh'),[X(.058),Xi(-.058),Zt(1.010),Zb(.860),Yb(-.01)],.024,.014,14)
plate('Seat','armor',('pelvis','thigh'),[X(.13),Xi(-.13),Zt(1.000),Zb(.880),Yf(.085)],.028,.014,14)
plate('Back','armor',SP,[X(.165),Xi(-.165),Yf(.075),Zt(1.480),Zb(1.150)],.036,.020,14)
# gauntlets: a shell over every finger joint, knuckle guard, plate on the back of the hand, wrist collar
def joint(n): return arm.matrix_world@arm.data.bones[n].head_local
def shell(bm,a,b,up,r0,r1,th,span=1.75,ridge=0.0,ext=0.0,n=9):
    d=(b-a); L=d.length; d.normalize(); up=(up-d*up.dot(d)).normalized(); sd=d.cross(up); a=a-d*ext; L+=ext; rows=[]
    prof=[(0,0,1),(.0,1,1),(.22,1.0+ridge,1),(.40,1,1),(.82,1,1),(1.0,.72,1),(1.0,0,1)]
    for t,k,_ in prof:
        r=r0+(r1-r0)*t; row=[]
        for i in range(n):
            q=(i/(n-1)-.5)*2*span; f=1-.0*abs(q); flat=1/max(abs(math.cos(q)),abs(math.sin(q)),.80); rr=(r+th*k)*min(1.10,flat); row.append(bm.verts.new(a+d*(L*t)+(up*math.cos(q)+sd*math.sin(q))*rr))
        rows.append(row)
    for i in range(len(rows)-1):
        for j in range(n-1): bm.faces.new((rows[i][j],rows[i][j+1],rows[i+1][j+1],rows[i+1][j]))
    for e in(0,n-1): bm.faces.new([r[e] for r in rows])
for s in(-1,1):
    sd='_l' if s>0 else '_r'; Z_=Vector((0,0,1)); X_=Vector((s,0,0))
    for fi,(f,r) in enumerate((('index',.0128),('middle',.0130),('ring',.0124),('pinky',.0112),('thumb',.0142))):
        J=[joint(f'{f}_0{k}{sd}') for k in(1,2,3)]; J.append(J[2]+(J[2]-J[1]).normalized()*(.024 if f!='pinky' else .020)); up=Z_ if f!='thumb' else (Z_*.75+Vector((0,-.65,0))).normalized()
        for k in range(3 if f!='thumb' else 3):
            if f=='thumb' and k==0: continue
            a,b=J[k],J[k+1]; g=.10*(b-a); q=r*(1-.07*k); prim(f'Fin{f}{k}{sd}','armor' if k!=0 else 'armor2',f'{f}_0{k+1}{sd}',lambda bm,a=a,b=b,g=g,q=q,up=up,k=k:shell(bm,a+g*.4,b-g*1.1,up,q,q*.93,.0032,1.80 if k<2 else 1.95,.45 if k<2 else .1),0)
        if f!='thumb': c=J[0]+(J[1]-J[0])*.50+Z_*(r+.0040); prim(f'FinLight{f}{sd}','glow',f'{f}_01{sd}',box(c,(.010,.0030,.0022)),.0006,1)
    W=joint('hand'+sd); K=[joint(f'{f}_01{sd}') for f in('index','middle','ring','pinky')]; mid=sum(K,Vector())/4; ys=[k.y for k in K]; y0,y1=min(ys)-.014,max(ys)+.014; top=max(k.z for k in K)
    def back(bm,W=W,mid=mid,y0=y0,y1=y1,s=s,h0=.019,h1=.0275,inset=0.0,x0=.22,x1=.93):
        xs=[W.x+(mid.x-W.x)*t for t in(x0,x0+.06,.55,x1-.05,x1)]; hh=[h0*.4,h0,h1,h1*.95,h1*.45]; rows=[]
        for x,h in zip(xs,hh):
            t=(x-W.x)/(mid.x-W.x); cy=W.y+((y0+y1)/2-W.y)*t; hw=(.030+((y1-y0)/2-.030)*t)*(1-inset); z=W.z+(mid.z-W.z)*t; row=[]
            for u,v in((-1,-.55),(-1,.35),(-.72,.86),(-.25,1),(.25,1),(.72,.86),(1,.35),(1,-.55)): row.append(bm.verts.new((x,cy+u*hw,z+v*h)))
            rows.append(row)
        for i in range(4):
            for j in range(7): bm.faces.new((rows[i][j],rows[i][j+1],rows[i+1][j+1],rows[i+1][j]))
        bm.faces.new(rows[0]); bm.faces.new(rows[-1]); 
    prim('HandPlate'+sd,'armor','hand'+sd,back,.0022,2); prim('HandTop'+sd,'armor2','hand'+sd,lambda bm,b=back:b(bm,h0=.025,h1=.0325,inset=.36,x0=.34,x1=.80),.002,2)
    hx=lambda t:W.x+(mid.x-W.x)*t
    prim('HandGlow'+sd,'glow','hand'+sd,box((hx(.57),W.y+((y0+y1)/2-W.y)*.57,W.z+(mid.z-W.z)*.57+.0330),(.030,.0055,.0024)),.0008,1)
    for f,k in zip('abcd',K): prim('Knuckle'+f+sd,'armor2','hand'+sd,box((k.x-s*.004,k.y,k.z+.0165),(.023,.0185,.012),(0,s*.25,0)),.0035,2)
    prim('Wrist'+sd,'armor2','lowerarm'+sd,lambda bm,W=W,s=s:(ring(.0335,.0285,0,.0075,.044,0,0,0,32)(bm),bmesh.ops.transform(bm,matrix=Matrix.Translation(W+Vector((s*-.012,0,0)))@Matrix.Rotation(math.pi/2,4,'Y')@Matrix.Rotation(math.pi/2,4,'Z'),verts=bm.verts)),.0025,2)
prim('Belt','armor2','pelvis',ring(.166,.124,1.030,.022,.044,.022),.005)
prim('Collar','armor','spine_03',ring(.112,.118,1.482,.018,.045,.040,0,0,40,.022),.006,2)
# the buddy's core sits in a deep ring in the middle of the chest
prim('CoreRing','armor2','spine_03',lambda bm:(ring(.040,.040,0,.016,.030,0,0,0,28)(bm),bmesh.ops.transform(bm,matrix=Matrix.Translation((0,-.172,1.352))@Matrix.Rotation(math.pi/2-.10,4,'X'),verts=bm.verts)),.004)
prim('Core','core','spine_03',lambda bm:bmesh.ops.create_uvsphere(bm,u_segments=24,v_segments=12,radius=1,matrix=Matrix.Translation((0,-.166,1.352))@Matrix.Diagonal((.041,.020,.041,1))))
# scarf: two uneven wraps, the hero's own piece of colour
for i,(z,r,w) in enumerate([(1.520,.094,.038),(1.547,.082,.034)]):
    prim(f'Scarf{i}','scarf','neck_01',ring(r,r*1.06,z,w,.036,.020,0,.14,48,.016*(1 if i%2 else .4)),.007,2)
# jet pack: two thrusters that belong to the double and triple jump
prim('PackFrame','armor','spine_03',box((0,.200,1.345),(.150,.080,.240)),.024,3)
prim('PackPlate','armor2','spine_03',box((0,.244,1.375),(.080,.020,.130)),.008)
prim('PackLine','glow','spine_03',box((0,.256,1.375),(.012,.006,.095)),.002)
for s in(-1,1):
    prim(f'Jet{s}','armor2','spine_03',cyl((s*.112,.212,1.335),.046,.036,.200,(.12,s*-.10,0),14),.010)
    prim(f'JetGlow{s}','glow','spine_03',cyl((s*.103,.224,1.232),.030,.030,.014,(.12,s*-.10,0),14))
    prim(f'Fin{s}','armor','spine_03',box((s*.158,.235,1.40),(.014,.085,.150),(.25,s*.25,0)),.006)
# ---- helmet: grown from the smoothed head, closes over the face when it is needed
HB=('Head','neck'); HO=lambda co:.036+(.010 if co.y>.02 else 0)
face=lambda c:c.y<-.012 and 1.622<c.z<1.728-.10*max(0,abs(c.x)-.05)
plate('Helm','helm',HB,[Zb(1.545)],HO,.010,34,keep=lambda c:not face(c))
plate('Visor','visor',HB,[Yb(.0),Zt(1.74),Zb(1.612)],lambda co:HO(co)-.006,0,34)
plate('HelmLine','helmglow',HB,[Yb(-.02),Zt(1.677),Zb(1.671)],lambda co:HO(co)-.003,.003,34)
for s in(-1,1):
    plate(f'HelmCheek{s}','helm2',HB,[Xi(.030,s),Yb(.012),Zt(1.622,-s*.35),Zb(1.560,-s*.4)],.047,.012,34)
    plate(f'HelmSide{s}','helm2',HB,[Xi(.055,s),Zt(1.735),Zb(1.630),Yf(-.005),Yb(.075)],.050,.012,34)
    plate(f'HelmSideLine{s}','helmglow',HB,[Xi(.055,s),Zt(1.688),Zb(1.680),Yf(.005),Yb(.065)],.0525,.003,34)
plate('HelmCrest','helm2',HB,[X(.022),Xi(-.022),Zb(1.735),Yb(.09)],.056,.014,34)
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
