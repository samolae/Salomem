"""Puts the holder and the metal together into one picture with a clear background, and writes everything the site needs."""
import os, tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..'); WORK=os.path.join(tempfile.gettempdir(),'samole-badge',''); os.makedirs(WORK,exist_ok=True)
import numpy as np, cv2, os
from PIL import Image
O=os.path.join(ROOT,'public/badge',''); os.makedirs(O,exist_ok=True)
S=4; UP=4; W,H=248,454 # the picture starts 4 px above the badge
z=np.load(WORK+'plastic.npz'); C=z['C'].astype(np.float32); A=z['A'].astype(np.float32); solid=z['solid'].astype(np.float32)
pad=lambda a:np.concatenate([np.zeros((UP*S,)+a.shape[1:],np.float32),a],0); C,A,solid=pad(C),pad(A),pad(solid)
def clip(n):
    e=cv2.imread(n,cv2.IMREAD_UNCHANGED).astype(np.float32)/65535; e[...,:3]=e[...,2::-1]*e[...,3:]; k=e.shape[1]//80
    e=cv2.resize(e,(80*S,110*S),interpolation=cv2.INTER_AREA) if k!=S else e
    o=np.zeros(((H+UP)*S,W*S,4),np.float32); o[0:110*S,84*S:164*S]=e; return o # its own window starts at x 84, y -4
allp,front=clip(WORK+'clip_all.png'),clip(WORK+'clip_front.png')
RGB=np.zeros_like(C); AL=np.zeros_like(A)
def over(c,a):
    global RGB,AL
    RGB=c+RGB*(1-a[...,None]); AL=a+AL*(1-a)
def shadow(a,dx,dy,blur,k,col=(.07,.075,.10)):
    M=np.float32([[1,0,dx*S],[0,1,dy*S]]); s=cv2.GaussianBlur(cv2.warpAffine(a,M,(a.shape[1],a.shape[0])),(0,0),blur*S)*k; return np.array(col,np.float32)*s[...,None],s
over(*shadow(allp[...,3],6,11,5,.13,(.16,.24,.40)))                     # the metal's shadow on the wall: blue, not grey, or white around it looks dirty
over(allp[...,:3],allp[...,3]); over(C,A)                               # the metal, and the holder in front of its back half
c,s=shadow(front[...,3],1.4,2.2,1.4,.24,(.14,.20,.32)); over(c*solid[...,None],s*solid) # where the front half touches the holder
over(front[...,:3],front[...,3])
def save(name,rgb,a,k,q):
    im=np.dstack([rgb,a]); im=cv2.resize(im,(int(im.shape[1]*k/S+.5),int(im.shape[0]*k/S+.5)),interpolation=cv2.INTER_AREA); al=np.clip(im[...,3:],1/255/4,1)
    u8=(np.clip(np.dstack([im[...,:3]/al,im[...,3]]),0,1)*255+.5).astype(np.uint8); Image.fromarray(u8,'RGBA').save(O+name,'WEBP',quality=q,alpha_quality=92,method=6,exact=False); print(name,u8.shape[1::-1],os.path.getsize(O+name)//1024,'KB'); return im
full=save('holder.webp',RGB,AL,3,86)
# paper: smooth white card, a tile. Only the finest tooth, one step of grey up and down: anything larger, or fibres, reads as dirt on white
rng=np.random.default_rng(11); n=384
def wn(s): r=rng.random((n,n)).astype(np.float32); r=np.tile(r,(3,3)); return cv2.GaussianBlur(r,(0,0),s)[n:2*n,n:2*n]
g=sum(k*(lambda a:(a-a.mean())/a.std())(wn(s)) for s,k in ((.8,.0021),(1.7,.0012)))
pp=np.clip(np.array((.9935,.9945,.9965),np.float32)+g[...,None],0,1); Image.fromarray((pp*255+rng.random((n,n,1))).astype(np.uint8)).save(O+'paper.webp','WEBP',quality=95,method=6); print('paper.webp',os.path.getsize(O+'paper.webp')//1024,'KB')
st=np.load(WORK+'strap.npy'); Image.fromarray((np.clip(st,0,1)*255+.5).astype(np.uint8),'RGBA').save(O+'strap.webp','WEBP',quality=88,method=6); print('strap.webp',st.shape[1::-1],os.path.getsize(O+'strap.webp')//1024,'KB')
v=full[...,:3]+(1-full[...,3:]); cv2.imwrite(WORK+'holder.png',(np.clip(v,0,1)[...,::-1]*255).astype(np.uint8))
