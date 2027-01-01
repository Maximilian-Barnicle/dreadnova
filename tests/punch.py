"""How far loud and soft lie apart in every piece of music, measured in the files that the game sends.
usage: python3 -I tests/punch.py   (needs ffmpeg and numpy, no server)
Loudness of three seconds each; soft = the softest tenth, loud = the loudest twentieth."""
import json,base64,subprocess,os,sys
import numpy as np
A=os.path.dirname(os.path.abspath(__file__))+'/../assets/sound'; R=32000; bad=0
NEED={'lakes':12,'night':12,'peaks':15,'coast':14,'deep':12,'danger':18,'colossus a':10,'colossus b':8,'colossus c':8,'undertow a':7.5,'undertow b':10,'undertow c':7}
def dec(t): return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i','-','-f','f32le','-ar',str(R),'-ac','2','-'],input=base64.b64decode(t),capture_output=True,check=True).stdout,np.float32).reshape(-1,2)
def piece(f):
    J=json.load(open(f))
    if isinstance(J['d'] if 'd' in J else 0,str): return dec(J['d'])[:int(J['l']*R)]
    y=None
    for h in J.values():
        S,o,N=h['slice']*R,int(h['over']*R),int(h['l']*R); z=np.zeros((N+40*R,2))
        for i,d in enumerate(h['d']): x=dec(d)[o:o+S]; z[i*S:i*S+len(x)]=x
        y=z if y is None else y+z
    return y[:N]
for name,need in NEED.items():
    w=name.split(); y=piece(f'{A}/{w[0]}/{w[1]}.json' if len(w)>1 else f'{A}/islands/{name}.json'); f=np.fft.rfftfreq(R//4,1/R); n=R//4
    p=np.array([(np.abs(np.fft.rfft(y[i:i+n],axis=0))**2)[f>90].sum()/n**2 for i in range(0,len(y)-n,n)]); q=10*np.log10(np.convolve(p,np.ones(12)/12,'valid')+1e-12); q=q[q>q.max()-45]; a,b=np.percentile(q,[10,95]); ok=b-a>=need; bad+=not ok
    print(f'{"ok  " if ok else "BAD "} {name:11s} soft {a:6.1f} dB  loud {b:6.1f} dB  apart {b-a:5.1f} dB (at least {need})  highest peak {np.abs(y).max():.2f}')
sys.exit(bad>0)
