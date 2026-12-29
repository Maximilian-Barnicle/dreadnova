"""The arena of Colossus Nine: a wrecked factory yard, put together from CC0 Poly Haven kits plus broken concrete made here.
usage: build_yard.py <models dir> <textures dir> <out.glb> <yard.json>   (x east, y north here; the game uses z = -y)"""
import bpy,bmesh,sys,math,random,json
from mathutils import Vector,Matrix,noise
import numpy as np
SRC,TEX,OUT,OUTJ=sys.argv[1:5]; R=random.Random(9); D=bpy.data
bpy.ops.wm.read_factory_settings(use_empty=True)
def load(a):
    before=set(D.objects); bpy.ops.import_scene.gltf(filepath=f'{SRC}/{a}/{a}.gltf',loglevel=50); bpy.context.view_layer.update()
    return {o.name.split('.')[0].replace(a+'_',''):o for o in D.objects if o not in before and o.type=='MESH'}
def lean(o,mode,v,world=True):     # own light copy of a mesh with its transform baked in
    bm=bmesh.new(); bm.from_mesh(o.data)
    if world: bm.transform(o.matrix_world)
    bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=.0004)
    if mode=='flat': bmesh.ops.dissolve_limit(bm,angle_limit=v,verts=bm.verts,edges=bm.edges,delimit={'UV','MATERIAL'}); bmesh.ops.triangulate(bm,faces=bm.faces)
    me=D.meshes.new('l_'+o.name); bm.to_mesh(me); bm.free()
    for m in o.data.materials: me.materials.append(m)
    if mode=='ratio':
        t=D.objects.new('t',me); bpy.context.collection.objects.link(t); d=t.modifiers.new('d','DECIMATE'); d.ratio=v; bpy.context.view_layer.update(); me=D.meshes.new_from_object(t.evaluated_get(bpy.context.evaluated_depsgraph_get())); D.objects.remove(t)
    return me
# ---------------------------------------------------------------- collecting: everything ends up as one mesh per material
G={}                                 # material -> lists of positions, normals, uvs
def put(me,M,only=None):
    me.calc_loop_triangles(); n=len(me.loops); 
    if not n: return
    co=np.empty(len(me.vertices)*3,'f4'); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); vi=np.empty(n,'i4'); me.loops.foreach_get('vertex_index',vi); no=np.array([c.vector[:] for c in me.corner_normals],'f4'); uv=np.zeros(n*2,'f4')
    if me.uv_layers: me.uv_layers[0].data.foreach_get('uv',uv)
    uv=uv.reshape(-1,2); m=np.array(M,'f4'); it=np.array(M.to_3x3().inverted().transposed(),'f4'); P=co@m[:3,:3].T+m[:3,3]; N=no@it.T; N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; flip=M.determinant()<0
    T=np.array([t.loops[:] for t in me.loop_triangles],'i4'); mi=np.array([t.material_index for t in me.loop_triangles]); 
    if flip: T=T[:,::-1]
    for k in np.unique(mi):
        name=me.materials[k].name.split('.')[0]
        if only and not only(name): continue
        L=T[mi==k].reshape(-1); g=G.setdefault(name,[[],[],[]]); g[0].append(P[vi[L]]); g[1].append(N[L]); g[2].append(uv[L])
def tris(name,P,U,smooth=None):      # P (n,3,3)
    P=np.asarray(P,'f4'); n=np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0]); n/=np.linalg.norm(n,axis=1,keepdims=True)+1e-9; g=G.setdefault(name,[[],[],[]]); g[0].append(P.reshape(-1,3)); g[1].append(np.repeat(n,3,0)); g[2].append(np.asarray(U,'f4').reshape(-1,2))
def quads(name,Q,U): Q=np.asarray(Q,'f4'); U=np.asarray(U,'f4'); tris(name,np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]),np.concatenate([U[:,[0,1,2]],U[:,[0,2,3]]]))
B=[]; MOUND=[]                       # colliders and heaps for the game
def hull(x,y,z0,w,d,h,a=0): B.append([round(v,3) for v in(x,z0,-y,w,h,d,a)])     # turned by a around the vertical axis
T_=Matrix.Translation; Rz=lambda a:Matrix.Rotation(a,4,'Z'); Rx=lambda a:Matrix.Rotation(a,4,'X'); Ry=lambda a:Matrix.Rotation(a,4,'Y'); S=lambda s:Matrix.Diagonal((s,s,s,1))
# ---------------------------------------------------------------- brick buildings around the yard
F=load('modular_factory_facade'); L={}
def piece(n):
    if n not in L:
        o=F[n]; me=lean(o,'flat',math.radians(4)) if not n.startswith('window_') else lean(o,'ratio',.45); me.transform(Matrix.Translation(-o.matrix_world.translation)); L[n]=me
    return L[n]
w=piece('wall_standard_standard_01'); a=[];b=[]
for l in w.loops: v=w.vertices[l.vertex_index].co; a.append((v.x,v.z,1)); b.append(w.uv_layers[0].data[l.index].uv[:])
UVM=np.linalg.lstsq(np.array(a),np.array(b),rcond=None)[0]; K=1.5; PW=3*K; buv=lambda x,z:(np.array([x/K,z/K,1])@UVM).tolist()
print('brick uv',UVM.round(3).tolist())
def bricks(cols,M,thick=.5):         # cols: (x0,x1,z0,z1): a wall piece with stepped, broken edges
    Q=[];U=[]; c=lambda x,y,z:(M@Vector((x,y,z)))[:]
    for i,(x0,x1,z0,z1) in enumerate(cols):
        if z1-z0<.02: continue
        def f(p,u): Q.append([c(*q) for q in p]); U.append([buv(*q) for q in u])
        f([(x0,0,z0),(x1,0,z0),(x1,0,z1),(x0,0,z1)],[(x0,z0),(x1,z0),(x1,z1),(x0,z1)]); f([(x1,thick,z0),(x0,thick,z0),(x0,thick,z1),(x1,thick,z1)],[(x1,z0),(x0,z0),(x0,z1),(x1,z1)])
        f([(x0,0,z1),(x1,0,z1),(x1,thick,z1),(x0,thick,z1)],[(x0,z1),(x1,z1),(x1,z1+thick),(x0,z1+thick)])
        for x,s,j in((x0,-1,i-1),(x1,1,i+1)):
            zl=max(z0,cols[j][3]) if 0<=j<len(cols) and abs(cols[j][1 if s<0 else 0]-x)<.01 else z0
            if z1-zl>.02: f([(x,thick,zl),(x,0,zl),(x,0,z1),(x,thick,z1)][::s*-1],[(x+thick,zl),(x,zl),(x,z1),(x+thick,z1)][::s*-1])
    if Q: quads('modular_factory_facade_brick',Q,U)
STACK={'L':('tall_large_01','tall_large_02','tall_large_04'),'l':('tall_large_06','tall_large_07','tall_large_09'),'S':('centered_medium_01','centered_medium_02','centered_medium_04'),'D':('centered_double_01','centered_double_02','centered_double_04')}
def side(cx,cy,ang,plan,prof,seed):  # the front looks towards -y before turning; plan is read left to right
    n=len(plan); W=n*PW; M=T_((cx,cy,0))@Rz(ang)@T_((-W/2,0,0)); rnd=random.Random(seed)
    top=lambda s:float(np.interp(s,[p[0]*PW for p in prof],[p[1] for p in prof])); jag=lambda s:top(s)+(0 if top(s)>13.4 else min(1,top(s)/2.5)*(1.1*noise.noise((s*.55,seed,0))+.7*noise.noise((s*1.7,seed,3))))
    i=0
    while i<n:
        k=plan[i]; span=2 if k=='G' else 1; x0,x1=i*PW,(i+span)*PW; hs=[jag(x0+(x1-x0)*q/24) for q in range(25)]
        for f in range(3):
            z=f*PW; sub=[(x0,x1)] if (k=='G' and f==0) or span==1 else [(x0,x0+PW),(x0+PW,x1)]
            for a,b in sub:
                q=[jag(a+(b-a)*t/12) for t in range(13)]
                if max(q)<=z+.1: continue
                if min(q)>=z+PW-.45:
                    if k=='G' and f==0: names=['wall_door_garage_centered_01','door_garage_centered_01']
                    elif k=='B': names=['wall_standard_standard_01']
                    elif k=='P' and f==0: names=['wall_door_centered_large_01','door_centered_large_01']
                    else: v=STACK['D' if k in'GP' else k][f]; names=['wall_window_'+v]+(['window_'+v] if 'window_'+v in F else [])
                    Mp=M@T_((b,0,z))@S(K)
                    for nm in names:
                        gone=nm.startswith('window_') and rnd.random()<.28; pane=rnd.random()<.45
                        if gone: continue
                        put(piece(nm),Mp,lambda m:pane or 'glass' not in m)
                    if f==2: put(piece('crown_standard_standard_01'),Mp@T_((0,0,3)))
                    if f<2: put(piece('cornice01_standard_standard_01'),Mp@T_((0,0,2.86)))
                    if k!='B' and rnd.random()<.5: put(piece('dado_standard_standard_01'),Mp@T_((0,0,.0)))
                else:
                    step=.36; c=[]; m=round((b-a)/step); step=(b-a)/m; hole=(k in'LS' and f<2)
                    for j in range(m): h=min(PW,max(0,round((jag(a+(j+.5)*step)-z)/.155)*.155)); c.append((a+j*step,a+(j+1)*step,z,z+h))
                    bricks(c,M)
        i+=span
    # thickness where a tall wall ends, and pillars between the bays
    for i in range(n+1):
        s=i*PW; l=min(jag(max(0,s-.3)),13.5) if i>0 else 0; r=min(jag(min(W,s+.3)),13.5) if i<n else 0; h=max(l,r)
        if h>1 and (i%2==0 or min(l,r)<h-2): bricks([(s-.42,s+.42,0,round(h/.155)*.155+(.0 if h<13.4 else .55))],M@T_((0,-.16,0)),.72)
    j=0
    while j<n:                       # colliders: runs of equal height
        h=min(13.5,sum(jag((j+q)*PW) for q in(.2,.5,.8))/3); e=j+1
        while e<n and abs(min(13.5,sum(jag((e+q)*PW) for q in(.2,.5,.8))/3)-h)<.7: e+=1
        if h>.5: p=M@Vector(((j+e)/2*PW,.25,0)); hull(p.x,p.y,-1,(e-j)*PW,.62,h+1,ang)
        j=e
    return M
H=47
side(0,-H,math.pi,'LLSGLLBLLlGSLLPLL'[:20],[(0,13.5),(5.2,13.5),(6,10.5),(7.2,9.5),(8,13.5),(13,13.5),(14.2,8),(15.5,9),(17,5),(19,3)],1)       # south: the big hall, seen from the usual side
side(H,0,-math.pi/2,'LLlSLLPLLBLLGLlL',[(0,13.5),(3.5,13.5),(4.6,6.5),(6,3.2),(8.5,2.2),(10,6),(11,13.5),(15,13.5),(16,9),(18,7)],2)              # east
side(-H,0,math.pi/2,'BLSLLLPLLBLSLL',[(0,1.2),(1.5,4.4),(3,9.4),(4.2,8.8),(5,4),(5.8,0),(9.4,0),(10,3),(11.5,7),(12.5,13.5),(15,13.5)],3)                          # west, with the way in
side(-2,H,0,'BLSLBBPLBLLSLB',[(0,4),(1.4,8),(2.6,6),(3.6,2.5),(4.2,0),(9.4,0),(10,2),(11.4,5),(12.4,9),(14,6)],4)                              # north, broken open towards the checkpoint
def chimney(x,y,h,r,broken):
    n=20; Q=[];U=[]; zs=np.arange(0,h+.01,2.0)
    for i in range(n):
        a0,a1=i/n*2*math.pi,(i+1)/n*2*math.pi; e=(1.6*noise.noise((math.cos(a0)*1.4,math.sin(a0)*1.4,x))+.9*noise.noise((i*.9,3,x)))*2 if broken else 0
        for j in range(len(zs)-1):
            z0,z1=zs[j],zs[j+1]+(e if j==len(zs)-2 else 0); rr=lambda z:r*(1-.32*z/ (h if not broken else h*1.6))
            c=lambda a,z,o=0:(x+math.cos(a)*(rr(z)-o),y+math.sin(a)*(rr(z)-o),z)
            Q.append([c(a0,z0),c(a1,z0),c(a1,z1),c(a0,z1)]); u=r*6.283/n; U.append([buv(i*u,z0),buv((i+1)*u,z0),buv((i+1)*u,z1),buv(i*u,z1)])
            if j==len(zs)-2: Q+= [[c(a0,z1),c(a1,z1),c(a1,z1,.45),c(a0,z1,.45)],[c(a1,z1-3,.45),c(a0,z1-3,.45),c(a0,z1,.45),c(a1,z1,.45)]]; U+=[[buv(i*u,0),buv((i+1)*u,0),buv((i+1)*u,.45),buv(i*u,.45)],[buv((i+1)*u,0),buv(i*u,0),buv(i*u,3),buv((i+1)*u,3)]]
    quads('modular_factory_facade_brick',Q,U); hull(x,y,-1,r*1.7,r*1.7,h)
chimney(30,-58,34,2.6,False); chimney(40,-61,20,2.6,True); chimney(62,18,28,2.3,False)
# ---------------------------------------------------------------- broken concrete with bars sticking out, steel beams
def box_uv(P,s): 
    P=np.asarray(P); n=np.abs(np.cross(P[:,1]-P[:,0],P[:,2]-P[:,0])).argmax(1); U=np.empty((len(P),3,2))
    for k,(i,j) in enumerate(((1,2),(0,2),(0,1))): U[n==k]=P[n==k][:,:,[i,j]]*s
    return U
def slab(M,w,d,h,rough=.07,brk=0,seed=0,uvs=.42,bars=0,step=.45):
    bm=bmesh.new(); bmesh.ops.create_cube(bm,size=1); bmesh.ops.scale(bm,vec=(w,d,h),verts=bm.verts)
    for ax,l in((0,w),(1,d),(2,h)):
        for i in range(1,max(1,round(l/step))): co=Vector((0,0,0)); co[ax]=-l/2+i*l/max(1,round(l/step)); no=Vector((0,0,0)); no[ax]=1; bmesh.ops.bisect_plane(bm,geom=bm.verts[:]+bm.edges[:]+bm.faces[:],plane_co=co,plane_no=no)
    for v in bm.verts:
        c=v.co.copy(); e=sum(abs(abs(c[i])-l/2)<.01 for i,l in enumerate((w,d,h))); q=c*2.1+Vector((seed*3.1,seed,0)); nn=noise.noise(q); 
        v.co+=noise.noise_vector(q*1.7)*rough*(1.0 if e<2 else .6); 
        if e>1: v.co-=Vector([math.copysign(1,c[i])*(abs(abs(c[i])-l/2)<.01) for i,l in enumerate((w,d,h))])*max(0,nn*.5+.12)*min(.32,min(w,d,h)*.4)
        if brk and c.z>h/2-.01: v.co.z-=brk*(.5+noise.noise(Vector((c.x*.9+seed,c.y*.9,seed*2)))*1.1)
    bmesh.ops.triangulate(bm,faces=bm.faces); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); P=np.array([[l.vert.co[:] for l in f.loops] for f in bm.faces]); inner=np.array([brk>0 and f.normal.z>.35 and f.calc_center_median().z>h/2-brk*1.3 for f in bm.faces]); bm.free()
    U=box_uv(P,uvs)+seed*.37; m=np.array(M); W=P@m[:3,:3].T+m[:3,3]
    for nm,k in(('yard_concrete',~inner),('yard_debris',inner)):
        if k.any(): tris(nm,W[k],U[k])
    r=random.Random(seed*7+1)
    for _ in range(bars):
        x,y=(r.uniform(-.42,.42)*w,r.uniform(-.42,.42)*d); p=Vector((x,y,h/2-brk*.9-.2)); v=Vector((r.uniform(-.25,.25),r.uniform(-.25,.25),1)).normalized(); path=[p.copy()]
        for _ in range(4): p=p+v*r.uniform(.22,.42); v=(v+Vector((r.uniform(-.7,.7),r.uniform(-.7,.7),-.25))).normalized(); path.append(p.copy())
        tube([M@q for q in path],.022,'yard_rust')
def tube(path,r,mat,n=5,uvs=.8):
    Q=[];U=[]; ring=[]
    for i,p in enumerate(path):
        t=(path[min(i+1,len(path)-1)]-path[max(i-1,0)]).normalized(); s=t.orthogonal().normalized(); u=t.cross(s); ring.append([p+(s*math.cos(a)+u*math.sin(a))*r for a in np.arange(n)/n*2*math.pi])
    for i in range(len(path)-1):
        for j in range(n): Q.append([ring[i][j][:],ring[i][(j+1)%n][:],ring[i+1][(j+1)%n][:],ring[i+1][j][:]]); U.append([(j/n*uvs,i*uvs),((j+1)/n*uvs,i*uvs),((j+1)/n*uvs,(i+1)*uvs),(j/n*uvs,(i+1)*uvs)])
    quads(mat,Q,U)
def ibeam(M,l,w=.5,h=.7,t=.06,uvs=.3,bend=0):   # along x
    P=[]; n=8 if bend else 1
    f=lambda x,y,z:Vector((x,y+bend*(x/l)**2*l,z-abs(bend)*.4*(x/l)**2*l))
    for (y0,y1,z0,z1) in((-w/2,w/2,h/2-t,h/2),(-w/2,w/2,-h/2,-h/2+t),(-t/2,t/2,-h/2,h/2)):
        for i in range(n):
            x0,x1=-l/2+l*i/n,-l/2+l*(i+1)/n; c=[f(x,y,z) for x in(x0,x1) for y in(y0,y1) for z in(z0,z1)]
            P+=[[c[a],c[b],c[d],c[e]] for a,b,d,e in((0,4,5,1),(2,3,7,6),(1,5,7,3),(0,2,6,4))]+([[c[0],c[1],c[3],c[2]]] if i==0 else [])+([[c[4],c[6],c[7],c[5]]] if i==n-1 else [])
    P=np.array([[p[:] for p in q] for q in P]); T=np.concatenate([P[:,[0,1,2]],P[:,[0,2,3]]]); U=box_uv(T,uvs)+R.random(); m=np.array(M); tris('yard_rust',T@m[:3,:3].T+m[:3,3],U)
# cover for the player: the seven columns of the fight, now factory columns
for i in range(7):
    a=i/7*6.283+.5; r=21+(i%3)*3; h=[6.5,4.2,7.5,5,3.6,7,4.6][i]; x,z=math.cos(a)*r,math.sin(a)*r
    slab(T_((x,-z,(h-.6)/2))@Rz(a),3.0,2.4,h+.6,.05,.9,i+1,.3,9); B.append([round(x,3),-1,round(z,3),3.0,h+.75,2.4,round(-a,3)])
    slab(T_((x,-z,.12))@Rz(a),3.7,3.1,.5,.05,0,i+20,.3)
    if i%2:
        x+=math.cos(a+1.4)*3.6; z+=math.sin(a+1.4)*3.6; slab(T_((x,-z,.7))@Rz(a-.3)@Ry(.05),2.6,2.2,2.5,.06,.35,i+40,.3,4); B.append([round(x,3),-1,round(z,3),2.6,2.8,2.2,round(-a+.3,3)])
# heaps of rubble: the ground rises there, slabs, bricks and beams lie on top
for x,y,r,h in((-40,-39,9,3.2),(21,-41,8,2.6),(41,-20,6,1.5),(41,8,10,2.8),(40,40,9,2.4),(-22,42,8,2.0),(26,42,6,1.4),(-42,32,7,1.8),(-42,-14,6,1.3),(-3,-42,5,1.0),(7,45,5,.7),(-44,12,5,.7)):
    MOUND.append([x,-y,r,h]); top=lambda px,py:h*math.exp(-(((px-x)**2+(py-y)**2)/(r*.52)**2))
    for k in range(int(r*2.0)):
        q,a=r*.9*math.sqrt(R.random()),R.uniform(0,6.28); px,py=x+q*math.cos(a),y+q*math.sin(a); s=R.uniform(.5,1.5)*(1.3 if k<3 else .8); M=T_((px,py,top(px,py)+s*.08))@Rz(R.uniform(0,6.3))@Rx(R.uniform(-.5,.5))@Ry(R.uniform(-.5,.5))
        slab(M,s*1.5,s*1.05,.28+s*.12,.06,0,k+int(x+60),.45,0,.55)
    for k in range(int(r*9)):        # single bricks
        q,a=r*1.15*math.sqrt(R.random()),R.uniform(0,6.28); px,py=x+q*math.cos(a),y+q*math.sin(a); M=T_((px,py,top(px,py)+.05))@Rz(R.uniform(0,6.3))@Rx(R.uniform(-.6,.6)); e=[(-.19,-.09,-.06),(.19,-.09,-.06),(.19,.09,-.06),(-.19,.09,-.06),(-.19,-.09,.06),(.19,-.09,.06),(.19,.09,.06),(-.19,.09,.06)]; e=[(M@Vector(v))[:] for v in e]; o=R.random()*3
        quads('modular_factory_facade_brick',[[e[4],e[5],e[6],e[7]],[e[0],e[1],e[5],e[4]],[e[1],e[2],e[6],e[5]],[e[2],e[3],e[7],e[6]],[e[3],e[0],e[4],e[7]]],[[buv(o,o),buv(o+.3,o),buv(o+.3,o+.1),buv(o,o+.1)]]*5)
    if h>1.3: ibeam(T_((x,y,h*.75))@Rz(R.uniform(0,6.3))@Ry(R.uniform(.25,.5)),R.uniform(6,10),bend=R.choice([0,.25,-.3]))
# steel frame of the lost roof on the west and north side, one leg still stands with the crane rail
def frame(x,y,h,lean_=0): ibeam(T_((x,y,h/2-.3))@Rz(R.uniform(-.1,.1))@Ry(-math.pi/2+lean_),h+.6,.55,.6); hull(x,y,-1,.7,.7,h+1)
for x,h in((-31,12.5),(-19,12.5),(-7,12.5),(5,9)): frame(x,-40.5,h,.0)
ibeam(T_((-19,-40.5,12.6)),25.2,.6,.8); hull(-19,-40.5,12.2,25,.62,.8)
for x in(-31,-19,-7): ibeam(T_((x,-43.8,12.0))@Rz(math.pi/2),7,.35,.45)
ibeam(T_((2.2,-39.2,5.6))@Rz(.12)@Ry(.78),15,.6,.8)     # its last part has come down
crane=load('overhead_crane')
for n,o in crane.items(): put(lean(o,'ratio',.08),T_((-19,-42.2,11.6))@S(1.15)@T_((0,1,0)) if False else T_((-13,-37.2,13.6))@S(.95))
# pipes along the walls, barrels, barriers, tyres, a compressor
P_=load('modular_industrial_pipes_01'); long=max(P_.values(),key=lambda o:o.dimensions.z)
ps=[(n,tuple(round(v,2) for v in o.dimensions)) for n,o in P_.items()]; print('pipes',ps)
pl=lean(long,'ratio',.35); c=sum((Vector(v) for v in long.bound_box),Vector())/8; pc=long.matrix_world@c; pl.transform(T_(-pc)); LH=long.dimensions.z
def pipe(M,s,n):
    for i in range(n): put(pl,M@T_(((i+.5)*LH*s,0,0))@Ry(math.pi/2)@S(s))
pipe(T_((12,-45.6,1.2)),3.2,6); pipe(T_((12,-45.4,2.0)),2.4,8); pipe(T_((45.6,-44,3.1))@Rz(math.pi/2),3.2,5); pipe(T_((-45.5,-42,1.5))@Rz(math.pi/2),3.2,4); pipe(T_((-36,-31.5,.25))@Rz(.5),3.2,1); pipe(T_((33,31,.28))@Rz(2.3),3.2,2)
bar={k:lean(next(iter(load(k).values())),'ratio',v) for k,v in(('Barrel_01',.2),('Barrel_02',.2),('concrete_road_barrier_02',.035),('old_tyre',.2),('old_military_compressor',.05))}
def ground(me): return min(v.co.z for v in me.vertices)
def prop(k,x,y,a=0,s=1,tip=False,z=0):
    me=bar[k]; M=T_((x,y,z))@Rz(a)@S(s)@((Rx(math.pi/2)@T_((0,0,0))) if tip else T_((0,0,-ground(me)))); put(me,T_((0,0,.29*s if tip else 0))@M)
for x,y in((34,-33),(-34,30),(15,38),(-36,-20),(37,24),(-12,-38)):
    for i in range(R.randint(4,7)):
        a=R.uniform(0,6.3); q=R.uniform(.2,1.9); prop(R.choice(['Barrel_01','Barrel_02','Barrel_01']),x+q*math.cos(a)*1.2,y+q*math.sin(a),R.uniform(0,6),1.35,i>3)
    hull(x,y,0,1.8,1.6,1.15)
for x,y,a in((-26,-33,.2),(-22,-34,-.1),(30,-12,1.4),(31,-8,1.7),(-31,8,1.3),(-32,-2,1.75),(10,33,.15),(17,34,-.25),(-14,35,.4)):
    prop('concrete_road_barrier_02',x,y,a,1.35); w_=bar['concrete_road_barrier_02']; xs=[v.co.x for v in w_.vertices]; ys=[v.co.y for v in w_.vertices]; zs=[v.co.z for v in w_.vertices]; dx,dy=max(xs)-min(xs),max(ys)-min(ys); hull(x,y,0,dx*1.35,dy*1.35*.8,(max(zs)-min(zs))*1.35,a)
for x,y in((-33,-28),(35,30),(28,-36)):
    for i in range(6): prop('old_tyre',x+R.uniform(-1.2,1.2),y+R.uniform(-1.2,1.2),R.uniform(0,6),1.7)
prop('old_military_compressor',22,-37.5,.6,1.8); hull(22,-37.5,0,1.8,2.6,2)
# ---------------------------------------------------------------- write
def mat(n,t):
    m=D.materials.new(n); m.use_nodes=True; b=m.node_tree.nodes['Principled BSDF']; N=m.node_tree.nodes; l=m.node_tree.links
    def img(k,cs): i=N.new('ShaderNodeTexImage'); i.image=D.images.load(f'{TEX}/{t}_{k}.jpg'); i.image.colorspace_settings.name=cs; return i
    l.new(img('Diffuse','sRGB').outputs[0],b.inputs['Base Color']); nm=N.new('ShaderNodeNormalMap'); l.new(img('nor_gl','Non-Color').outputs[0],nm.inputs[1]); l.new(nm.outputs[0],b.inputs['Normal']); s=N.new('ShaderNodeSeparateColor'); l.new(img('arm','Non-Color').outputs[0],s.inputs[0]); l.new(s.outputs[1],b.inputs['Roughness']); l.new(s.outputs[2],b.inputs['Metallic']); return m
MT={'yard_concrete':mat('yard_concrete','cracked_concrete_02'),'yard_debris':mat('yard_debris','concrete_debris'),'yard_rust':mat('yard_rust','rusty_metal_04')}
for o in list(D.objects): D.objects.remove(o)
tot=0
for n,(p,no,uv) in sorted(G.items()):
    p=np.concatenate(p); no=np.concatenate(no); uv=np.concatenate(uv); k=len(p)//3; tot+=k; me=D.meshes.new(n); _,fi,iv=np.unique(np.concatenate([p*2000,no*60,uv*4000],1).round().astype('i4'),axis=0,return_index=True,return_inverse=True); iv=iv.reshape(-1); me.from_pydata(p[fi],[],iv.reshape(-1,3)); uv=uv[fi][iv]; no=no[fi][iv]; me.uv_layers.new(name='UVMap').data.foreach_set('uv',uv.reshape(-1).astype('f4')); me.polygons.foreach_set('use_smooth',[True]*k); me.normals_split_custom_set(no)
    me.materials.append(MT.get(n) or next(m for m in D.materials if m.name==n)); bpy.context.collection.objects.link(D.objects.new(n,me)); print(n,k)
print('TOTAL',tot)
big={'modular_factory_facade_brick':1024,'yard_concrete':1024}
for im in D.images:
    if im.size[0]:
        key=next((v for k,v in big.items() if k in im.name or (k=='yard_concrete' and 'cracked' in im.name)),512); key=key if 'arm' not in im.name else min(key,512)
        if im.size[0]>key: im.scale(key,key)
bpy.ops.object.select_all(action='SELECT'); bpy.ops.export_scene.gltf(filepath=OUT,use_selection=True,export_animations=False,export_image_format='WEBP',export_image_quality=80)
json.dump({'blocks':B,'mounds':MOUND},open(OUTJ,'w'),separators=(',',':'))
bpy.ops.wm.save_as_mainfile(filepath='/tmp/ph/yard.blend')
