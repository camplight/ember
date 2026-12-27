import bpy,numpy as np,sys,math,time
from chunks import *
R=3.95; EXT=8.4; RES=int(sys.argv[1]); SPP=int(sys.argv[2]); t0=time.time()
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
variants=[]
specs=[(.24,.12,.10),(.20,.14,.11),(.17,.13,.12),(.28,.11,.09),(.15,.12,.10),(.22,.16,.12),(.13,.10,.09),(.26,.13,.12),(.18,.10,.08),(.16,.15,.12),(.46,.14,.12),(.60,.15,.13),(.11,.08,.07),(.09,.08,.07)]
def lin(nt,a,b): nt.links.new(a,b)
mat=bpy.data.materials.new('coal'); mat.use_nodes=True; nt=mat.node_tree; nt.nodes.clear()
out=nt.nodes.new('ShaderNodeOutputMaterial'); dif=nt.nodes.new('ShaderNodeBsdfDiffuse'); em=nt.nodes.new('ShaderNodeEmission'); add=nt.nodes.new('ShaderNodeAddShader'); at=nt.nodes.new('ShaderNodeAttribute'); at.attribute_name='crack'
geo=nt.nodes.new('ShaderNodeNewGeometry'); sep=nt.nodes.new('ShaderNodeSeparateXYZ'); mr=nt.nodes.new('ShaderNodeMapRange'); mul=nt.nodes.new('ShaderNodeMath'); mul.operation='MULTIPLY'; mul2=nt.nodes.new('ShaderNodeMath'); mul2.operation='MULTIPLY'; mul2.inputs[1].default_value=2.4
dif.inputs[0].default_value=(.30,.30,.30,1); lin(nt,geo.outputs['Position'],sep.inputs[0]); lin(nt,sep.outputs[2],mr.inputs[0]); mr.inputs[1].default_value=.11; mr.inputs[2].default_value=.36; mr.interpolation_type='SMOOTHSTEP'; mr.inputs[3].default_value=1; mr.inputs[4].default_value=.0
mc=nt.nodes.new('ShaderNodeMapRange'); mc.inputs[3].default_value=.16; mc.inputs[4].default_value=1.1; lin(nt,at.outputs['Fac'],mc.inputs[0]); lin(nt,mc.outputs[0],mul.inputs[0]); lin(nt,mr.outputs[0],mul.inputs[1]); lin(nt,mul.outputs[0],mul2.inputs[0]); lin(nt,mul2.outputs[0],em.inputs[1]); lin(nt,dif.outputs[0],add.inputs[0]); lin(nt,em.outputs[0],add.inputs[1]); lin(nt,add.outputs[0],out.inputs[0])
for nm,src in (('hgt',sep.outputs[2]),('crk',at.outputs['Fac'])):
    a=nt.nodes.new('ShaderNodeOutputAOV'); a.aov_name=nm; lin(nt,src,a.inputs['Value'])
oi=nt.nodes.new('ShaderNodeObjectInfo'); a=nt.nodes.new('ShaderNodeOutputAOV'); a.aov_name='rnd'; lin(nt,oi.outputs['Random'],a.inputs['Value'])
hm=[]
for i,s in enumerate(specs):
    q,f,cr,idn=chunk(100+i,s,64 if i in(10,11) else 48); me=bpy.data.meshes.new(f'c{i}'); me.vertices.add(len(q)); me.vertices.foreach_set('co',q.astype(np.float32).ravel())
    me.loops.add(f.size); me.loops.foreach_set('vertex_index',f.astype(np.int32).ravel()); me.polygons.add(len(f)); me.polygons.foreach_set('loop_start',np.arange(0,f.size,4,dtype=np.int32)); me.update(calc_edges=True)
    a=me.attributes.new('crack','FLOAT','POINT'); a.data.foreach_set('value',cr.astype(np.float32)); me.shade_smooth(); me.materials.append(mat); variants.append((me,q))
print('variants',time.time()-t0,flush=True)
# settle lumps on a height grid
G=420; cell=EXT/G; Hg=np.zeros((G,G)); xs=(np.arange(G)+.5)*cell-EXT/2; X,Y=np.meshgrid(xs,xs,indexing='ij'); rr=np.hypot(X,Y)
base=.05+.10*np.exp(-(rr/2.2)**2); Hg[:]=base; rng=np.random.default_rng(5); placed=[]
from math import cos,sin
def rot(yaw,p,r):
    cy,sy=cos(yaw),sin(yaw);cp,sp=cos(p),sin(p);c,s=cos(r),sin(r); return np.array([[cy,-sy,0],[sy,cy,0],[0,0,1]])@np.array([[cp,0,sp],[0,1,0],[-sp,0,cp]])@np.array([[1,0,0],[0,c,-s],[0,s,c]])
N=1050; big=0
for n in range(N):
    k=rng.random(); a=rng.random()*2*math.pi; rad=R*math.sqrt(rng.random())
    if n<26: vi=rng.choice([10,11]); rad*=.86
    else: vi=int(rng.choice([0,1,2,3,4,5,6,7,8,9,12,13],p=[.11,.11,.11,.09,.09,.10,.08,.09,.08,.08,.03,.03]))
    if rad>3.55 and vi not in(4,6,12,13): vi=int(rng.choice([4,6,12,13]))
    if n>820: vi=int(rng.choice([12,13,6]))
    me,q=variants[vi]; sc_=rng.uniform(.82,1.14); M=rot(rng.random()*2*math.pi,rng.normal(0,.20),rng.random()*2*math.pi if vi not in(10,11) else rng.normal(0,.4)); w=(q[::7]*sc_)@M.T
    # aim each new lump at the lowest of a few candidate spots so gaps close naturally
    best=None
    for t in range(5 if n>300 else 1):
        aa=rng.random()*2*math.pi; rd=R*math.sqrt(rng.random()) if n>=26 else rad
        if vi in(0,1,2,3,5,7,9,10,11) and rd>3.5: rd=3.5*math.sqrt(rng.random())
        cx,cy=rd*cos(aa),rd*sin(aa); ix=np.clip(((w[:,0]+cx+EXT/2)/cell).astype(int),0,G-1); iy=np.clip(((w[:,1]+cy+EXT/2)/cell).astype(int),0,G-1); hh=np.percentile(Hg[ix,iy],72)
        if best is None or hh<best[0]: best=(hh,cx,cy,ix,iy)
    hh,cx,cy,ix,iy=best; low=np.percentile(w[:,2],22); b0=.05+.10*math.exp(-(math.hypot(cx,cy)/2.2)**2); z=b0+(min(hh,b0+.42)-b0)*(.34 if n<820 else .74)-low
    np.maximum.at(Hg,(ix,iy),w[:,2]+z)
    if Hg.max()>.62: pass
    ob=bpy.data.objects.new('o',me); from mathutils import Matrix
    T=np.eye(4);T[:3,:3]=M*sc_;T[:3,3]=(cx,cy,z); ob.matrix_world=Matrix(T.tolist()); sc.collection.objects.link(ob); placed.append((cx,cy,z))
# hot crumbs fill the gaps between lumps
for n in range(1500):
    vi=int(rng.choice([12,13,8,6],p=[.36,.36,.14,.14])); me,q=variants[vi]; sc_=rng.uniform(.55,1.0); a=rng.random()*2*math.pi; rd=3.9*math.sqrt(rng.random()); cx,cy=rd*cos(a),rd*sin(a)
    if Hg[int((cx+EXT/2)/cell),int((cy+EXT/2)/cell)]>.27+.08*math.exp(-(rd/2.2)**2): continue
    M=rot(rng.random()*6.28,rng.normal(0,.5),rng.random()*6.28); ob=bpy.data.objects.new('o',me); T=np.eye(4);T[:3,:3]=M*sc_;T[:3,3]=(cx,cy,.05+.10*math.exp(-(rd/2.2)**2)+rng.uniform(.0,.05)); ob.matrix_world=Matrix(T.tolist()); sc.collection.objects.link(ob)
print('placed',time.time()-t0,'max',Hg.max(),flush=True); np.save('coarse_h.npy',Hg)
# glowing floor beneath
bpy.ops.mesh.primitive_plane_add(size=EXT*1.05,location=(0,0,.035)); fl=bpy.context.object; m2=bpy.data.materials.new('floor'); m2.use_nodes=True; n2=m2.node_tree; n2.nodes.clear(); o2=n2.nodes.new('ShaderNodeOutputMaterial'); e2=n2.nodes.new('ShaderNodeEmission'); e2.inputs[1].default_value=3.2; d2=n2.nodes.new('ShaderNodeBsdfDiffuse'); ad=n2.nodes.new('ShaderNodeAddShader'); lin(n2,e2.outputs[0],ad.inputs[0]); lin(n2,d2.outputs[0],ad.inputs[1]); lin(n2,ad.outputs[0],o2.inputs[0]); fl.data.materials.append(m2)
g2=n2.nodes.new('ShaderNodeNewGeometry'); s2=n2.nodes.new('ShaderNodeSeparateXYZ'); lin(n2,g2.outputs['Position'],s2.inputs[0]); a=n2.nodes.new('ShaderNodeOutputAOV'); a.aov_name='hgt'; lin(n2,s2.outputs[2],a.inputs['Value'])
cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=EXT; co=bpy.data.objects.new('c',cam); co.location=(0,0,5); sc.collection.objects.link(co); sc.camera=co
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; bg=[n for n in w.node_tree.nodes if n.type=='BACKGROUND'][0]; bg.inputs[1].default_value=0
sc.render.engine='CYCLES'; cy=sc.cycles; cy.device='CPU'; cy.samples=SPP; cy.use_denoising=True; cy.max_bounces=4; cy.diffuse_bounces=4; cy.use_adaptive_sampling=False
sc.render.resolution_x=sc.render.resolution_y=RES; sc.render.resolution_percentage=100; vl=sc.view_layers[0]
vl.use_pass_normal=True; vl.use_pass_ambient_occlusion=True
for nm in('hgt','crk','rnd'):
    a=vl.aovs.add(); a.name=nm; a.type='VALUE'
w.light_settings.distance=.35
sc.render.image_settings.media_type='MULTI_LAYER_IMAGE'; sc.render.image_settings.file_format='OPEN_EXR_MULTILAYER'; sc.render.image_settings.color_depth='32'; sc.render.filepath='/home/claude/studio/coals/bed.exr'
bpy.ops.render.render(write_still=True); print('rendered',time.time()-t0)
