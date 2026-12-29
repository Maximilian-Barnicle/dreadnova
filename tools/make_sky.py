"""packs a Poly Haven sky (.hdr) into public/tex/sky.webp and sky.json: python3 tools/make_sky.py sky.hdr"""
import sys,json,numpy as np
from PIL import Image
f=open(sys.argv[1],'rb')
while f.readline().strip(): pass
h,w=[int(x) for x in f.readline().split()[1::2]]; d=f.read(); i=0; out=np.zeros((h//2+16,w,4),np.uint8)
for y in range(h//2+16):
    i+=4
    for c in range(4):
        x=0; r=out[y,:,c]
        while x<w:
            n=d[i]; i+=1
            if n>128: r[x:x+n-128]=d[i]; i+=1; x+=n-128
            else: r[x:x+n]=np.frombuffer(d,np.uint8,n,i); i+=n; x+=n
k=out[...,:3].astype(np.float32)*np.exp2(out[...,3:].astype(np.float32)-136); lum=k.mean(2); y,x=np.unravel_index(np.argmax(lum),lum.shape); M=4.0
Image.fromarray((np.clip(k/M,0,1)**(1/2.4)*255+.5).astype('uint8')).save('public/tex/sky.webp',quality=88,method=6); json.dump(dict(sunU=x/w,sunV=1-y/h,max=M,gamma=2.4,rows=h//2+16,h=h),open('public/tex/sky.json','w')); print(x/w,1-y/h)
