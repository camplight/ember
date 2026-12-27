import bpy,sys,numpy as np,math
from mathutils import Vector
ids=sys.argv[2:]; bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene; off=0; info=[]
for i in ids:
    before=set(bpy.data.objects); bpy.ops.import_scene.gltf(filepath=f'/home/claude/assets_src/models/{i}/{i}.gltf'); new=[o for o in bpy.data.objects if o not in before and o.type=='MESH']
    pts=np.concatenate([np.array([o.matrix_world@v.co for v in o.data.vertices]) for o in new]); mn,mx=pts.min(0),pts.max(0); d=mx-mn; info.append((i,[o.name for o in new][:6],sum(len(o.data.polygons) for o in new),np.round(d,3).tolist()))
    k=1.0/d.max(); 
    for o in new:
        if o.parent is None: o.matrix_world=__import__('mathutils').Matrix.Translation((off-(mn[0]+mx[0])/2*k,-(mn[1]+mx[1])/2*k,-mn[2]*k))@__import__('mathutils').Matrix.Scale(k,4)@o.matrix_world
    off+=1.15
print(*info,sep='\n')
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cx=(off-1.15)/2; co.location=(cx,-3.0-off*.35,1.6+off*.1); co.rotation_euler=(Vector((cx,0,.25))-co.location).to_track_quat('-Z','Y').to_euler(); cam.lens=35 if off>3 else 42
l=bpy.data.lights.new('l','AREA'); l.energy=260; l.size=2; lo=bpy.data.objects.new('l',l); lo.location=(cx-2,-3,3.5); lo.rotation_euler=(Vector((cx,0,0))-lo.location).to_track_quat('-Z','Y').to_euler(); sc.collection.objects.link(lo)
w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=.35
sc.render.engine='CYCLES'; sc.cycles.samples=24; sc.cycles.use_denoising=True; sc.render.resolution_x=1300; sc.render.resolution_y=int(1300*min(.6,1.3/off)); sc.render.image_settings.file_format='JPEG'; sc.render.filepath=sys.argv[1]; bpy.ops.render.render(write_still=True)
