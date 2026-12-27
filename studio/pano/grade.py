# Turn daylight / night photographs into ten graded night backdrops (equirect strips, -14..58 deg)
import cv2,numpy as np,os,sys
W,H=3072,614; E0,E1=-14,58
SRC='/home/claude/assets_src/hdr/'
OUT='/home/claude/studio/pano/out/'; os.makedirs(OUT,exist_ok=True)
def strip(name,roll=0.0):
    im=cv2.imread(SRC+name+'.hdr',cv2.IMREAD_UNCHANGED)[...,::-1].astype(np.float32); h,w=im.shape[:2]
    a=im[int(h*(90-E1)/180):int(h*(90-E0)/180)]
    a=np.roll(a,int(-roll*w),1)
    a=cv2.resize(np.minimum(a,np.percentile(a,99.97)*4),(W,H),interpolation=cv2.INTER_AREA); return a
def lum(a): return a@np.array([.2126,.7152,.0722],np.float32)
def norm(a,p=50,k=.18): return a*(k/np.percentile(lum(a),p))
def curve(l,g,lo=0,hi=1): return np.clip((l-lo)/(hi-lo),0,None)**g
def tint(a,sh,hi,sat=.35,g=1.,ex=1.):
    # luminance-driven night tint with some of the photograph's own colour left in
    l=lum(a)*ex; l=l/(1+l); l=np.clip(l,0,1)**g
    t=np.array(sh)[None,None]*(1-l[...,None])+np.array(hi)[None,None]*l[...,None]
    c=a/(lum(a)[...,None]+1e-5); c=np.clip(1+(c-1)*sat,0,3)
    return t*l[...,None]*c
def elev(): return np.linspace(E1,E0,H)[:,None,None]
def az(): return (np.linspace(0,360,W,endpoint=False)[None,:,None]-180)   # hero direction in the middle
def disc(a0,e0,s): d=((az()-a0+180)%360-180); return np.exp(-((d**2+(elev()-e0)**2)/(2*s*s)))
rng=np.random.default_rng(7)
def stars(n,mask=None,blue=.2):
    s=np.zeros((H,W,3),np.float32); e=rng.random(n)**.8*(E1+2)+2; y=((E1-e)/(E1-E0)*H); x=rng.random(n)*W; m=rng.pareto(2.2,n)*.10+.03; m=np.minimum(m,3)
    for i in range(n):
        yy,xx=int(y[i]),int(x[i])
        if 1<=yy<H-1 and 1<=xx<W-1:
            c=np.array([1+rng.random()*.3-blue*.5,1,1+blue+rng.random()*.3]); s[yy,xx]+=c*m[i]*2
            if m[i]>.5: s[yy-1:yy+2,xx-1:xx+2]+=c*m[i]*.35
    return s if mask is None else s*mask
def save(n,a,scale=1.0):
    a=np.clip(a*scale,0,1)
    # soften the lowest rows into the near ground so geometry can meet it
    im=(np.sqrt(a)*255+rng.random(a.shape)*.9).astype(np.uint8)
    cv2.imwrite(OUT+n+'.png',im[...,::-1]); return im
def pine():
    a=norm(strip('misty_pines',.03),50,.30); l=lum(a)
    c=tint(a,(.010,.030,.036),(.20,.42,.46),.30,1.75,1.5)
    c*=np.clip(1.12-(elev()/70),.25,1.2); c+=disc(-16,24,13)*np.array([.20,.34,.36])*np.clip(l*2.6,0,1)[...,None]**2+disc(-16,24,30)*np.array([.05,.10,.11])*np.clip(l*2,0,1)[...,None]
    return save('pine',c,1.15)
def snow():
    a=norm(strip('snowy_forest_path_01',-.12),50,.26); c=tint(a,(.012,.030,.075),(.26,.42,.70),.55,1.7,1.25)
    c*=np.clip(1.1-(elev()/85),.3,1.1); c+=disc(24,30,22)*np.array([.05,.09,.15]); return save('snow',c,1.05)
def stone():
    a=norm(strip('rogland_clear_night',-.02),50,.22); l=lum(a); sky=np.clip((elev()-0)/9,0,1)
    c=tint(a,(.010,.010,.024),(.36,.34,.62),.55,2.1,1.7); g=np.clip((l-.10)/.15,0,1)[...,None]
    e=elev(); x=az(); wob=6*np.sin(x*.045+.4)+4*np.sin(x*.11+2)+2.5*np.sin(x*.27); band=np.exp(-((e-(24+wob))/7.5)**2)*np.clip((e-(14+wob))/9,0,1)
    ray=.55+.45*np.sin(x*1.35+3*np.sin(x*.21))*np.sin(x*.47+1.3); aur=band*ray*np.clip(1-((x+8)/95)**2,0,1)
    c+=aur*sky*(np.array([.05,.44,.30])*np.clip(1.5-(e-20)/22,0,1)+np.array([.30,.10,.42])*np.clip((e-24-wob)/16,0,1))*.55
    return save('stone',c,1.0)
def dunes():
    a=norm(strip('qwantani_dusk_2',.06),60,.30); e=elev(); c=tint(a,(.05,.012,.022),(1.0,.40,.30),1.25,1.55,1.5)
    c*=np.clip(1.15-e/52,.10,1.2); c*=np.array([1.0,.72,.92]); c+=disc(4,3,16)*np.array([.42,.12,.05]); 
    t=np.clip((e-5)/22,0,1); t=t*t*(3-2*t); c=c*(1-t)+c*np.array([.42,.72,1.75])*t; c*=.66; c+=stars(1500)*np.clip((e-12)/20,0,1)*.9; c*=np.where(e<0,.60,1); return save('dunes',c,1.0)
def coast():
    a=norm(strip('ingwe_beach_dusk_2',-.19),50,.24); l=lum(a); c=tint(a,(.008,.020,.030),(.34,.50,.56),.45,1.95,1.55); e=elev()
    c*=1+1.5*np.exp(-((e-7)/9.)**2); c+=disc(-7,7.5,6.5)*np.array([.36,.46,.47])*np.clip(l*3,0,1)[...,None]+disc(-7,7.5,20)*np.array([.05,.075,.085])*np.clip(l*3,0,1)[...,None]; c*=np.where(e<0,.45,1); return save('coast',c,1.15)
def cave():
    a=norm(strip('small_cave',.0536),45,.20); l=lum(a); hole=np.clip((l-1.2)/1.5,0,1)[...,None]; hole=cv2.GaussianBlur(hole[...,0],(0,0),2)[...,None]
    c=tint(np.minimum(a,1.2),(.008,.010,.024),(.20,.26,.42),.45,2.0,1.35); c*=1-hole*.9; c+=hole*np.array([.17,.36,.54])*np.clip(.55+.16*l[...,None],0,1.05)*(.62+.38*np.clip((elev()+6)/40,0,1))
    for x,y,s,col in [(-66,6,13,(.20,.09,.40)),(-30,4,13,(.05,.32,.41)),(52,3,13,(.23,.09,.43)),(80,8,12,(.06,.30,.40)),(140,5,16,(.05,.30,.42)),(-130,7,16,(.05,.28,.38))]: c+=disc(x,y,s)*np.array(col)*np.clip(l*2.2+.08,0,1)[...,None]*1.2*(1-hole)
    return save('cave',c,1.0)
def autumn():      # a harvest moon low in the trees, indigo above it
    a=norm(strip('autumn_forest_04',.09),50,.26); l=lum(a); e=elev(); blue=np.clip((a[...,2]-a[...,0])*3.2,0,1)[...,None]; k=np.exp(-(np.abs((az()-2+180)%360-180)/58)**2)
    c=tint(a,(.022,.010,.018),(.70,.29,.115),.85,1.65,1.35)*(.42+.58*k)+np.array([.010,.008,.020])*np.clip(l,0,1)[...,None]; sky=np.array([.060,.040,.098])*np.clip(1.15-e/70,.25,1)+np.array([.56,.200,.045])*np.exp(-(np.clip(e-3,0,99)/11.)**1.4)*k+np.array([.05,.016,.030])*np.exp(-np.clip(e,0,99)/16.)
    c=c*(1-blue*.85)+sky*blue*.85; c+=disc(2,5,8)*np.array([.52,.20,.045])*np.clip(l*2.2,0,1)[...,None]; c*=np.clip(1.05-e/95,.3,1); return save('autumn',c,.86)
def rain():
    a=norm(strip('rainforest_trail',.02),50,.24); l=lum(a); c=tint(np.minimum(a,2.2),(.004,.016,.012),(.20,.46,.30),.75,2.1,1.25); e=elev()
    c+=disc(-20,26,11)*np.array([.16,.30,.24])*np.clip(l*1.4,0,1)[...,None]; c*=np.clip(1.1-e/80,.3,1.1); return save('rain',c,1.0)
def peaks():
    p=np.load('peaks.npy'); p=np.roll(p,W//2,1); e=elev(); c=p*.62; c*=np.clip(1.05-e/70,.18,1)
    st=stars(4200)
    x=az(); mw=np.exp(-(((e-14)-(x+70)*.42)/9.)**2); n=cv2.GaussianBlur(rng.random((H,W)).astype(np.float32),(0,0),9); n=(n-n.mean())/n.std()
    mw=mw*np.clip(.55+.33*n[...,None],0,1.6)*np.clip((e-10)/18,0,1); sky=np.clip((e-9)/8,0,1)
    c+=st*sky*.95*(1+mw*1.8); c+=mw*np.array([.115,.105,.165])*.95; return save('peaks',c,1.12)
def fest():
    a=norm(strip('satara_night',.03),40,.20); l=lum(a); e=elev(); a[...,1]*=.78; a[...,2]*=.95
    c=tint(np.minimum(a,3),(.016,.008,.030),(1.0,.60,.26),.55,1.85,1.35); sky=np.clip((e-9)/14,0,1); c=c*(1-sky*.55)+np.array([.035,.020,.075])*sky*.9+stars(900)*sky*.5
    return save('festival',c,.95)
if __name__=='__main__':
    fs=[pine,snow,stone,dunes,coast,cave,autumn,rain,peaks,fest]
    want=sys.argv[1:]; ims=[]
    for f in fs:
        if want and f.__name__ not in want: continue
        im=f(); ims.append(cv2.resize(im,(1536,307),interpolation=cv2.INTER_AREA))
    cv2.imwrite('graded.jpg',np.concatenate(ims)[...,::-1],[1,84])
