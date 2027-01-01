"""How far every warning stands out from the boss music in its own band. The music steps back while a warning sounds (`aside` in src/audio.ts); that counts too. usage: python3 -I tests/loud.py  (needs `npx vite --port 5199`)
Writes the table to standard output. Both are rendered by the game's own sound engine."""
import json,subprocess,os,wave,sys,tempfile
import numpy as np
HERE=os.path.dirname(os.path.abspath(__file__)); T=tempfile.mkdtemp()
P={'x':0,'y':6,'z':-14}
import re; ROOM=float(re.search(r'ROOM = ([\d.]+)',open(HERE+'/../src/audio.ts').read())[1])
PARTS=sys.argv[1].split(',') if len(sys.argv)>1 else ['p0','p1','p2']
SETS={'colossus':[('charge',1),('beam',1),('bloom',1),('doom',1),('magnet',1),('nova',1),('salvo',1),('throw',1)],
 'undertow':[(k,1) for k in ('u_warn',)]}
SETS['undertow']=[(k,1) for k in('blade','dark','gold','mirror','rain','rise','skyfall','skyrise','song','wallrise')]
def render(log,sec,name):
    j=f'{T}/{name}.json'; w=f'{T}/{name}.wav'; json.dump(log,open(j,'w')); subprocess.run(['node',HERE+'/mix.mjs',j,str(sec),w],check=True,stdout=subprocess.DEVNULL,env={**os.environ,'BASE':'http://127.0.0.1:5199/'})
    f=wave.open(w); x=np.frombuffer(f.readframes(f.getnframes()),np.int16).reshape(-1,2).astype(float)/32768; return x
ED=[60*2**(i/1.0) for i in range(9)]
def bands(x,n=9600):
    o=[]
    for i in range(0,len(x)-n,n//2):
        s=(np.abs(np.fft.rfft(x[i:i+n]*np.hanning(n)[:,None],axis=0))**2).sum(1)/n**2*5.3; f=np.fft.rfftfreq(n,1/48000); o.append([s[(f>=a)&(f<b)].sum() for a,b in zip(ED,ED[1:])])
    return 10*np.log10(np.array(o)+1e-12)
for who,cues in SETS.items():
    # the music counts with the loudest 8 seconds of all three parts, for each band
    w=80; loud=[]
    for part in PARTS:
        m=10**(bands(render([[0,'music',[part,who],True,who=='colossus']],98,who+part)[48000*6:])/10); loud+=[m[i:i+w].mean(0) for i in range(0,len(m)-w,20)]
    mus=10*np.log10(np.max(loud,0))-ROOM; L=[]; t=1
    for id_,s in cues: L.append([t,'cue',[id_,s,P],True,who=='colossus']); t+=5
    x=render(L,t+1,who+'c'); print(f'\n{who}: warning | band | over the music | on a phone (over 480 Hz)'); t=1
    for id_,s in cues:
        b=bands(x[int(t*48000):int((t+4.6)*48000)]).max(0); t+=5; k=int(np.argmax(b[1:]-mus[1:]))+1; d=b[k]-mus[k]; print(f'{id_:12s} {ED[k]:5.0f}-{ED[k+1]:5.0f} Hz  {d:+5.1f} dB  {(b[3:]-mus[3:]).max():+5.1f} dB  {"ok" if d>=6 and (b[3:]-mus[3:]).max()>=6 else "TOO QUIET"}')
