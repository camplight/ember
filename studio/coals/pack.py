import numpy as np,cv2
from look import load
from PIL import Image
import os
O='/home/claude/ember/public/assets/'; d=load(); H=d['hgt.X']; R=H.shape[0]
# image row 0 is +Y in Blender; game z = -y, so row 0 is z = -EXT/2 already. x matches.
nx=d['Normal.X']; nz=-d['Normal.Y']; ao=d['Ambient Occlusion.R']; ao=cv2.bilateralFilter(ao.astype(np.float32),7,.35,2.2); C=d['Combined.R']; K=d['crk.X']; I=d['rnd.X']
l=np.sqrt(nx*nx+nz*nz+np.maximum(d['Normal.Z'],0)**2)+1e-6; nx,nz=nx/l,nz/l
loc=cv2.GaussianBlur(H,(0,0),R*.010); loc2=cv2.GaussianBlur(H,(0,0),R*.004); rel=np.clip((H-loc)/.10+.5,0,1); yy,xx=np.meshgrid(np.linspace(-4.2,4.2,R),np.linspace(-4.2,4.2,R),indexing='ij'); rr=np.hypot(xx,yy)
gi=np.clip(C/2.6,0,1)**.62; deep=np.clip((.30+.08*np.exp(-(rr/2.2)**2)-H)/.24,0,1); pot=np.clip(.62*gi+.34*(1-ao)**1.1*(.35+.65*deep)+.42*np.clip(K,0,1)*(.25+.75*np.clip(1-rel*1.05,0,1))+.18*deep,0,1)
pot=cv2.GaussianBlur(pot.astype(np.float32),(0,0),.7); pot*=np.clip((4.0-rr)/.12,0,1)
ash=np.clip(d['Normal.Z']*1.25-.28,0,1)*np.clip(ao*1.25-.15,0,1)*np.clip(rel*1.3,0,1)*(1-.8*np.clip(K,0,1))
u8=lambda a:np.round(np.clip(a,0,1)*255).astype(np.uint8)
A=np.stack([u8(nx*.5+.5),u8(nz*.5+.5),u8(ao)],-1); B=np.stack([u8(pot),u8(ash),u8(I)],-1)
for n,a,q in(('bed_a',A,86),('bed_b',B,84)): Image.fromarray(a).save(O+n+'.jpg',quality=q,subsampling=0,optimize=True); print(n,a.shape,os.path.getsize(O+n+'.jpg')//1024,'KB')
h=cv2.resize(cv2.GaussianBlur(H,(0,0),R/257*.42),(257,257),interpolation=cv2.INTER_AREA); import json,base64; json.dump({'b':base64.b64encode(u8(h/.6).tobytes()).decode()},open(O+'bed_h.json','w'),separators=(',',':')); print('h',h.min(),h.max())
cv2.imwrite('packed.jpg',cv2.resize(np.concatenate([A[...,::-1],np.repeat(B[...,:1],3,2),np.repeat(B[...,1:2],3,2)],1),(1800,600),interpolation=cv2.INTER_AREA),[1,85])
