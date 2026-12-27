import numpy as np, cv2, time
from proj import *
W,H=288,768; t=time.time()
fr=[]
for f in range(118):
    o=project(frame(f),W,H,.2,.8,1.6,.30,.27,.085,.42); fr.append(o[...,:2])
fr=np.stack(fr); np.save('proj.npy',fr.astype(np.float16)); print('proj',time.time()-t,fr.shape,fr[...,0].max())
m=fr[...,0]; tot=m.mean((1,2)); wid=[(m[i].max(0)>.03).sum()/W for i in range(len(m))]; top=[1-np.argmax(m[i].max(1)>.03)/H for i in range(len(m))]
print('total',np.round(tot[::6]*100,2)); print('width',np.round(wid[::6],2)); print('top',np.round(top[::6],2))
s=np.stack([cv2.resize(a,(36,96),interpolation=cv2.INTER_AREA) for a in m]).reshape(len(m),-1)
best=[]
for a in range(0,40):
    for L in range(60,100):
        if a+L+8<112: best.append((np.linalg.norm(s[a:a+6]-s[a+L:a+L+6]),a,L))
best.sort(); print(best[:8])
