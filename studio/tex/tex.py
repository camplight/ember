import cv2,numpy as np,os
from PIL import Image
S='/home/claude/assets_src/tex/'; O='/home/claude/ember/public/assets/'; tot=0
def rd(n): return cv2.imread(S+n+'.jpg')[...,::-1]
def wr(n,a,q=82):
    global tot
    Image.fromarray(a).save(O+n+'.webp',quality=q,method=6); s=os.path.getsize(O+n+'.webp'); tot+=s; print(n,a.shape,s//1024,'KB')
def rs(a,s): return cv2.resize(a,(s,s),interpolation=cv2.INTER_AREA)
# one RGBA-free pair per ground: albedo, and normal.xy + height-ish luminance packed as RGB
def ground(src,out,size=1024,q=78):
    d=rs(rd(src+'_Diffuse'),size); n=rs(rd(src+'_nor_gl'),size)
    wr('g_'+out,d,q); wr('g_'+out+'_n',n,74)
for s,o in [('forrest_ground_01','pine'),('snow_02','snow'),('seaside_rock','stone'),('red_sand','dunes'),('coast_sand_05','coast'),('rock_ground_02','cave'),('leaves_forest_ground','autumn'),('brown_mud_leaves_01','jungle'),('gravel_floor_03','peak'),('leafy_grass','camp')]: ground(s,o)
d=rs(rd('burned_ground_01_Diffuse'),1024); wr('g_burnt',d,78)
for s,o in [('pine_bark','pine'),('jolcham_oak_bark_01','wet'),('bark_willow_02','hollow'),('bark_brown_02','trunk')]:
    a=rd(s+'_Diffuse'); n=rd(s+'_nor_gl'); h=rd(s+'_Displacement')
    wr('b_'+o,rs(a,1024 if o!='trunk' else 512),80); wr('b_'+o+'_n',rs(n,1024 if o!='trunk' else 512),76)
    if o!='trunk': hh=rs(h,256)[...,0]; hh=((hh.astype(float)-hh.min())/(np.ptp(hh)+1e-6)*255).astype(np.uint8); Image.fromarray(hh).convert('RGB').save(O+'b_'+o+'_h.webp',quality=90,method=6)
print(tot//1024,'KB total')
