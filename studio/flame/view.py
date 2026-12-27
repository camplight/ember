import numpy as np, sys, cv2
from numba import njit, prange
@njit(parallel=True, fastmath=True)
def project(Z, NX, NY, NZ, W, H, tilt, zc, wd, inner):
    # orthographic view from the side, tilted down by `tilt`; y up
    out=np.zeros((H,W),np.float32); ht=np.zeros((H,W),np.float32)
    ct=np.cos(tilt); st=np.sin(tilt); hh=NY/NX
    for py in prange(H):
        for px in range(W):
            sx=(px+.5)/W-.5
            sy=(1-(py+.5)/H)*hh*1.0      # screen up, in widths
            acc=0.; ah=0.
            n=int(NX*1.7)
            for s in range(n):
                t=(s+.5)/n*1.7-.85
                # view dir goes down by tilt: point = screen basis + dir*t
                y=sy/ct*1.0*ct*ct + 0.0 - t*st + 0.0
                y=(sy-0.03)*ct - t*st + 0.03
                z=t*ct+(sy-0.03)*st*0.0
                x=sx
                gx=(x+.5)*NX-.5; gy=y*NX-.5; gz=(z+.5)*NZ-.5
                if gx<0 or gy<0 or gz<0 or gx>=NX-1 or gy>=NY-1 or gz>=NZ-1: continue
                i=int(gx);j=int(gy);k=int(gz);a=gx-i;b=gy-j;c=gz-k
                f=0.
                f+=(1-a)*(1-b)*(1-c)*Z[k,j,i]+a*(1-b)*(1-c)*Z[k,j,i+1]+(1-a)*b*(1-c)*Z[k,j+1,i]+a*b*(1-c)*Z[k,j+1,i+1]
                f+=(1-a)*(1-b)*c*Z[k+1,j,i]+a*(1-b)*c*Z[k+1,j,i+1]+(1-a)*b*c*Z[k+1,j+1,i]+a*b*c*Z[k+1,j+1,i+1]
                f/=255.
                d=(f-zc)/wd
                e=np.exp(-d*d)
                if f>zc: e=max(e, inner*(1-(f-zc)*1.1))
                acc+=e; ah+=e*y
            out[py,px]=acc/NX; ht[py,px]=ah/(acc+1e-6)
    return out,ht
def ramp(I,h=None):
    # exposure then black-body-ish film response
    x=I[...,None]
    c=np.concatenate([x*3.2, x**1.55*2.3, x**2.6*1.6],-1)
    return 1-np.exp(-c)
if __name__=='__main__':
    fn,NX,NY=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]); NZ=NX
    vol=NX*NY*NZ; rec=vol+(NX//4)*(NY//4)*3*4
    raw=np.memmap(fn,np.uint8); n=len(raw)//rec
    pick=[int(a) for a in sys.argv[4].split(',')] if len(sys.argv)>4 else [0]
    ims=[]
    for f in pick:
        Z=np.array(raw[f*rec:f*rec+vol]).reshape(NZ,NY,NX)
        I,_=project(Z,NX,NY,NZ,256,int(256*NY/NX),0.3,0.27,0.10,0.35)
        ims.append(ramp(I*3.0))
    im=np.concatenate(ims,1)
    cv2.imwrite(sys.argv[5] if len(sys.argv)>5 else 'v.png',(im[...,::-1]*255).astype(np.uint8))
    print(n,'frames')
