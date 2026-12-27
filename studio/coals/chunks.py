# Charcoal lumps: rounded blocks of burnt wood with deep rectangular "alligator" cracks along the grain.
import numpy as np
rng=np.random.default_rng(11)
def hashn(i,j,k,s):
    n=(i*374761393+j*668265263+k*2147483647+s*1274126177)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff
    return ((n^(n>>16))&0xffff)/65535.0
def vnoise(p,s=0):
    i=np.floor(p).astype(np.int64); f=p-i; u=f*f*f*(f*(f*6-15)+10); r=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                w=(u[:,0] if a else 1-u[:,0])*(u[:,1] if b else 1-u[:,1])*(u[:,2] if c else 1-u[:,2]); r=r+w*hashn(i[:,0]+a,i[:,1]+b,i[:,2]+c,s)
    return r
def fbm(p,s=0,o=4):
    r=0;a=.5
    for k in range(o): r=r+a*vnoise(p*2**k+k*7.1,s+k); a*=.5
    return r
def voro(p,s=0):
    i=np.floor(p).astype(np.int64); d1=np.full(len(p),9.);d2=np.full(len(p),9.);idn=np.zeros(len(p))
    for a in (-1,0,1):
        for b in (-1,0,1):
            for c in (-1,0,1):
                q=i+np.array([a,b,c]); o=np.stack([hashn(q[:,0],q[:,1],q[:,2],s+t) for t in (1,2,3)],1); d=((q+.12+.76*o-p)**2).sum(1)
                m=d<d1; d2=np.where(m,d1,np.minimum(d2,d)); idn=np.where(m,hashn(q[:,0],q[:,1],q[:,2],s+9),idn); d1=np.where(m,d,d1)
    return np.sqrt(d1),np.sqrt(d2),idn
def cube_grid(n):
    # six n x n faces of a unit cube (separate faces; seams coincide and are smoothed by normals later)
    g=np.linspace(-1,1,n); V=[];Fc=[];o=0
    for ax in range(3):
        for sg in (-1,1):
            a,b=np.meshgrid(g,g,indexing='ij'); v=np.zeros((n*n,3)); v[:,ax]=sg; v[:,(ax+1)%3]=a.ravel(); v[:,(ax+2)%3]=b.ravel()*sg
            i=np.arange((n-1)*(n-1)); r=i//(n-1); c=i%(n-1); q=r*n+c+o
            Fc.append(np.stack([q,q+n,q+n+1,q+1],1)); V.append(v); o+=n*n
    return np.concatenate(V),np.concatenate(Fc)
def chunk(seed,size,n=56):
    r=np.random.default_rng(seed); v,f=cube_grid(n)
    # spread samples, then round the block with a p-norm
    v=np.sign(v)*np.abs(v)**.92; p=r.uniform(3.2,6.5); l=(np.abs(v)**p).sum(1)**(1/p); u=v/l[:,None]
    sx,sy,sz=size; q=u*np.array([sx,sy,sz])
    # split-wood taper and bend
    t=q[:,0]/sx; q[:,1]*=1-.42*t*r.uniform(-1,1); q[:,2]*=1-.42*t*r.uniform(-1,1); q[:,2]+=.16*sx*(t*t)*r.uniform(-1,1); q[:,1]+=.35*q[:,2]*r.uniform(-1,1); q[:,0]+=.30*q[:,1]*r.uniform(-1,1)
    o=r.uniform(0,50,3); nrm=q/np.array([sx,sy,sz])**2; nrm/=np.linalg.norm(nrm,axis=1)[:,None]
    q=q+nrm*((fbm(q*4.2+o,seed,3)-.45)*.19*min(1.,.4+sy*4))[:,None]
    # cracks: cells long across the grain, warped
    w=np.stack([fbm(q*7+o+9,seed+3,2),fbm(q*7+o+21,seed+4,2),fbm(q*7+o+33,seed+5,2)],1)-.4
    ks=r.uniform(.72,1.35); pc=(q+w*.075)*np.array([9.0,14.5,14.5])*ks+o; d1,d2,idn=voro(pc,seed); e=d2-d1; crack=np.clip(1-e/.20,0,1); crack=crack**1.5
    pc2=(q+w*.03)*np.array([24,34,34])*ks+o*2; a1,a2,_=voro(pc2,seed+40); fine=np.clip(1-(a2-a1)/.22,0,1)**1.6
    grain=vnoise(np.stack([q[:,0]*9,q[:,1]*70,q[:,2]*70],1)+o,seed+6)-.5
    h=(idn-.5)*.014 - crack*.026 - fine*.0055*(1-crack) + grain*.005
    q=q+nrm*h[:,None]
    return q,f,np.clip(crack+.35*fine,0,1),idn
