"""The surface of the snow on the home page, as a tile that repeats without a seam.
Thousands of small clumps of flakes settle on each other the way they fall, the sun comes low from the upper left, and the
light goes a little way into the snow. Two grey pictures side by side in one file: on the left light and shade (mid grey is
the snow as it is), on the right how thin it is in the hollows between the clumps. snow.tsx turns them into two patterns.
Writes public/winter/snow.webp, 256 css px a tile, 2 px drawn per css px.   python texture.py"""
import os, numpy as np, cv2
from PIL import Image
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','..','public','winter','snow.webp'); os.makedirs(os.path.dirname(OUT),exist_ok=True)
T,S,K=256,4,2 # tile, css px; samples per css px while working; pixels per css px in the file
n=T*S; rng=np.random.default_rng(21)
wrap=lambda a,k:cv2.copyMakeBorder(a,k,k,k,k,cv2.BORDER_WRAP)
def blur(a,s): # in css px, over the seam
    k=int(s*S*4)+2; return cv2.GaussianBlur(wrap(a.astype(np.float32),k),(0,0),s*S)[k:-k,k:-k]
def cloud(c,sd): # smooth noise, c css px to a cell, repeating
    m=max(2,round(T/c)); g=np.random.default_rng(sd).random((m,m)).astype(np.float32); g=np.tile(g,(3,3)); return cv2.resize(g,(3*n,3*n),interpolation=cv2.INTER_CUBIC)[n:2*n,n:2*n]-.5
# ---- the clumps settle: bigger ones first, then smaller and smaller, each resting on what is there ----
h=1.5*cloud(42,1)+.9*cloud(17,2); h=(h-h.min()).astype(np.float32)
for r0,r1,count,rise in ((3.2,5.6,520,.55),(1.9,3.4,2600,.62),(1.0,2.0,9500,.75),(.5,1.05,26000,.9)):
    for _ in range(count):
        r=rng.uniform(r0,r1); e=rng.uniform(.72,1); a=rng.uniform(0,np.pi); cx,cy=rng.uniform(0,n,2); R=int(r*S)+2
        ix=(np.arange(int(cx)-R,int(cx)+R+1)); iy=(np.arange(int(cy)-R,int(cy)+R+1)); X,Y=np.meshgrid(ix-cx,iy-cy); u=(X*np.cos(a)+Y*np.sin(a))/(r*S); v=(-X*np.sin(a)+Y*np.cos(a))/(r*S*e)
        d=1-u*u-v*v; k=np.ix_(iy%n,ix%n); p=h[k]; rest=p[R,R]*.55+p.mean()*.45
        h[k]=np.where(d>0,np.maximum(p,rest-.30*r+rise*r*np.sqrt(np.maximum(d,0))),p)
h=blur(h,.16)
# ---- light: low sun from the upper left, sky from everywhere, and what goes into the snow comes out softened ----
q=wrap(h,2); gx=(q[2:-2,3:-1]-q[2:-2,1:-3])*S/2; gy=(q[3:-1,2:-2]-q[1:-3,2:-2])*S/2; gx,gy=gx*.62,gy*.62; inv=1/np.sqrt(gx*gx+gy*gy+1)
L=np.array((-.52,-.62,.59)); sun=np.clip((-gx*L[0]-gy*L[1]+L[2])*inv,0,None)
sh=np.zeros_like(h); 
for t in (1.0,2.0,3.2,4.8,6.6): # a clump shades what lies behind it
    M=np.roll(h,(int(t*.77*S),int(t*.64*S)),(0,1)); sh=np.maximum(sh,np.clip((M-h-t*.72)/.9,0,1))
sun*=1-.72*blur(sh,.35)
sky=np.clip(.5+(h-blur(h,1.7))*.55,0,1.15)*.55+np.clip(.5+(h-blur(h,5))*.22,0,1.1)*.45
lit=.58*(.55*sun+.45*blur(sun,.9))+.42*sky; lit=lit/blur(lit,20); lit=(lit-lit.mean())/lit.std()
glint=np.zeros((n,n),np.float32); m=1500; glint[rng.integers(0,n,m),rng.integers(0,n,m)]=rng.uniform(.4,1,m); glint=blur(glint,.17); glint/=glint.max() # facets that catch the sun
down=lambda a:cv2.resize(a.astype(np.float32),(T*K,T*K),interpolation=cv2.INTER_AREA)
lit,glint=down(lit),down(glint)
soft=lambda a,s_:cv2.GaussianBlur(cv2.copyMakeBorder(a,24,24,24,24,cv2.BORDER_WRAP),(0,0),s_*K)[24:-24,24:-24]
l=.70*soft(lit,.75)*1.75+.30*soft(lit,.22)                          # fresh snow is soft: the clumps show as swellings, not as cracks
l=np.where(l>0,l*.135,np.tanh(l*.75)*.105); g=rng.normal(0,1,l.shape).astype(np.float32); g=soft(g,.30); l+=g/g.std()*.022 # and a fine powder over it
light=np.clip(.5+l+glint*.42,0,1)                             # .5 is the snow as it is, above it light, below it shade
thin=down((h-blur(h,9))); thin=np.clip(.42-thin*.30,0,1); thin=thin*thin*(3-2*thin) # 1 in the deepest hollows
out=np.concatenate([light,thin],1); Image.fromarray((out*255+.5).astype(np.uint8),'L').convert('RGB').save(OUT,'WEBP',quality=int(os.environ.get('Q',62)),method=6); print(out.shape[1::-1],os.path.getsize(OUT)//1024,'KB')
