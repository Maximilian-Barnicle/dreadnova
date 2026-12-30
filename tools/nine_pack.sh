#!/bin/sh
# body and textures of Colossus Nine: sh tools/nine_pack.sh workdir   (after build_nine.py out.glb workdir 3072)
python3 - "$1" <<'P'
import numpy as np,sys
from PIL import Image
for k in 'dn':
    a=np.load(f'/tmp/nine_{k}.npy'); i=Image.fromarray(a); i.save(f'public/tex/nine_{k}.webp',quality=82 if k=='d' else 88,method=6); i.resize((1280,1280),Image.LANCZOS).save(f'public/tex/nine_{k}_s.webp',quality=82,method=6)
P
cp "$1/n.glb" assets/models/colossus.glb; ls -la public/tex/nine* assets/models/colossus.glb
