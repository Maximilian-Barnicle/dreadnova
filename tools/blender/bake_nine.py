# second half of build_nine.py: own texture coordinates, two baked pictures, mirrored left side, export
import numpy as np,time
T0=time.time(); sc=bpy.context.scene; sc.render.engine='CYCLES'; w=D.worlds.new('w'); sc.world=w; sc.render.threads_mode='AUTO'
L=[o for o in O.values() if any(p.material_index==0 for p in o.data.polygons)]
# faces that nobody can ever see, because other pieces of the same part cover them, are thrown away
from mathutils.bvhtree import BVHTree
from mathutils import noise as _n
DIR=[Vector((math.cos(i*2.39996)*math.sqrt(1-((i+.5)/40)**2),math.sin(i*2.39996)*math.sqrt(1-((i+.5)/40)**2),(i+.5)/40)) for i in range(40)]; gone=0
for o in L:
    b=bmesh.new(); b.from_mesh(o.data); T=BVHTree.FromBMesh(b); kill=[]
    for f in b.faces:
        q=f.normal.to_track_quat('Z','Y'); c=f.calc_center_median(); pts=[c]+[c+(v.co-c)*.86 for v in f.verts]; seen=False
        for p in pts:
            p=p+f.normal*.006
            if any(T.ray_cast(p,q@d,30)[0] is None for d in DIR): seen=True; break
        if not seen: kill.append(f)
    gone+=len(kill); bmesh.ops.delete(b,geom=kill,context='FACES'); b.to_mesh(o.data); b.free()
print('hidden faces removed',gone,round(time.time()-T0),'s')
bpy.ops.object.select_all(action='DESELECT')
for o in L: o.select_set(True); o.data.uv_layers.new(name='UVMap')
bpy.context.view_layer.objects.active=L[0]; bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
bpy.ops.uv.smart_project(angle_limit=math.radians(80),island_margin=0,area_weight=0); bpy.ops.uv.average_islands_scale(); bpy.ops.uv.pack_islands(margin=2.2/SIZE,rotate=True,margin_method='FRACTION'); bpy.ops.object.mode_set(mode='OBJECT')
# lamps need no place in the picture
print('uv',round(time.time()-T0),'s')
lay=sum(abs(sum(u[i-1][0]*u[i][1]-u[i][0]*u[i-1][1] for i in range(len(u))))/2 for o in L for p in o.data.polygons if p.material_index==0 for u in [[o.data.uv_layers[0].data[k].uv for k in p.loop_indices]]); print("texture used",round(lay,2))
def bake(name,kind):
    img=D.images.new(name,SIZE,SIZE,float_buffer=False,is_data=True); img.generated_color=(.0,1,0,1) if kind=='wear' else (.5,.5,1,1)
    for m in MM.values():
        nt=m.node_tree; nt.nodes.clear(); N=nt.nodes.new; K=nt.links.new; O_=N('ShaderNodeOutputMaterial'); E=N('ShaderNodeEmission'); K(E.outputs[0],O_.inputs[0]); I=N('ShaderNodeTexImage'); I.image=img; nt.nodes.active=I; I.select=True
        def math_(op,a,b=None,c=None,clamp=False):
            n=N('ShaderNodeMath'); n.operation=op; n.use_clamp=clamp
            for i,v in enumerate((a,b,c)):
                if v is None: continue
                if isinstance(v,(int,float)): n.inputs[i].default_value=v
                else: K(v,n.inputs[i])
            return n.outputs[0]
        def ramp(x,a,b): n=N('ShaderNodeMapRange'); n.interpolation_type='SMOOTHSTEP'; K(x,n.inputs[0]); n.inputs[1].default_value=a; n.inputs[2].default_value=b; return n.outputs[0]
        tc=N('ShaderNodeTexCoord').outputs['Object']
        def noise(scale,sq=(1,1,1),detail=6,rough=.62):
            mp=N('ShaderNodeMapping'); K(tc,mp.inputs[0]); mp.inputs[3].default_value=sq; n=N('ShaderNodeTexNoise'); K(mp.outputs[0],n.inputs['Vector']); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=detail; n.inputs['Roughness'].default_value=rough; return n.outputs[0]
        bev=N('ShaderNodeBevel'); bev.samples=6; bev.inputs[0].default_value=.045 if kind=='wear' else .028
        if kind=='wear':
            geo=N('ShaderNodeNewGeometry'); dt=N('ShaderNodeVectorMath'); dt.operation='DOT_PRODUCT'; K(bev.outputs[0],dt.inputs[0]); K(geo.outputs['Normal'],dt.inputs[1]); edge=ramp(math_('SUBTRACT',1,dt.outputs['Value']),.004,.13)
            ao=N('ShaderNodeAmbientOcclusion'); ao.samples=6; ao.inputs['Distance'].default_value=.75; ao.only_local=True; A=ao.outputs['AO']; near=N('ShaderNodeAmbientOcclusion'); near.samples=4; near.inputs['Distance'].default_value=.14; near.only_local=True; C=near.outputs['AO']
            big,mid,fine=noise(.9),noise(4.2),noise(17,detail=4)
            # paint is only gone in patches where an edge really gets hit; single chips and long scratches on the faces
            hit=math_('MULTIPLY',edge,ramp(C,.55,.95)); pat=ramp(math_('ADD',math_('MULTIPLY',big,.55),math_('MULTIPLY',mid,.55)),.50,.66)
            chips=math_('MULTIPLY',ramp(math_('ADD',math_('MULTIPLY',fine,.45),math_('MULTIPLY',mid,.6)),.635,.68),ramp(big,.52,.64)); scr=math_('MULTIPLY',ramp(noise(7,(.35,6,6),3),.70,.74),ramp(noise(1.7),.55,.66))
            bare=math_('ADD',math_('MULTIPLY',math_('MULTIPLY',hit,1.5),math_('ADD',pat,.12)),math_('MAXIMUM',math_('MULTIPLY',chips,.75),math_('MULTIPLY',scr,.5)),clamp=True)
            # rust sits where water stays and runs down from there
            run=ramp(noise(3.4,(2.6,2.6,.22),5),.50,.68); rust=math_('ADD',math_('MULTIPLY',math_('SUBTRACT',1,ramp(C,.35,.95)),math_('ADD',mid,.25)),math_('MULTIPLY',math_('MULTIPLY',run,ramp(big,.44,.60)),.65),clamp=True)
            cb=N('ShaderNodeCombineColor'); K(bare,cb.inputs[0]); K(math_('MULTIPLY',ramp(A,.0,.92),math_('ADD',math_('MULTIPLY',C,.35),.65)),cb.inputs[1]); K(rust,cb.inputs[2]); K(cb.outputs[0],E.inputs[0])
        else:
            # rounded edges, dents and the grain of cast metal
            bp=N('ShaderNodeBump'); bp.inputs['Distance'].default_value=.05; bp.inputs['Strength'].default_value=.55; K(math_('ADD',math_('MULTIPLY',noise(1.5,detail=2),.9),math_('ADD',math_('MULTIPLY',noise(6.5,detail=3),.22),math_('MULTIPLY',noise(30,detail=2),.035))),bp.inputs['Height']); K(bev.outputs[0],bp.inputs['Normal'])
            vt=N('ShaderNodeVectorTransform'); vt.vector_type='NORMAL'; vt.convert_from='WORLD'; vt.convert_to='OBJECT'; K(bp.outputs[0],vt.inputs[0]); ma=N('ShaderNodeVectorMath'); ma.operation='MULTIPLY_ADD'; K(vt.outputs[0],ma.inputs[0]); ma.inputs[1].default_value=(.5,.5,.5); ma.inputs[2].default_value=(.5,.5,.5); K(ma.outputs[0],E.inputs[0])
    sc.cycles.samples=SMP; sc.render.bake.margin=6; sc.render.bake.use_clear=False; sc.view_settings.view_transform='Raw'
    for o in L:
        for x in O.values(): x.hide_render=x is not o; x.select_set(x is o)
        bpy.context.view_layer.objects.active=o; bpy.ops.object.bake(type='EMIT')
    a=np.empty(SIZE*SIZE*4,np.float32); img.pixels.foreach_get(a); a=a.reshape(SIZE,SIZE,4)[::-1,:,:3]; print(name,round(time.time()-T0),'s',a.mean((0,1))); np.save(f'/tmp/{name}.npy',(a*255+.5).clip(0,255).astype(np.uint8))
SMP=8
if BAKE: bake('nine_d','wear'); bake('nine_n','normal')
for o in O.values(): o.hide_render=False
# mirrored left side: alpha of the vertex colour tells the game to flip the normal
for n in[n for n in O if n.endswith('R')]:
    o=O[n]; me=o.data.copy(); q=D.objects.new(n[:-1]+'L',me); bpy.context.collection.objects.link(q); O[q.name]=q
    b=bmesh.new(); b.from_mesh(me); 
    for v in b.verts: v.co.x*=-1
    bmesh.ops.reverse_faces(b,faces=b.faces); c=b.loops.layers.float_color['Col']
    for f in b.faces:
        for l in f.loops: k=l[c]; l[c]=(k[0],k[1],k[2],0)
    b.to_mesh(me); b.free()
print('TRIS',sum(len(f.vertices)-2 for o in O.values() for f in o.data.polygons),len(O))
if prev:
    P0={'pelvis':(0,0,6.6),'torso':(0,0,7.5),'head':(0,.95,11.4),'core':(0,1.08,9.55),'pod':(-2.2,-.6,11.2)}
    for i in range(3): P0[f'petal{i}']=(0,1.36,9.55)
    for s,S in((1,'R'),(-1,'L')): P0.update({'arm'+S:(s*3.1,0,10.5),'fore'+S:(s*3.25,.1,7.8),'fist'+S:(s*3.25,.4,4.9),'thigh'+S:(s*1.35,0,6.3),'shin'+S:(s*1.45,.25,3.2),'knee'+S:(s*1.45,.35,3.2),'foot'+S:(s*1.5,0,.75)})
    for n,o in O.items(): o.location=P0[n]
    for n,m in MM.items():
        nt=m.node_tree; nt.nodes.clear(); O_=nt.nodes.new('ShaderNodeOutputMaterial'); b=nt.nodes.new('ShaderNodeBsdfPrincipled'); nt.links.new(b.outputs[0],O_.inputs[0]); v=nt.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; nt.links.new(v.outputs[0],b.inputs['Base Color']); b.inputs['Metallic'].default_value=.5; b.inputs['Roughness'].default_value=.42
        if n!='metal': b.inputs['Emission Color'].default_value=(1,.12,.02,1); b.inputs['Emission Strength'].default_value=3
    sc.view_settings.view_transform='AgX'; sc.render.resolution_x=1500; sc.render.resolution_y=1000; sc.cycles.samples=14; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[0].default_value=(.45,.55,.7,1); w.node_tree.nodes['Background'].inputs[1].default_value=.7
    l=D.objects.new('s',D.lights.new('s','SUN')); l.data.energy=4; l.rotation_euler=(-.7,.35,.3); bpy.context.collection.objects.link(l); e=D.objects.new('t',None); e.location=(0,0,6.4); bpy.context.collection.objects.link(e); cam=D.objects.new('c',D.cameras.new('c')); bpy.context.collection.objects.link(cam); sc.camera=cam; cam.data.lens=34; k=cam.constraints.new('TRACK_TO'); k.target=e; k.track_axis='TRACK_NEGATIVE_Z'; k.up_axis='UP_Y'
    for i,loc in enumerate(((8,16,5),(-13,-12,8),(4.5,7,10.5))):
        if i==2: e.location=(0,0,9.8)
        cam.location=loc; sc.render.resolution_x=760 if i<2 else 900; sc.render.filepath=prev.replace('.png',f'{i}.png'); bpy.ops.render.render(write_still=True)
    for o in O.values(): o.location=(0,0,0)
bpy.ops.object.select_all(action='DESELECT')
for m in MM.values(): m.node_tree.nodes.clear(); O_=m.node_tree.nodes.new('ShaderNodeOutputMaterial'); b=m.node_tree.nodes.new('ShaderNodeBsdfPrincipled'); m.node_tree.links.new(b.outputs[0],O_.inputs[0]); v=m.node_tree.nodes.new('ShaderNodeVertexColor'); v.layer_name='Col'; m.node_tree.links.new(v.outputs[0],b.inputs['Base Color'])
for o in O.values(): c=o.data.color_attributes; c.active_color=c['Col']; c.render_color_index=c.find('Col'); o.select_set(True)
bpy.ops.export_scene.gltf(filepath=out,use_selection=True,export_animations=False,export_vertex_color='ACTIVE',export_all_vertex_colors=False,export_texcoords=True)
print('done',round(time.time()-T0),'s')
