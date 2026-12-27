import OpenEXR,numpy as np,cv2,sys
def load(p='bed.exr'):
    f=OpenEXR.File(p,separate_channels=True); d={}
    for q in f.parts:
        for k,v in q.channels.items(): d[k.replace('ViewLayer.','')]=np.asarray(v.pixels,np.float32)
    return d
if __name__=='__main__':
    d=load(); H=d['hgt.X']; C=d['Combined.R']; print('H',H.min(),H.max(),np.percentile(H,[5,50,95]),'C',np.percentile(C,[5,50,95,99]))
    n8=lambda a:(np.clip(a,0,1)*255).astype(np.uint8); g=lambda a:np.repeat(n8(a)[...,None],3,2)
    row1=np.concatenate([n8(np.stack([d['Normal.Z'],d['Normal.Y'],d['Normal.X']],-1)*.5+.5),g(H/.55)],1); row2=np.concatenate([g(np.sqrt(C/3)),g(d['Ambient Occlusion.R'])],1)
    cv2.imwrite('look.jpg',np.concatenate([row1,row2]),[1,85])
