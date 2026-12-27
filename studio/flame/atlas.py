import numpy as np, cv2, os
fr=np.load('proj.npy').astype(np.float32); m=fr[...,0]
a,L,K=24,64,14; H,W=m.shape[1:]
loop=[]
for i in range(L):
    x=m[a+i]
    if i>=L-K:
        k=(i-(L-K)+.5)/K; k=k*k*(3-2*k); x=x*(1-k)+m[a+i-L]*k
    loop.append(x)
loop=np.stack(loop)
# remove the hard burner cut: feather the first centimetres into the coals
yy=(H-np.arange(H)-.5)/H*1.6; xx=(np.arange(W)+.5)/W*.6-.3
base=np.clip((yy[:,None]-.012-.045*(1-np.sqrt(np.clip(1-(xx[None]/.21)**2,0,1))))/.07,0,1); base=base*base*(3-2*base); edge=np.clip((.3-np.abs(xx))/.05,0,1)[None]; top=np.clip((1.6-yy)/.18,0,1)[:,None]
loop*=(base*edge*top)[None]
fw,fh=160,416
def enc(x): return np.clip(np.sqrt(np.clip(x,0,None)/.150),0,1)
sm=[cv2.GaussianBlur(cv2.resize(x,(fw,fh),interpolation=cv2.INTER_AREA),(0,0),.45) for x in loop]
E=[enc(x) for x in sm]
A=np.zeros((fh*8,fw*8),np.float32)
for i,e in enumerate(E): r,c=divmod(i,8); A[r*fh:(r+1)*fh,c*fw:(c+1)*fw]=e
img=(A*255+np.random.default_rng(1).random(A.shape)*.8).clip(0,255).astype(np.uint8)
from PIL import Image
out='/home/claude/ember/public/assets/'; Image.fromarray(img).convert('RGB').save(out+'flame.webp',quality=86,method=6); print('flame',img.shape,os.path.getsize(out+'flame.webp')//1024,'KB')
# motion between neighbouring frames, for smooth slow motion
dis=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); mw,mh=40,104; M=np.zeros((mh*8,mw*8,3),np.uint8); mx=0
for i in range(L):
    p=(E[i]**.8*255).astype(np.uint8); q=(E[(i+1)%L]**.8*255).astype(np.uint8); fl=dis.calc(p,q,None); w=cv2.GaussianBlur(E[i]+.02,(0,0),5)[...,None]
    fl=cv2.GaussianBlur(fl*w,(0,0),5)/cv2.GaussianBlur(w,(0,0),5)[...,None]; fl=np.clip(fl,-23,23); mx=max(mx,np.abs(fl).max()); f=cv2.resize(fl,(mw,mh),interpolation=cv2.INTER_AREA); r,c=divmod(i,8)
    M[r*mh:(r+1)*mh,c*mw:(c+1)*mw,0]=np.clip(f[...,0]/24*127+128,0,255); M[r*mh:(r+1)*mh,c*mw:(c+1)*mw,1]=np.clip(f[...,1]/24*127+128,0,255)
Image.fromarray(M).save(out+'flame_mv.webp',quality=92,method=6); print('mv',mx,os.path.getsize(out+'flame_mv.webp')//1024,'KB'); np.save('E.npy',np.stack(E).astype(np.float16))
# preview with the shading ramp the game will use
def ramp(e,gold=0.):
    I=e**2*2.2; r=I*3.4;g=I**1.42*2.3;b=I**2.5*1.25; return 1-np.exp(-np.stack([r,g,b],-1)*1.25)
cv2.imwrite('atlas.jpg',(np.concatenate([ramp(E[i]) for i in range(0,64,8)],1)[...,::-1]*255).astype(np.uint8),[1,92])
