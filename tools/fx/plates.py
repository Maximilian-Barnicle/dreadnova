"""Armour plating that repeats without seams: cut plates, rivets, hatches, worn paint, scratches, rust that runs down.
usage: plates.py <tex dir> [size]   -> boss_d.webp (bare metal, shade, rust) and boss_n.webp (slope x, slope y, plate number)"""
import sys,numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter as G, distance_transform_edt as EDT
out=sys.argv[1]; N=int(sys.argv[2]) if len(sys.argv)>2 else 1024; r=np.random.default_rng(5); Y,X=np.mgrid[0:N,0:N]
def noise(f,o=5,g=.55):
    a=np.zeros((N,N)); k=np.fft.fftfreq(N)*N; K=np.hypot(*np.meshgrid(k,k)); 
    for i in range(o): F=np.fft.fft2(r.normal(size=(N,N)))*np.exp(-((K-f*2**i)/(f*2**i*.5))**2); w=np.real(np.fft.ifft2(F)); a+=w/w.std()*g**i
    return a/a.std()
R=[]
def cut(x0,y0,x1,y1,d):
    w,h=x1-x0,y1-y0
    if d>1 and (max(w,h)<N*.34 and r.random()<.5 or max(w,h)<N*.2 or d>6): R.append((x0,y0,x1,y1)); return
    f=r.choice([.33,.4,.5,.6,.66])
    if w>h*(1.0 if r.random()<.8 else .6): m=int(x0+w*f); cut(x0,y0,m,y1,d+1); cut(m,y0,x1,y1,d+1)
    else: m=int(y0+h*f); cut(x0,y0,x1,m,d+1); cut(x0,m,x1,y1,d+1)
cut(0,0,N,N,0); s=N/1024
H=np.zeros((N,N)); ident=np.zeros((N,N)); dist=np.full((N,N),0.); rust=np.zeros((N,N)); extra=np.zeros((N,N))
def dot(x,y,rad,h):
    x0,x1,y0,y1=int(x-rad-2),int(x+rad+3),int(y-rad-2),int(y+rad+3); yy,xx=np.mgrid[y0:y1,x0:x1]; d=np.hypot(xx-x,yy-y); v=np.clip((rad-d)/(rad*.55),0,1); v=v*v*(3-2*v); H[yy%N,xx%N]=np.maximum(H[yy%N,xx%N],0)+v*h; extra[yy%N,xx%N]=np.maximum(extra[yy%N,xx%N],np.clip(1.6-abs(d-rad)/2.2/s,0,1)*.6)
for i,(x0,y0,x1,y1) in enumerate(R):
    a=(X>=x0)&(X<x1)&(Y>=y0)&(Y<y1); d=np.minimum(np.minimum(X-x0,x1-1-X),np.minimum(Y-y0,y1-1-Y))[a]+.5; c=r.integers(6,18)*s                       # cut corners
    cx=np.minimum(X-x0,x1-1-X)[a]; cy=np.minimum(Y-y0,y1-1-Y)[a]; d=np.minimum(d,(cx+cy-c)*.707); dist[a]=np.maximum(d,0); ident[a]=r.random(); w,h=x1-x0,y1-y0
    e=np.clip((d-3.2*s)/(4.5*s),0,1); lvl=r.choice([0,0,3,6])*s; H[a]=e*e*(3-2*e)*(9*s+lvl)
    k=r.random()
    if min(w,h)>90*s:
        p=20*s; st=r.choice([34,46,58])*s; big=min(w,h)>150*s
        if k<.72:
            for x in np.arange(x0+p,x1-p+1,(w-2*p)/max(1,round((w-2*p)/st))): dot(x,y0+p,5.2*s,5*s); dot(x,y1-p,5.2*s,5*s)
            if big:
                for y in np.arange(y0+p,y1-p+1,(h-2*p)/max(1,round((h-2*p)/st)))[1:-1]: dot(x0+p,y,5.2*s,5*s); dot(x1-p,y,5.2*s,5*s)
        if big and k>.45:                                       # a hatch or cooling slots inside
            q=40*s; ix0,ix1,iy0,iy1=x0+q,x1-q,y0+q,y1-q; b=(X>ix0)&(X<ix1)&(Y>iy0)&(Y<iy1); D=np.minimum(np.minimum(X-ix0,ix1-X),np.minimum(Y-iy0,iy1-Y))[b]
            if k>.75: v=np.clip(1-abs(D-4*s)/(3.4*s),0,1); H[b]-=v*7*s; extra[b]=np.maximum(extra[b],v*.3)
            else:
                yy=(Y-iy0)[b]; n=max(3,int((iy1-iy0)/(17*s))); t=(yy/(iy1-iy0)*n)%1; v=np.clip((.30-abs(t-.5))/.10,0,1)*np.clip((D-6*s)/(5*s),0,1); H[b]-=v*12*s; extra[b]=np.maximum(extra[b],-v)
slots=extra<-.01; dark=np.where(slots,-extra,0); extra=np.maximum(extra,0)
n1,n2,n3=noise(3),noise(11),noise(40,3); edge=np.exp(-dist/(11*s))
bare=np.clip((edge*1.55+extra*.9+n2*.24+n1*.18+n3*.10-1.02)*3.2,0,1)
for _ in range(150):                                            # scratches
    x,y,a,l=r.uniform(0,N),r.uniform(0,N),r.normal(.5,.5)*r.choice([-1,1]),r.uniform(20,150)*s; t=np.arange(0,l,.5); xx=(x+np.cos(a)*t+3*s*np.sin(t/l*3+x)).astype(int)%N; yy=(y+np.sin(a)*t).astype(int)%N; k=r.uniform(.35,1); bare[yy,xx]=np.maximum(bare[yy,xx],k*np.minimum(1,np.minimum(t,l-t)/(l*.2))); H[yy,xx]-=.9*k*s
seed=np.clip(edge*.8+extra*1.1+n2*.18-.62,0,1); run=np.zeros((N,N)); acc=np.zeros(N); streak=np.clip(noise(26,2)+.4,0,2)          # rust runs down from seams and rivets
for y in range(2*N): acc=np.maximum(acc*(1-.010/s),seed[y%N]*streak[(y//int(24*s))*int(24*s)%N]); run[y%N]=acc
run=G(run,(2*s,.8*s),mode='wrap'); rust=np.clip(run*.9+np.clip(n1*.35+n2*.25-.42,0,1)*.7,0,1)
bare=G(bare,.55*s,mode='wrap'); H+=n2*.35*s+n1*1.1*s-bare*1.1*s; H=G(H,.7*s,mode='wrap'); gx=(np.roll(H,-1,1)-np.roll(H,1,1))/2; gy=(np.roll(H,-1,0)-np.roll(H,1,0))/2
ao=np.clip(1-(G(H,9*s,mode='wrap')-H)/(9*s)*.75,.12,1.0)*np.clip(dist/(4*s),.18,1)*(1-dark*.8); ao=np.clip(ao*(1-.10*np.clip(n1,0,2)),0,1)
q=lambda a:np.clip(a*255,0,255).astype('uint8')
Image.fromarray(np.dstack([q(bare),q(ao),q(rust)])).save(out+'/boss_d.webp',quality=84,method=6); Image.fromarray(np.dstack([q(.5-gx*.42),q(.5+gy*.42),q(ident)])).save(out+'/boss_n.webp',quality=86,method=6); print(len(R),'plates')
