import numpy as np, sys, cv2, time
from numba import njit, prange
NX=NZ=128; NY=272; VOL=NX*NY*NZ; Q=(NX//4)*(NY//4)*3*4; REC=VOL+Q
raw=np.memmap('main.raw',np.uint8,mode='r'); N=len(raw)//REC
@njit(parallel=True,fastmath=True)
def project(Z,W,H,x0,x1,ytop,tilt,zc,wd,inner):
    out=np.zeros((H,W,3),np.float32); ct=np.cos(tilt); st=np.sin(tilt); n=190
    for py in prange(H):
        for px in range(W):
            sx=x0+(x1-x0)*(px+.5)/W-.5; sy=ytop*(1-(py+.5)/H); a0=0.;a1=0.;a2=0.
            for s in range(n):
                t=(s+.5)/n*1.36-.68
                y=(sy-.045)*1.0-t*st+.045; z=t*ct
                gx=(sx+.5)*NX-.5;gy=y*NX-.5;gz=(z+.5)*NZ-.5
                if gx<0 or gy<0 or gz<0 or gx>=NX-1 or gy>=NY-1 or gz>=NZ-1: continue
                i=int(gx);j=int(gy);k=int(gz);a=gx-i;b=gy-j;c=gz-k
                f=((1-a)*(1-b)*(1-c)*Z[k,j,i]+a*(1-b)*(1-c)*Z[k,j,i+1]+(1-a)*b*(1-c)*Z[k,j+1,i]+a*b*(1-c)*Z[k,j+1,i+1]+(1-a)*(1-b)*c*Z[k+1,j,i]+a*(1-b)*c*Z[k+1,j,i+1]+(1-a)*b*c*Z[k+1,j+1,i]+a*b*c*Z[k+1,j+1,i+1])/255.
                if f<.02: continue
                d=(f-zc)/wd; e=np.exp(-d*d)
                if f>zc: e=max(e,inner*(1-.75*(f-zc)))
                a0+=e; a1+=e*z; a2+=f
            out[py,px,0]=a0/n*1.36; out[py,px,1]=a1/(a0+1e-5); out[py,px,2]=a2/n*1.36
    return out
def frame(f): return np.array(raw[f*REC:f*REC+VOL]).reshape(NZ,NY,NX)
if __name__=='__main__':
    t=time.time(); ims=[]
    for f in [0,20,40,60,80,100,120,140]:
        o=project(frame(f),192,512,.2,.8,1.6,.30,.27,.085,.42)[...,0]
        x=o[...,None]*4.2; c=1-np.exp(-np.concatenate([x*3.0,x**1.6*1.9,x**2.7*1.0],-1)); ims.append(c)
    cv2.imwrite('m.jpg',(np.concatenate(ims,1)[...,::-1]*255).astype(np.uint8),[1,90]); print(N,time.time()-t)
