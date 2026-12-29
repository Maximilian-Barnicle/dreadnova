"""Turns a scanned Poly Haven tree of millions of triangles into a game tree.
usage: build_tree.py src.gltf name outdir height        (material names must contain 'leaves')
Writes name.png (1024: two pictures of the whole tree on top, eight leaf clumps below) and name.npz (trunk mesh, places of the clumps)."""
import bpy,sys,math,numpy as np
from mathutils import Vector
src,name,out,H=sys.argv[1],sys.argv[2],sys.argv[3],float(sys.argv[4]); rnd=np.random.default_rng(5)
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src,loglevel=50); sc=bpy.context.scene
o=max((o for o in sc.objects if o.type=='MESH'),key=lambda o:len(o.data.polygons)); bpy.context.view_layer.objects.active=o; o.select_set(True); bpy.ops.object.transform_apply(); me=o.data
nv,nf=len(me.vertices),len(me.polygons); V=np.empty(nv*3,'f4'); me.vertices.foreach_get('co',V); V=V.reshape(-1,3); L=np.empty(len(me.loops),'i4'); me.loops.foreach_get('vertex_index',L); st=np.empty(nf,'i4'); me.polygons.foreach_get('loop_start',st); mi=np.empty(nf,'i4'); me.polygons.foreach_get('material_index',mi)
mats=[m.name for m in me.materials]; leaf=np.isin(mi,[i for i,m in enumerate(mats) if 'leaves' in m]); C=V[L[st]]; lo,hi=V.min(0),V.max(0); h=hi[2]-lo[2]; print('#',mats,[int((mi==i).sum()) for i in range(len(mats))],'height',h)
# camera and light: soft white from everywhere, so only the shade inside the crown stays in the picture
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(1,1,1,1); sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.max_bounces=4; sc.cycles.use_denoising=False; sc.render.film_transparent=True; sc.view_settings.view_transform='Standard'; sc.render.image_settings.color_mode='RGBA'
c=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(c); sc.camera=c; c.data.type='ORTHO'; c.data.clip_end=500
def shoot(p,d,size,res,f): c.location=Vector(p)+Vector(d).normalized()*100; c.rotation_euler=Vector(d).to_track_quat('Z','Y').to_euler(); c.data.ortho_scale=size; sc.render.resolution_x=sc.render.resolution_y=res; sc.render.filepath=f; bpy.ops.render.render(write_still=True)
mid=(lo+hi)/2; span=max(h,hi[0]-lo[0],hi[1]-lo[1])*1.02
for k,a in enumerate((.3,.3+math.pi/2)): shoot((mid[0],mid[1],lo[2]+span/2),(math.cos(a),math.sin(a),0),span,512,f'{out}/{name}_f{k}.png')
# clumps: the leaves inside small balls near the outside of the crown
leaves=C[leaf]; cen=leaves.mean(0); R=span*.085; pick=[]; cand=leaves[rnd.choice(len(leaves),4000)]; dens=np.array([(np.abs(leaves[::29]-q)<R*.8).all(1).sum() for q in cand]); order=np.argsort(-dens)
for i in order:
    if all(np.linalg.norm(cand[i]-cand[j])>R*1.7 for j in pick): pick.append(i)
    if len(pick)==8: break
import bmesh
for k,i in enumerate(pick):
    q=cand[i]; d=np.linalg.norm((C-q)*np.array([1,1,1.1]),axis=1); keep=d<R*(.80+.20*rnd.random(nf)); idx=np.nonzero(keep)[0]
    tot=np.diff(np.append(st,len(L)))[idx]; loops=np.concatenate([np.arange(st[f],st[f]+n) for f,n in zip(idx,tot)]); vi=L[loops]; u,inv=np.unique(vi,return_inverse=True)
    m=bpy.data.meshes.new('k'); m.vertices.add(len(u)); m.vertices.foreach_set('co',V[u].ravel()); m.loops.add(len(loops)); m.loops.foreach_set('vertex_index',inv.astype('i4').ravel()); m.polygons.add(len(idx)); m.polygons.foreach_set('loop_start',np.concatenate([[0],np.cumsum(tot)[:-1]]).astype('i4')); m.polygons.foreach_set('material_index',mi[idx])
    for ul in me.uv_layers: uv=np.empty(len(L)*2,'f4'); ul.data.foreach_get('uv',uv); l=m.uv_layers.new(name=ul.name); l.data.foreach_set('uv',uv.reshape(-1,2)[loops].ravel())
    for ca in me.color_attributes:
        if ca.domain in('POINT','CORNER'): q4=np.empty(len(ca.data)*4,'f4'); ca.data.foreach_get('color',q4); n4=m.color_attributes.new(ca.name,ca.data_type,ca.domain); n4.data.foreach_set('color',q4.reshape(-1,4)[u if ca.domain=='POINT' else loops].ravel())
    for x in me.materials: m.materials.append(x)
    m.update(calc_edges=True); p=bpy.data.objects.new('k',m); sc.collection.objects.link(p); o.hide_render=True; dr=q-cen; dr[2]=dr[2]*.5+.2*span*.3; shoot(q,dr,R*2.02,256,f'{out}/{name}_c{k}.png'); bpy.data.objects.remove(p); print('# clump',k,len(idx))
o.hide_render=False
# where the clumps sit: evenly spread over the leaves
s=leaves[rnd.choice(len(leaves),20000)]; P=[s[0]]; dist=np.linalg.norm(s-s[0],axis=1); N=int(sys.argv[5]) if len(sys.argv)>5 else 130
for _ in range(N-1): j=dist.argmax(); P.append(s[j]); dist=np.minimum(dist,np.linalg.norm(s-s[j],axis=1))
P=np.array(P); near=np.linalg.norm(s[:,None]-P[None],axis=2).argmin(1); P=np.array([s[near==j].mean(0) if (near==j).any() else P[j] for j in range(N)])
# trunk and thick branches
wood=next((m for m in mats if 'trunk' in m),mats[0]); print('#',[u.name for u in me.uv_layers],[(c.name,c.domain) for c in me.color_attributes]); bm=bmesh.new(); bm.from_mesh(me); bm.faces.ensure_lookup_table(); bmesh.ops.delete(bm,geom=[f for f in bm.faces if mats[mi[f.index]]!=wood],context='FACES'); t=bpy.data.meshes.new('t'); bm.to_mesh(t); bm.free(); to=bpy.data.objects.new('t',t); sc.collection.objects.link(to); o.select_set(False); bpy.context.view_layer.objects.active=to; to.select_set(True)
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=.002*h/10); bpy.ops.object.mode_set(mode='OBJECT')
d=to.modifiers.new('d','DECIMATE'); d.ratio=min(1,1500/max(1,len(t.polygons)*2)); d.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d'); t=to.data; tv=np.array([v.co for v in t.vertices]); tf=np.array([p.vertices for p in t.polygons]); print('# trunk',len(tf))
g=np.array([0,0,lo[2]]); k=H/h; np.savez(f'{out}/{name}.npz',tv=(tv-g)*k,tf=tf,P=(P-g)*k,R=R*k,span=span*k,cen=(cen-g)*k,mid=(mid-g)*k)
