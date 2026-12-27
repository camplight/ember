# Moonlit summits above a sea of cloud: heightfield ray march into an equirectangular strip
import numpy as np, math
from numba import njit, prange
@njit(fastmath=True)
def h2(ix,iy):
    n=(ix*374761393+iy*668265263)&0xffffffff; n=((n^(n>>13))*1274126177)&0xffffffff
    return ((n^(n>>16))&0xffff)/65535.
@njit(fastmath=True)
def vn(x,y):
    ix=int(math.floor(x));iy=int(math.floor(y));fx=x-ix;fy=y-iy
    u=fx*fx*fx*(fx*(fx*6-15)+10);v=fy*fy*fy*(fy*(fy*6-15)+10)
    a=h2(ix,iy);b=h2(ix+1,iy);c=h2(ix,iy+1);d=h2(ix+1,iy+1)
    return a+(b-a)*u+(c-a)*v+(a-b-c+d)*u*v
@njit(fastmath=True)
def ridged(x,y,oc):
    s=0.;a=.55;w=1.;c=.8;sn=.6
    for o in range(oc):
        n=1-abs(2*vn(x,y)-1); n*=n; s+=a*n*w; w=min(1.,n*1.5); a*=.43
        x,y=(c*x-sn*y)*2.03+17.3,(sn*x+c*y)*2.03+9.1
    return s
@njit(fastmath=True)
def H(x,y,oc):
    d=math.sqrt(x*x+y*y); base=ridged(x*.074+3.1,y*.074+7.7,oc)
    big=vn(x*.045+11,y*.045+2)
    # one hero massif to the north, slightly left of centre
    hx=x+2.6;hy=y+14.; hero=math.exp(-(hx*hx*.013+hy*hy*.045))
    return (base*(.45+1.35*big+1.55*hero)*5.0-1.9)*min(1.,max(0.,(d-4.)/6.))-.9
@njit(fastmath=True)
def cloud(x,y):
    s=0.;a=.5
    for o in range(5): s+=a*vn(x,y); a*=.5; x=x*2.1+5.; y=y*2.1+3.
    return s
@njit(parallel=True,fastmath=True)
def render(W,Hh,e0,e1,out):
    L=np.array([-.62,.42,-.66]); L/=np.sqrt((L*L).sum())
    for py in prange(Hh):
        for px in range(W):
            r=g=b=0.
            for sub in range(4):
                az=((px+(sub%2)*.5+.25)/W)*2*math.pi; el=e1+(e0-e1)*((py+(sub//2)*.5+.25)/Hh)
                dx=math.sin(az)*math.cos(el);dz=-math.cos(az)*math.cos(el);dy=math.sin(el)
                t=3.;hit=False;step=.05; cy=1.35
                while t<60.:
                    x=dx*t;z=dz*t;y=cy+dy*t
                    if y>9. and dy>0: break
                    hh=H(x,z,7 if t<25 else 5)
                    if y<hh: hit=True;break
                    t+=max(.02,min(.6,(y-hh)*.35+.004*t))
                sky=max(0.,dy)
                sr=.012+.035*math.exp(-sky*7);sg=.026+.065*math.exp(-sky*6);sb=.062+.12*math.exp(-sky*5)
                md=max(0.,dx*L[0]+dy*L[1]+dz*L[2]); glow=.10*md**24+.05*md**6; sr+=glow*.8;sg+=glow*.95;sb+=glow*1.1
                cr,cg,cb=sr,sg,sb
                tc=1e9
                if dy<-.004: tc=(cy+.12)/-dy        # cloud deck plane
                if hit and t<tc:
                    for k in range(5):
                        tm=t-.03; y=cy+dy*tm
                        if y<H(dx*tm,dz*tm,8): t=tm
                    x=dx*t;z=dz*t;e=.012+.0012*t
                    hc=H(x,z,9);nx=hc-H(x+e,z,9);nz=hc-H(x,z+e,9);ny=e;l=1/math.sqrt(nx*nx+ny*ny+nz*nz);nx*=l;ny*=l;nz*=l
                    dif=max(0.,nx*L[0]+ny*L[1]+nz*L[2])
                    sh=1.;s=.05
                    while s<4.:
                        yy=hc+L[1]*s; k=(yy-H(x+L[0]*s,z+L[2]*s,5))/s
                        if k<.0: sh=0.;break
                        sh=min(sh,14*k); s+=.12+s*.12
                    snow=min(1.,max(0.,(ny-.36)*4.6+(vn(x*5,z*5)-.5)*.8)); rock=.10+.10*vn(x*23,z*23)
                    alb=rock*(1-snow)+.86*snow
                    lr=alb*(dif*sh*.62+.030+.03*ny);lg=alb*(dif*sh*.78+.052+.045*ny);lb=alb*(dif*sh*1.0+.10+.08*ny)
                    # pre-dawn alpenglow on the highest faces
                    ag=max(0.,nx*.8+ny*.1+nz*.35)*min(1.,max(0.,(hc-1.2)*.6)); lr+=alb*ag*.34; lg+=alb*ag*.13; lb+=alb*ag*.10
                    f=1-math.exp(-t*.030); cr=lr*(1-f)+sr*1.25*f;cg=lg*(1-f)+sg*1.25*f;cb=lb*(1-f)+sb*1.2*f
                elif tc<1e8:
                    x=dx*tc;z=dz*tc;far=min(1.,tc/70.); n=cloud(x*.5+1,z*.5); n2=cloud(x*.5+1+L[0]*.22,z*.5+L[2]*.22)
                    lit=min(1.,max(0.,.42+(n-n2)*3.8+(n-.45)*.9)); lr=.03+.20*lit;lg=.055+.26*lit;lb=.11+.34*lit
                    f=1-math.exp(-tc*.028); cr=lr*(1-f)+sr*1.35*f;cg=lg*(1-f)+sg*1.35*f;cb=lb*(1-f)+sb*1.25*f
                r+=cr;g+=cg;b+=cb
            out[py,px,0]=r*.25;out[py,px,1]=g*.25;out[py,px,2]=b*.25
if __name__=='__main__':
    import cv2,time
    W,Hh=3072,614; o=np.zeros((Hh,W,3),np.float32); t=time.time(); render(W,Hh,math.radians(-14),math.radians(58),o); print(time.time()-t)
    np.save('peaks.npy',o); cv2.imwrite('peaks.jpg',(np.clip(1-np.exp(-o*2.2),0,1)**(1/2.2)*255)[...,::-1].astype(np.uint8)[::1],[1,85])
