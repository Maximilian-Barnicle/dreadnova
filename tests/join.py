"""joins the pictures and the sound of a film: python3 -I tests/join.py picturedir sound.wav out.mp4 fps "7-11,19-25" """
import sys,os,subprocess,tempfile,wave
import numpy as np
d,snd,out,fps,cuts=sys.argv[1:6]; fps=int(fps); C=[tuple(map(float,c.split('-'))) for c in cuts.split(',')]; T=tempfile.mkdtemp(); k=0
f=wave.open(snd); x=np.frombuffer(f.readframes(f.getnframes()),np.int16).reshape(-1,2).astype(float); S=48000; y=[]
for a,b in C:
    for i in range(round(a*fps),round(b*fps)): os.symlink(os.path.abspath(f'{d}/{i:04d}.jpg'),f'{T}/{k:05d}.jpg'); k+=1
    n=round(b*fps)-round(a*fps); s=x[round(a*S):round(a*S)+n*S//fps].copy(); s=np.pad(s,((0,n*S//fps-len(s)),(0,0))); r=np.minimum(1,np.arange(len(s))/(.04*S)); s*=(r*r[::-1])[:,None]; y.append(s)
w=wave.open(T+'/a.wav','w'); w.setnchannels(2); w.setsampwidth(2); w.setframerate(S); w.writeframes(np.concatenate(y).astype(np.int16).tobytes()); w.close()
subprocess.run(['ffmpeg','-y','-loglevel','error','-framerate',str(fps),'-i',T+'/%05d.jpg','-i',T+'/a.wav','-c:v','libx264','-preset','slow','-crf','21','-pix_fmt','yuv420p','-c:a','aac','-b:a','224k','-shortest','-movflags','+faststart',out],check=True); print(out,k/fps,'s',os.path.getsize(out)>>20,'MB')
