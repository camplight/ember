import bpy,numpy as np,math,json,os,sys,cv2,time
from mathutils import Matrix,Vector
from PIL import Image
M='/home/claude/assets_src/models/'; O='/home/claude/ember/public/assets/'; blob=bytearray(); man={}
def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(i): bpy.ops.import_scene.gltf(filepath=f'{M}{i}/{i}.gltf'); return [o for o in bpy.data.objects if o.type=='MESH']
def only(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
def apply(o):
    only(o); bpy.ops.object.make_single_user(object=True,obdata=True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
def decimate(o,tris):
    n=sum(len(p.vertices)-2 for p in o.data.polygons)
    if n<=tris: return
    only(o); m=o.modifiers.new('d','DECIMATE'); m.ratio=tris/n; m.use_collapse_triangulate=True; bpy.ops.object.modifier_apply(modifier='d')
def ao(o,samples=48,dist=0):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=samples
    if sc.world is None: sc.world=bpy.data.worlds.new('w')
    sc.world.light_settings.distance=dist or max(o.dimensions)*.5
    a=o.data.color_attributes.new('ao','FLOAT_COLOR','CORNER'); o.data.color_attributes.active_color=a
    if not o.data.materials: o.data.materials.append(bpy.data.materials.new('m'))
    for s in o.material_slots:
        if s.material is None: s.material=bpy.data.materials.new('m')
    only(o); sc.render.bake.target='VERTEX_COLORS'; bpy.ops.object.bake(type='AO')
    v=np.zeros(len(a.data)*4,np.float32); a.data.foreach_get('color',v); return v.reshape(-1,4)[:,0]
def export(name,o,size=None,up='z',center='base',bake=True,axis=None):
    me=o.data; me.calc_loop_triangles(); A=ao(o) if bake else None
    n=len(me.loops); co=np.zeros(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)
    vi=np.zeros(n,np.int32); me.loops.foreach_get('vertex_index',vi); nr=np.zeros(n*3,np.float32); me.corner_normals.foreach_get('vector',nr); nr=nr.reshape(-1,3)
    uv=np.zeros(n*2,np.float32)
    if me.uv_layers.active: me.uv_layers.active.uv.foreach_get('vector',uv)
    uv=uv.reshape(-1,2); A=A if A is not None else np.ones(n,np.float32)
    P=co[vi]; T=np.zeros(len(me.loop_triangles)*3,np.int32); me.loop_triangles.foreach_get('loops',T)
    # Blender z-up -> y-up
    P=np.stack([P[:,0],P[:,2],-P[:,1]],1); nr=np.stack([nr[:,0],nr[:,2],-nr[:,1]],1)
    mn,mx=P.min(0),P.max(0); c=(mn+mx)/2; 
    if center=='base': c[1]=mn[1]
    P=P-c
    if size: P*=size/ (mx-mn).max()
    # weld identical corners
    q=np.concatenate([np.round(P*4000),np.round(nr*24),np.round(uv*4000)],1).astype(np.int64); _,idx,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); inv=inv.ravel()
    aoS=np.zeros(len(idx));cnt=np.zeros(len(idx)); np.add.at(aoS,inv,A); np.add.at(cnt,inv,1); aoS/=cnt
    P,nr,uv=P[idx],nr[idx],uv[idx]; T=inv[T]; mn=P.min(0);mx=P.max(0); s=(mx-mn).max(); u0=uv.min(0);us=max(1e-6,np.ptp(uv,axis=0).max())
    assert len(P)<65536,(name,len(P))
    def put(a):
        while len(blob)%4: blob.append(0)
        off=len(blob); blob.extend(a.tobytes()); return off
    pq=np.zeros((len(P),4),np.uint16); pq[:,:3]=np.round((P-mn)/s*65535); pq[:,3]=np.round(np.clip(aoS,0,1)*65535)
    nq=np.zeros((len(P),4),np.int8); nq[:,:3]=np.round(np.clip(nr,-1,1)*127); uq=np.round((uv-u0)/us*65535).astype(np.uint16)
    man[name]=dict(v=len(P),n=len(T),p=put(pq),r=put(nq),t=put(uq),i=put(T.astype(np.uint16)),o=[round(float(x),5) for x in mn],s=round(float(s),6),u=[round(float(x),5) for x in u0]+[round(float(us),6)],d=[round(float(x),4) for x in (mx-mn)])
    print(name,'verts',len(P),'tris',len(T)//3,'dims',man[name]['d'],flush=True)
def tex(src,out,size=512,q=80,kind='diff'):
    d=M+src+'/textures/'; f=[x for x in os.listdir(d) if kind in x]; 
    if not f: print('no',kind,os.listdir(d)); return
    im=Image.open(d+sorted(f)[0]).convert('RGB').resize((size,size),Image.LANCZOS); im.save(O+out+'.webp',quality=q,method=6)
def pick(objs,k): 
    objs=sorted(objs,key=lambda o:-o.dimensions.length); return objs[k]
jobs=sys.argv[1:]
def want(n): return not jobs or n in jobs
t=time.time()
def simple(src,name,tris,size,k=0,texs=True,ts=512,center='base',rot=None):
    reset(); obs=load(src); o=pick(obs,k); apply(o)
    if rot is not None: o.matrix_world=Matrix.Rotation(rot[0],4,rot[1]); apply(o)
    only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.remove_doubles(threshold=1e-5); bpy.ops.object.mode_set(mode='OBJECT')
    decimate(o,tris); export(name,o,size,center=center)
    if texs: tex(src,'p_'+name,ts); tex(src,'p_'+name+'_n',ts,76,'nor_gl')
simple('rock_moss_set_01','rockA',900,1.0,0); simple('rock_09','rockB',800,1.0); simple('namaqualand_boulder_04','rockC',1000,1.0); simple('moon_rock_04','rockD',900,1.0)
simple('tree_stump_01','stump',2200,2.6); simple('dead_tree_trunk','fallen',2600,5.2)
simple('sweet_potato','potato',620,.62,center='mid'); tex('pot_enamel_01','p_pot',512); tex('pot_enamel_01','p_pot_n',512,76,'nor_gl')
simple('rubber_boots','boot',2200,2.2); simple('garden_gloves_01','glove',2200,1.5,center='mid')
# lantern and fern may be split into several objects
for src,name,tris,size in (('wooden_lantern_01','lantern',2600,1.5),('fern_02','fern',1500,1.7),('pot_enamel_01','pot',12000,.98)):
    reset(); obs=load(src)
    if src=='fern_02': obs=[pick(obs,0)]
    for o in obs: apply(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in obs: o.select_set(True)
    bpy.context.view_layer.objects.active=obs[0]
    if len(obs)>1: bpy.ops.object.join()
    o=bpy.context.view_layer.objects.active; decimate(o,tris); export(name,o,size); print(src,os.listdir(M+src+'/textures'))
tex('wooden_lantern_01','p_lantern',512); tex('fern_02','p_fern',512)

# pinecone: 104 scales on a golden-angle spiral
reset(); V=[];F=[];U=[]; off=0; nu,nv=5,5
for k in range(104):
    tt=(k+.5)/104; ang=k*2.399963; y=-.23+.47*tt; r=.035+.050*math.sin(math.pi*min(1,.16+tt*.86))**.8; L_=.175*(math.sin(math.pi*(.17+.80*tt))**.75)*(1.0); W=.105*(.45+.75*math.sin(math.pi*(.15+.78*tt))); open_=math.radians(62-100*tt if tt<.9 else -28)
    rows=[]
    for side in (1,-1):
        for j in range(nv):
            v=j/(nv-1)
            for i in range(nu):
                u=-1+2*i/(nu-1); w=W*(.34+.66*v**.7)*(1-.30*max(0,v-.72)/.28*abs(u)**1.5); x=u*w; ln=L_*v*(1-.12*u*u*v); th=(.007+.020*v**2.2)*(1-.55*abs(u)); bump=.013*math.exp(-((v-.93)**2)/.008-u*u*4)*(side==1)
                rows.append((x,ln,side*th+bump+.030*v*v-.028*u*u*v))
    rows=np.array(rows); ca,sa=math.cos(open_),math.sin(open_); R=np.array([rows[:,0],rows[:,1]*ca-rows[:,2]*sa,rows[:,1]*sa+rows[:,2]*ca]).T   # local: x tangential, y radial, z up
    cx,sx=math.cos(ang),math.sin(ang); P=np.stack([-(sx)*R[:,0]+cx*(R[:,1]+r*.35),cx*R[:,0]+sx*(R[:,1]+r*.35),R[:,2]+y],1); V.append(P); uvk=[(j/(nv-1),((k*37)%101)/101) for s in (0,1) for j in range(nv) for i in range(nu)]; U+=uvk
    a=off; b=off+nu*nv
    for j in range(nv-1):
        for i in range(nu-1): q=j*nu+i; F.append((a+q,a+q+1,a+q+nu+1,a+q+nu)); F.append((b+q,b+q+nu,b+q+nu+1,b+q+1))
    for i in range(nu-1): q=(nv-1)*nu+i; F.append((a+q,a+q+1,b+q+1,b+q))
    for j in range(nv-1):
        q=j*nu; F.append((a+q,a+q+nu,b+q+nu,b+q)); q=j*nu+nu-1; F.append((a+q+nu,a+q,b+q,b+q+nu))
    off+=2*nu*nv
me=bpy.data.meshes.new('cone'); V=np.concatenate(V); me.from_pydata(V.tolist(),[],F); me.update(); uvl=me.uv_layers.new(name='uv'); vi=np.zeros(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi); uvl.uv.foreach_set('vector',np.array(U,np.float32)[vi].ravel()); me.shade_smooth()
o=bpy.data.objects.new('cone',me); bpy.context.scene.collection.objects.link(o); only(o); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.mesh.normals_make_consistent(inside=False); bpy.ops.object.mode_set(mode='OBJECT'); export('cone',o,.62,center='mid')
import base64; json.dump({'m':man,'b':base64.b64encode(bytes(blob)).decode()},open(O+'props.json','w'),separators=(',',':')); print('bin',len(blob)//1024,'KB',time.time()-t)
