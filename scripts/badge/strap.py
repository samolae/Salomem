"""The woven strap as a tile that repeats along its length: 26 css px wide, 156 long, 6 px drawn per css px and kept at 3.
Polyester webbing: ribs across, warp threads along, a tight edge on both sides, and the address woven in, one thread lighter."""
import os, tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..'); WORK=os.path.join(tempfile.gettempdir(),'samole-badge',''); os.makedirs(WORK,exist_ok=True)
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont
W,L,S=26,156,6
rng=np.random.default_rng(5)
y,x=np.mgrid[0:L*S,0:W*S].astype(np.float32); x=(x+.5)/S; y=(y+.5)/S
pw,pl=2.0,1.5 # one warp thread, one rib, css px (both go into the tile a whole number of times)
c=np.floor(x/pw); r=np.floor(y/pl); fx=x/pw-c; fy=y/pl-r
over=((c+r)%2)==0 # which thread is on top here
bulge=lambda t:np.sqrt(np.clip(1-(2*t-1)**2,0,1))
h=np.where(over,bulge(fx)*(.55+.45*bulge(np.clip(fy*.5+.25,0,1)))*(.35+.65*bulge(fy)),(.35+.65*bulge(fx))*bulge(fy)*.86)
n=int(L/pl); m=int(W/pw)+1
thr=1+.10*(rng.random((n,m))-.5); h=h*thr[(r%n).astype(int),np.clip(c,0,m-1).astype(int)] # no two threads the same
fib=cv2.GaussianBlur(np.concatenate([rng.random((L*S,W*S))]*1).astype(np.float32),(0,0),.6,borderType=cv2.BORDER_WRAP if False else cv2.BORDER_REFLECT)-.5; h=h+fib*.35
edge=np.minimum(x,W-x); sel=np.clip((1.9-edge)/.5,0,1) # the edge: ribs only, pulled tight
h=h*(1-sel)+sel*(.45+.55*bulge((y/pl*1.0)%1))*np.clip(edge/.5,0,1)
gy,gx=np.gradient(cv2.copyMakeBorder(h.astype(np.float32),8,8,8,8,cv2.BORDER_WRAP),1/S); gx,gy=gx[8:-8,8:-8]*.55,gy[8:-8,8:-8]*.55
inv=1/np.sqrt(gx*gx+gy*gy+1); lit=np.clip((-gx*0+gy*.55+1.0)*inv/1.14,0,1.4)
across=(x-W/2)/(W/2); body=1.0-.34*across**2-.10*np.abs(across)**6
base=np.array((27,26,28),np.float32)/255; shine=np.clip(lit-.86,0,1)*1.25
col=base[None,None]*(.10+1.18*lit[...,None])*body[...,None]+shine[...,None]*.34*body[...,None]
# the address, along the strap
from fontTools.ttLib import TTFont
tt=TTFont(os.path.join(ROOT,'public/fonts/avenir-next-georgian-regular-v2.woff2')); tt.flavor=None; tt.save(WORK+'font.ttf')
f=ImageFont.truetype(WORK+'font.ttf',int(11.5*S)); t='samole.ge'
im=Image.new('L',(L*S,W*S),0); d=ImageDraw.Draw(im); b=d.textbbox((0,0),t,font=f); d.text(((L*S-(b[2]-b[0]))/2-b[0],(W*S-(b[3]-b[1]))/2-b[1]),t,fill=255,font=f)
mk=np.array(im,np.float32)/255; mk=cv2.rotate(mk,cv2.ROTATE_90_CLOCKWISE) # reads along the length
mk=cv2.GaussianBlur(mk,(0,0),1.0); thread=np.clip((mk-.28)/.44,0,1)*np.clip(.45+.75*h,0,1)
white=np.array((.90,.89,.87),np.float32)*(.50+.62*lit[...,None])*body[...,None]
col=col*(1-thread[...,None])+white*thread[...,None]
a=np.clip(edge*S-.2,0,1)
out=np.dstack([np.clip(col,0,1),a]).astype(np.float32); out[...,:3]*=out[...,3:]
out=cv2.resize(out,(W*3,L*3),interpolation=cv2.INTER_AREA); out=np.concatenate([out,out[:18]],0) # the first 6 css px again at the end, so no slice ever ends at the edge of the picture
al=np.clip(out[...,3:],1e-4,1)
np.save(WORK+'strap.npy',np.dstack([out[...,:3]/al,out[...,3:]]))
v=(out[...,:3]+(1-out[...,3:]))[...,::-1]; cv2.imwrite(WORK+'strap.png',cv2.resize((np.clip(np.rot90(v),0,1)*255).astype(np.uint8),None,fx=2.6,fy=2.6,interpolation=cv2.INTER_CUBIC))
