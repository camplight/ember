# Tileable charred wood: long checks that follow the grain, short breaks across it, like the skin of a burnt log. R,G = normal.xy, B = crack
import numpy as np, cv2, os
from PIL import Image
S=1024; O='/home/claude/ember/public/assets/'
def pnoise(fx,fy,s):
    r=np.random.default_rng(s); g=r.random((fy,fx)); g=np.pad(g,((0,1),(0,1)),mode='wrap'); y=np.linspace(0,fy,S,endpoint=False); x=np.linspace(0,fx,S,endpoint=False)
    iy=y.astype(int);ix=x.astype(int);fy_=(y-iy)[:,None];fx_=(x-ix)[None]; u=fx_*fx_*(3-2*fx_);v=fy_*fy_*(3-2*fy_)
    a=g[np.ix_(iy,ix)];b=g[np.ix_(iy,ix+1)];c=g[np.ix_(iy+1,ix)];d=g[np.ix_(iy+1,ix+1)]; return (a*(1-u)+b*u)*(1-v)+(c*(1-u)+d*u)*v
def fbm(fx,fy,s,o=4): return sum(pnoise(fx*2**k,fy*2**k,s+k)*.5**(k+1) for k in range(o))
Y,X=np.meshgrid(np.arange(S)/S,np.arange(S)/S,indexing='ij')
def checks(rows,cols,seed,wob,slant,w_long,w_cross):
    """Rows of blocks, each row cut at its own places. Returns crack strength and a block id."""
    r=np.random.default_rng(seed); wy=(fbm(3,2,seed+100)-.47)*wob+(fbm(9,8,seed+110,4)-.47)*wob*.62; yy=(Y+wy)%1
    b=np.cumsum(r.uniform(.62,1.45,rows)); b=b/b[-1]; b=np.concatenate([[0],b]); k=np.clip(np.searchsorted(b,yy.ravel(),side='right')-1,0,rows-1).reshape(S,S)
    lo,hi=b[k],b[k+1]; dl=np.minimum(yy-lo,hi-yy); near=np.where(yy-lo<hi-yy,k,(k+1)%rows)
    amp=r.uniform(.45,1.0,rows); lw=w_long*amp[near]*(.45+1.1*pnoise(5,rows,seed+130))
    long_=np.exp(-(dl/lw)**1.15)*np.clip(2.3*pnoise(6,rows*2,seed+140)-.42,.06,1)
    cross=np.zeros((S,S)); ids=np.zeros((S,S)); wx=(fbm(7,13,seed+150,4)-.47)*slant
    for i in range(rows):
        m=k==i; n=max(3,int(round(cols*r.uniform(.75,1.3)))); c=np.sort((np.arange(n)+r.uniform(.02,.98,n))/n); c=(c+r.random())%1; c=np.sort(c); xx=(X+wx+(yy-lo)*r.uniform(-1,1)*slant*4)%1; d=np.full((S,S),9.); a=np.zeros((S,S)); st=r.uniform(.12,1.,n)**1.2
        for j in range(n):
            q=np.abs(((xx-c[j]+.5)%1)-.5); u=q<d; d=np.where(u,q,d); a=np.where(u,st[j],a)
        t=np.exp(-(d/(w_cross*(.4+.8*a)))**1.15)*a; cross=np.where(m,t,cross); g=np.searchsorted(c,xx.ravel()).reshape(S,S)%n; ids=np.where(m,np.modf(np.sin(g*12.9898+i*78.233+seed)*43758.5453)[0]%1,ids)
    return np.clip(np.maximum(long_,cross)+.35*np.minimum(long_,cross),0,1),ids
c,idn=checks(9,7,3,.150,.085,.0100,.0072); f,_=checks(23,15,8,.075,.045,.0036,.0028)
fine=f*np.clip(fbm(5,5,61)*2.2-.45,0,1)
gr=pnoise(5,220,50)*.55+pnoise(9,400,51)*.45
pil=1-np.clip(cv2.GaussianBlur(c.astype(np.float32),(0,0),9,borderType=cv2.BORDER_WRAP if False else cv2.BORDER_REFLECT)*1.5,0,1)
h=.50+(idn-.5)*.20-c*.55-fine*.14*(1-c)+(gr-.5)*.13+(fbm(9,9,60)-.45)*.22+pil*.10
h=np.clip(h,0,1); gx=(np.roll(h,-1,1)-np.roll(h,1,1))*S*.012; gy=(np.roll(h,-1,0)-np.roll(h,1,0))*S*.012; l=1/np.sqrt(gx*gx+gy*gy+1)
halo=cv2.GaussianBlur(np.tile(c,(1,1)).astype(np.float32),(0,0),5)
crack=np.clip(c*.95+halo*.38+.34*fine,0,1)
im=np.stack([(-gx*l*.5+.5),(gy*l*.5+.5),crack],-1); a=Image.fromarray((np.clip(im,0,1)*255).astype(np.uint8)).resize((768,768),Image.LANCZOS); a.save('/tmp/char2.png'); a.save(O+'char.webp',quality=90,method=6); print(os.path.getsize(O+'char.webp')//1024,'KB')
Image.fromarray((np.clip(np.concatenate([im,np.repeat(im[...,2:3],3,2),np.repeat(h[...,None],3,2)],1),0,1)*255).astype(np.uint8)).resize((1536,512),Image.LANCZOS).save('/tmp/char2.jpg',quality=90)
