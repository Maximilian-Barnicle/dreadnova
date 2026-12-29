"""Puts the game trees together: atlases tex/<name>.webp (1024) and one flora.glb with <name> and <name>_far. uv.x below 0 marks wood.
usage: build_flora.py treesdir out.glb texdir        (after build_tree.py; the palm is modelled here)"""
import bpy,sys,math,numpy as np
from mathutils import Vector
from PIL import Image,ImageDraw,ImageFilter
D,out,tex=sys.argv[1:4]; rnd=np.random.default_rng(3); bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
def bleed(im):      # colours run out under the transparent parts, so small mip levels get no dark rims
    a=np.asarray(im).astype('f4'); rgb,al=a[...,:3]*(a[...,3:]>40),(a[...,3:]>40).astype('f4'); o=a[...,:3].copy(); done=al[...,0]>0
    for r in(1,2,4,8,16,32,64):
        def k(x):
            for ax in(0,1): q=np.concatenate([np.zeros_like(np.take(x,[0],ax)),np.cumsum(np.pad(x.astype('f8'),[(r,r) if i==ax else (0,0) for i in(0,1)],'edge'),ax)],ax); n=x.shape[ax]; x=(np.take(q,range(2*r+1,2*r+1+n),ax)-np.take(q,range(n),ax))/(2*r+1)
            return x
        w=k(al[...,0]); c=np.stack([k(rgb[...,i]) for i in range(3)],-1); m=(~done)&(w>.002); o[m]=(c[m].T/w[m]).T; done|=m
    o[~done]=o[done].mean(0); return Image.fromarray(np.concatenate([o,a[...,3:]],-1).clip(0,255).astype('u1'),'RGBA')
def mesh(name,P,N,U,F):
    m=bpy.data.meshes.new(name); m.from_pydata([tuple(p) for p in P],[],[tuple(int(i) for i in f) for f in F]); l=m.uv_layers.new(name='UVMap'); vi=np.empty(len(m.loops),'i4'); m.loops.foreach_get('vertex_index',vi); l.data.foreach_set('uv',np.array(U,'f4')[vi].ravel()); m.normals_split_custom_set_from_vertices([tuple(Vector(n).normalized()) for n in N]); o=bpy.data.objects.new(name,m); sc.collection.objects.link(o); return o
def tile(x,y,w,h,u,v): return ((x+w*u)/1024,1-(y+h*(1-v))/1024)           # picture pixels to uv, v upwards
def far(name,span,H):
    P,N,U,F=[],[],[],[]
    for k in range(4):
        a=.3+k*math.pi/4; d=np.array([-math.sin(a),math.cos(a)]); n=len(P); q=k%2
        for s,t in((-.5,0),(.5,0),(.5,1),(-.5,1)): p=(d[0]*s*span,d[1]*s*span,t*span); P.append(p); v=np.array([p[0],p[1],(p[2]-H*.45)*.7+.01]); N.append(v/np.linalg.norm(v)); U.append(tile(512*(q if k<2 else 1-q),0,512,512,s+.5,t))
        F.append((n,n+1,n+2,n+3))
    mesh(name+'_far',P,N,U,F)
def scanned(name,H,bright):
    z=np.load(f'{D}/{name}.npz'); at=Image.new('RGBA',(1024,1024)); [at.paste(Image.open(f'{D}/{name}_f{k}.png'),(512*k,0)) for k in(0,1)]; [at.paste(Image.open(f'{D}/{name}_c{k}.png'),(256*(k%4),512+256*(k//4))) for k in range(8)]
    a=np.asarray(at).astype('f4'); a[...,:3]=(a[...,:3]*np.array(bright)).clip(0,255); bleed(Image.fromarray(a.astype('u1'),'RGBA')).save(f'{tex}/{name}.webp',quality=86,method=6)
    P=[tuple(p) for p in z['tv']]; tv,tf=z['tv'],z['tf']; n=np.zeros_like(tv); fn=np.cross(tv[tf[:,1]]-tv[tf[:,0]],tv[tf[:,2]]-tv[tf[:,0]]); [np.add.at(n,tf[:,i],fn) for i in range(3)]; n/=np.linalg.norm(n,axis=1)[:,None]+1e-9; N=[tuple(x) for x in n]; ang=np.arctan2(tv[:,1],tv[:,0]); U=[(-2,-2)]*len(P); F=[tuple(f) for f in tf]
    cen=np.array([0,0,z['cen'][2]]); R=float(z['R'])
    for i,p in enumerate(z['P']):
        o=p-cen; o=o/np.linalg.norm(o)
        for c in range(2):
            f=Vector(o*(.9 if c==0 else .15)+rnd.normal(0,.42,3)+np.array([0,0,.25])).normalized(); r=Vector((0,0,1)).cross(f).normalized(); u=f.cross(r); t=rnd.uniform(-.5,.5); r,u=r*math.cos(t)+u*math.sin(t),u*math.cos(t)-r*math.sin(t); s=R*rnd.uniform(1.0,1.3); k=(i*3+c*5)%8; n=len(P)
            for a,b,h in((0,0,.28),(-1,-1,0),(1,-1,0),(1,1,0),(-1,1,0)):
                q=Vector(p)+(r*a+u*b+f*h)*s; P.append(tuple(q)); v=np.array(q)-cen; v[2]*=1.15; N.append(tuple(v/np.linalg.norm(v)*.8+np.array([0,0,.25]))); U.append(tile(256*(k%4),512+256*(k//4),256,256,a*.49+.5,b*.49+.5))
            F+=[(n,n+1,n+2),(n,n+2,n+3),(n,n+3,n+4),(n,n+4,n+1)]
    mesh(name,P,N,U,F); far(name,float(z['span']),H); print('#',name,len(F))
def frond(c0,c1,seed,gap):
    S=4; im=Image.new('RGBA',(256*S,512*S)); d=ImageDraw.Draw(im); r=np.random.default_rng(seed)
    for i in range(74):
        t=i/73; y=512*S*(1-.03-.95*t); L=(118*S)*(math.sin(math.pi*min(1,t*.80+.20))**.55)*(1 if t<.97 else .7)
        for s in(-1,1):
            if r.random()<gap: continue
            a=math.radians(62-38*t+r.normal(0,4)); l=L*r.uniform(.86,1.0); w=(3.6-1.4*t)*S; x0=128*S; e=(x0+s*math.sin(a)*l,y-math.cos(a)*l+l*.10); mx,my=(x0+e[0])/2+s*l*.02,(y+e[1])/2-l*.05; k=r.uniform(.72,1.12)*(1-.12*(i%2)); col=tuple(int(max(0,min(255,(c0[j]+(c1[j]-c0[j])*t)*k))) for j in range(3))
            d.polygon([(x0,y+w*.5),(mx,my+w),e,(mx,my-w),(x0,y-w*.5)],fill=(*col,255)); d.line([(x0,y),(mx,my),e],fill=(*[min(255,int(c*1.22)) for c in col],255),width=max(1,S//2))
    d.polygon([(128*S-3.2*S,512*S),(128*S+3.2*S,512*S),(128*S+.6*S,14*S),(128*S-.6*S,14*S)],fill=(168,160,84,255)); return im.resize((256,512),Image.LANCZOS)
def palm(name='palm',H=9.4):
    at=Image.new('RGBA',(1024,1024)); at.paste(frond((52,84,26),(104,132,44),1,.03),(0,512)); at.paste(frond((62,92,28),(138,146,52),2,.08),(256,512)); at.paste(frond((104,82,48),(134,108,66),3,.30),(512,512))
    P,N,U,F=[],[],[],[]; path=lambda t:Vector((1.9*t**1.9,.25*math.sin(t*3),7.6*t)); m,nn=16,8
    for i in range(m+1):
        t=i/m; c=path(t); dr=(path(min(1,t+.03))-path(max(0,t-.03))).normalized(); a=dr.orthogonal().normalized(); b=dr.cross(a); r=.155-.055*t+.13*math.exp(-t*13)+(.016 if i%2 else 0)+(.05*math.exp(-((t-1)/.03)**2))
        for j in range(nn): v=a*math.cos(j/nn*6.2832)+b*math.sin(j/nn*6.2832); P.append(tuple(c+v*r)); N.append(tuple(v)); U.append((-2,-2))
        if i: F+=[((i-1)*nn+j,(i-1)*nn+(j+1)%nn,i*nn+(j+1)%nn,i*nn+j) for j in range(nn)]
    top=path(1)
    for k in range(6):          # coconuts
        a=k*1.05; c=top+Vector((math.cos(a)*.21,math.sin(a)*.21,-.17-.06*(k%2))); n=len(P); R=.125
        for q in((0,0,1),(1,0,0),(0,1,0),(-1,0,0),(0,-1,0),(0,0,-1)): P.append(tuple(c+Vector(q)*R)); N.append(q); U.append((-2,-2))
        F+=[(n,n+1,n+2),(n,n+2,n+3),(n,n+3,n+4),(n,n+4,n+1),(n+5,n+2,n+1),(n+5,n+3,n+2),(n+5,n+4,n+3),(n+5,n+1,n+4)]
    for k in range(22):
        dead=k>=19; ring=k/19; a=k*2.399; up=(1.15-1.25*ring) if not dead else -1.15; L=(3.3-.5*abs(ring-.4)) if not dead else 2.2; W=.86 if not dead else .6; tx=512 if dead else 256*(k%2); d=Vector((math.cos(a),math.sin(a),0)); sd=Vector((-math.sin(a),math.cos(a),0)); p=top+d*.10+Vector((0,0,.05)); e=up; S=6; base=len(P); tw=rnd.uniform(-.25,.25)
        for i in range(S+1):
            t=i/S; dr=d*math.cos(e)+Vector((0,0,math.sin(e))); nm=(-d*math.sin(e)+Vector((0,0,math.cos(e)))); s2=(sd*math.cos(tw*t*2)+nm*math.sin(tw*t*2)); fold=.34+.25*t
            for x in(-1,0,1): P.append(tuple(p+s2*x*W*.5*1.9*(1 if t<1 else .9)-nm*abs(x)*W*fold*.75)); N.append(tuple(nm*.7+Vector((0,0,.5))+d*.2+s2*x*.35)); U.append(tile(tx,512,256,512,x*.49+.5,t*.985+.005))
            if i: q=base+i*3; F+=[(q-3,q-2,q+1,q),(q-2,q-1,q+2,q+1)]
            p=p+dr*(L/S); e-=(.24+.13*t)*(1 if not dead else .3)
    o=mesh(name,P,N,U,F); print('# palm',sum(len(f)-2 for f in F))
    # two pictures of the whole palm for the distance
    im=bleed(at); im.save('/tmp/trees/palm_a.png'); m=bpy.data.materials.new('p'); m.use_nodes=True; T=m.node_tree; b=T.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=.9; i=T.nodes.new('ShaderNodeTexImage'); i.image=bpy.data.images.load('/tmp/trees/palm_a.png'); wood=bpy.data.materials.new('w'); wood.use_nodes=True; wood.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.20,.155,.11,1)
    g=T.nodes.new('ShaderNodeMath'); g.operation='GREATER_THAN'; g.inputs[1].default_value=.4; T.links.new(i.outputs[1],g.inputs[0]); em=T.nodes.new('ShaderNodeEmission'); tr=T.nodes.new('ShaderNodeBsdfTransparent'); mx=T.nodes.new('ShaderNodeMixShader'); em.inputs[1].default_value=.85; T.links.new(i.outputs[0],em.inputs[0]); T.links.new(g.outputs[0],mx.inputs[0]); T.links.new(tr.outputs[0],mx.inputs[1]); T.links.new(em.outputs[0],mx.inputs[2]); T.links.new(mx.outputs[0],T.nodes['Material Output'].inputs[0]); o.data.materials.append(m); o.data.materials.append(wood); uv=o.data.uv_layers[0].data
    for f in o.data.polygons: f.material_index=1 if uv[f.loop_start].uv[0]<0 else 0
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.transparent_max_bounces=24; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'; sc.render.resolution_x=sc.render.resolution_y=512
    c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.type='ORTHO'; span=11.2; c.data.ortho_scale=span; hid=[x for x in sc.objects if x.type=='MESH' and x!=o]; [setattr(x,'hide_render',True) for x in hid]
    for k,a in enumerate((.3,.3+math.pi/2)): d=Vector((math.cos(a),math.sin(a),0)); c.location=Vector((0,0,span/2))+d*50; c.rotation_euler=d.to_track_quat('Z','Y').to_euler(); sc.render.filepath=f'/tmp/trees/palm_f{k}.png'; bpy.ops.render.render(write_still=True); at.paste(Image.open(f'/tmp/trees/palm_f{k}.png'),(512*k,0))
    bleed(at).save(f'{tex}/palm.webp',quality=86,method=6); o.data.materials.clear(); far(name,span,H)
scanned('jaca',13,(1.35,1.45,1.05)); scanned('island',7.5,(1.12,1.22,.95)); palm()
bpy.ops.object.select_all(action='DESELECT'); [x.select_set(x.type=='MESH') for x in sc.objects]; bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_materials='NONE')
