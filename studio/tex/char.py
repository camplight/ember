# Tileable charred-wood texture: cracked blocks elongated across the grain. R,G = normal.xy, B = crack; second file: height/ash
import numpy as np, cv2
from PIL import Image
S=1024; O='/home/claude/ember/public/assets/'; rng=np.random.default_rng(3)
def pnoise(fx,fy,s):
    r=np.random.default_rng(s); g=r.random((fy,fx)); g=np.pad(g,((0,1),(0,1)),mode='wrap'); y=np.linspace(0,fy,S,endpoint=False); x=np.linspace(0,fx,S,endpoint=False)
    iy=y.astype(int);ix=x.astype(int);fy_=(y-iy)[:,None];fx_=(x-ix)[None]; u=fx_*fx_*(3-2*fx_);v=fy_*fy_*(3-2*fy_)
    a=g[np.ix_(iy,ix)];b=g[np.ix_(iy,ix+1)];c=g[np.ix_(iy+1,ix)];d=g[np.ix_(iy+1,ix+1)]; return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
def fbm(fx,fy,s,o=4): return sum(pnoise(fx*2**k,fy*2**k,s+k)*.5**(k+1) for k in range(o))
def voro(nx,ny,warp,s,jit=.8):
    r=np.random.default_rng(s); P=r.random((ny,nx,2))*jit+(1-jit)/2; I=r.random((ny,nx)); yy,xx=np.meshgrid(np.arange(S)/S*ny,np.arange(S)/S*nx,indexing='ij'); xx=xx+(warp[0]-.5)*1.0; yy=yy+(warp[1]-.5)*1.0
    ix=np.floor(xx).astype(int);iy=np.floor(yy).astype(int); d1=np.full((S,S),9.);d2=d1.copy();idn=np.zeros((S,S))
    for a in range(-1,2):
        for b in range(-1,2):
            cx=ix+a;cy=iy+b;q=P[cy%ny,cx%nx];d=(cx+q[...,0]-xx)**2+(cy+q[...,1]-yy)**2;m=d<d1;d2=np.where(m,d1,np.minimum(d2,d));idn=np.where(m,I[cy%ny,cx%nx],idn);d1=np.where(m,d,d1)
    return np.sqrt(d2)-np.sqrt(d1),idn
w=(fbm(6,6,10),fbm(6,6,20)); e,idn=voro(7,10,w,1); c=np.clip(1-e/.17,0,1)**1.4
w2=(fbm(12,12,30),fbm(12,12,40)); e2,_=voro(19,27,w2,2); f=np.clip(1-e2/.16,0,1)**1.6
gr=pnoise(6,190,50)*.6+pnoise(12,320,51)*.4
h=.55+(idn-.5)*.22-c*.55-f*.12*(1-c)+(gr-.5)*.10+(fbm(9,9,60)-.45)*.25
h=np.clip(h,0,1); gx=(np.roll(h,-1,1)-np.roll(h,1,1))*S*.012; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*S*.012; l=1/np.sqrt(gx*gx+gy*gy+1)
crack=np.clip(cv2.GaussianBlur(np.tile(c,(1,1)).astype(np.float32),(0,0),1.2)*1.05+.45*f,0,1)
im=np.stack([(-gx*l*.5+.5),(gy*l*.5+.5),crack],-1); Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((768,768),Image.LANCZOS).save(O+'char.png')
im2=Image.open(O+'char.png'); im2.save(O+'char.webp',quality=90,method=6); import os; os.remove(O+'char.png'); print(os.path.getsize(O+'char.webp')//1024,'KB')
# general-purpose tiling noise: R low fbm, G mid, B high/white
n=np.stack([fbm(4,4,70,5),fbm(16,16,80,4),np.random.default_rng(9).random((S,S))],-1); n[...,:2]=(n[...,:2]-n[...,:2].min((0,1)))/np.ptp(n[...,:2],axis=(0,1)); n=cv2.resize(n,(512,512),interpolation=cv2.INTER_AREA); n[...,2]=np.random.default_rng(4).random((512,512))
Image.fromarray((n*255).astype(np.uint8)).save(O+'noise.png',optimize=False); Image.open(O+'noise.png').save(O+'noise.webp',quality=92,method=6); os.remove(O+'noise.png'); print(os.path.getsize(O+'noise.webp')//1024,'KB')
Image.fromarray((np.clip(np.concatenate([im,np.repeat(h[...,None],3,2)],1),0,1)*255).astype(np.uint8)).resize((1400,700)).save('char.jpg',quality=85)
