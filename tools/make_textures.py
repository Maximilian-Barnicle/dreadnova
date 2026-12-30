"""Shrinks the CC0 source textures and packs the HDR sky for phones. usage: make_textures.py <mirror dir> <public dir> <blender out dir>"""
import sys,os,json
import numpy as np
from PIL import Image,ImageFilter
Z,P,B=sys.argv[1:4]; T=P+'/tex'; os.makedirs(T,exist_ok=True); GLB=P+'/../assets/models'; os.makedirs(GLB,exist_ok=True)
def tex(src,name,size,q=82,sat=None,gain=None):
    im=Image.open(src).convert('RGB').resize((size,size),Image.LANCZOS)
    if sat is not None or gain:
        a=np.asarray(im).astype(float); g=a.mean(2,keepdims=True); a=g+(a-g)*(1 if sat is None else sat)
        if gain: a=a*np.array(gain)
        im=Image.fromarray(np.clip(a,0,255).astype('uint8'))
    im.save(f'{T}/{name}.webp',quality=q,method=6)
A='ambientcg-materials-'; H='polyhaven-textures-'
tex(f'{Z}/{A}rock-3/Rock051/1K-JPG/Rock051_1K-JPG_Color.jpg','rock_c',1024,80,.62,(.97,1.0,1.06))
tex(f'{Z}/{A}rock-3/Rock051/1K-JPG/Rock051_1K-JPG_NormalGL.jpg','rock_n',1024,88)
tex(f'{Z}/{A}grass/Grass004/1K-JPG/Grass004_1K-JPG_Color.jpg','grass_c',512,80)
tex(f'{Z}/{A}grass/Grass004/1K-JPG/Grass004_1K-JPG_NormalGL.jpg','grass_n',512,86)
g=f'{Z}/{H}ground-and-terrain-2/ganges_river_pebbles/1k/ganges_river_pebbles'
tex(g+'_diff_1k.jpg','pebble_c',512,80); tex(g+'_nor_gl_1k.jpg','pebble_n',512,86)
w=f'{Z}/{H}wood/brown_planks_09/1k/brown_planks_09'
tex(w+'_diff_1k.jpg','wood_c',512,82); tex(w+'_nor_gl_1k.jpg','wood_n',512,86)
fir=Image.open(B+'/fir_branch.png'); a=np.asarray(fir).astype(float)
rgb=a[...,:3]; al=a[...,3:]; mean=(rgb*al).sum((0,1))/al.sum(); rgb=np.where(al>8,rgb,mean)   # bleed colour under the cut-out
Image.fromarray(np.concatenate([rgb,al],2).astype('uint8')).resize((512,1024)).save(f'{T}/fir.webp',quality=84)
# sky: RGBE -> 8 bit with a power curve, the sun itself is a separate light
def rgbe(p):
    f=open(p,'rb'); 
    while f.readline().strip(): pass
    h,w=[int(x) for x in f.readline().split()[1::2]]; d=np.frombuffer(f.read(),np.uint8); i=0; out=np.zeros((h,w,4),np.uint8)
    for y in range(h):
        i+=4
        for c in range(4):
            x=0
            while x<w:
                n=int(d[i]); i+=1
                if n>128: out[y,x:x+n-128,c]=d[i]; i+=1; x+=n-128
                else: out[y,x:x+n,c]=d[i:i+n]; i+=n; x+=n
    return out[...,:3].astype(np.float32)*np.exp2(out[...,3:].astype(np.float32)-136)
k=rgbe(f'{Z}/polyhaven-hdris-pure-skies/kloofendal_48d_partly_cloudy_puresky/kloofendal_48d_partly_cloudy_puresky_2k.hdr')
h,w,_=k.shape; lum=k.mean(2); y,x=np.unravel_index(np.argmax(np.asarray(Image.fromarray(lum).filter(ImageFilter.BoxBlur(3))) if False else lum),lum.shape)
print('sun uv',x/w,1-y/h,'max',lum.max(),'median',np.median(lum[:h//2]))
M=4.0; top=np.clip(k[:h//2+16]/M,0,1)**(1/2.4)
Image.fromarray((top*255+.5).astype('uint8')).save(f'{T}/sky.webp',quality=90,method=6)
json.dump(dict(sunU=x/w,sunV=1-y/h,max=M,gamma=2.4,rows=h//2+16,h=h),open(T+'/sky.json','w'))
for m in('pistol','boulder_01','coast_rocks_05','coastal_cliff_02'): open(f'{GLB}/{m}.glb','wb').write(open(f'{B}/{m}.glb','rb').read())
open(f'{GLB}/hero.glb','wb').write(open(B+'/../hero.glb','rb').read())
