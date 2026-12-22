"""The clear vinyl holder, seen straight on: its surface as a height field, lit by a small studio.
Everything is measured in css px of the badge (248 x 454: the clip on top, the holder from y = 66). Saves the overlay
(premultiplied float RGBA), the surface normals and the mask, for the final pictures and for the moving light."""
import os, tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..'); WORK=os.path.join(tempfile.gettempdir(),'samole-badge',''); os.makedirs(WORK,exist_ok=True)
import numpy as np, cv2
W,H,TOP=248,454,66
S=4 # samples per css px
rng=np.random.default_rng(7)
y,x=np.mgrid[0:H*S,0:W*S].astype(np.float32); x=(x+.5)/S; y=(y+.5)/S
def box(cx,cy,hw,hh,r): # signed distance to a rounded rectangle, < 0 inside
    qx=np.abs(x-cx)-(hw-r); qy=np.abs(y-cy)-(hh-r)
    return np.hypot(np.maximum(qx,0),np.maximum(qy,0))+np.minimum(np.maximum(qx,qy),0)-r
def smooth(a,b,v): t=np.clip((v-a)/(b-a),0,1); return t*t*(3-2*t)
def noise(sx,sy,seed): # smooth value noise with cells of sx by sy css px
    r=np.random.default_rng(seed); g=r.random((int(H/sy)+4,int(W/sx)+4)).astype(np.float32)
    M=np.float32([[S*sx,0,-S*sx],[0,S*sy,-S*sy]]); return cv2.warpAffine(g,M,(W*S,H*S),flags=cv2.INTER_CUBIC,borderMode=cv2.BORDER_REFLECT)-.5
bottom=TOP+W/.64
outer=box(W/2,(TOP+bottom)/2,W/2-.4,(bottom-TOP)/2-.4,18)
slot=box(W/2,TOP+24.5,32,4.7,4.7)
h1=np.hypot(x-26,y-(TOP+25))-7.6; h2=np.hypot(x-(W-26),y-(TOP+25))-7.6
holes=np.minimum(np.minimum(slot,h1),h2)
D=np.maximum(outer,-holes); q=-D # q > 0 in the plastic: how deep in from the nearest edge
solid=np.clip(q*S+.5,0,1)
# ---- the surface, in css px of height ----
b=1.7; z=np.where(q<b,np.sqrt(np.clip(1-(1-np.clip(q,0,b)/b)**2,0,1)),1)*1.5 # rolled edge
hatch=np.sin((x+y)*2*np.pi/2.3)*np.sin((x-y)*2*np.pi/2.3)
oq=-outer
band=smooth(3.6,4.4,oq)*(1-smooth(7.2,8.0,oq)) # the weld round the holder
flap=TOP+54; lineb=smooth(flap-1.9,flap-1.2,y)*(1-smooth(flap+1.2,flap+1.9,y))*smooth(7.4,8.4,oq) # and the one that closes the pocket
weld=np.maximum(band,lineb)
z+=weld*(-.42+.16*hatch)
pocket=np.minimum(oq-8,y-(flap+2)); z+=1.5*smooth(0,15,pocket) # the pocket stands up a little round the card
card=box(W/2,(TOP+60+bottom-12)/2,W/2-12,(bottom-12-TOP-60)/2,6); z+=.75*smooth(3.2,-1.6,card) # the card presses its shape through
z+=2.6*noise(95,70,3)+.75*noise(38,46,4)+.10*noise(9,14,5) # soft vinyl never lies flat
r=np.hypot((x-W/2)/1.25,(y-(TOP+24.5))); th=np.arctan2(y-(TOP+24.5),x-W/2) # it hangs from the slot: faint folds run out from there
z+=.09*(np.sin(th*7+1.3)+.6*np.sin(th*12.3+.4))*np.exp(-((r-24)/22)**2)*smooth(2,9,holes)*smooth(1.5,6,oq)
scr=np.zeros((H*S,W*S),np.float32) # hairline scratches from being worn
for _ in range(70):
    a=rng.normal(.9,.5); L=rng.uniform(8,46); cx,cy=rng.uniform(8,W-8),rng.uniform(TOP+8,bottom-8); bend=rng.normal(0,3)
    t=np.linspace(-.5,.5,14); p=np.stack([cx+np.cos(a)*L*t-np.sin(a)*bend*(t*t*4-1),cy+np.sin(a)*L*t+np.cos(a)*bend*(t*t*4-1)],1)*S
    cv2.polylines(scr,[np.int32(p*16)],False,float(rng.uniform(.25,1)),1,cv2.LINE_AA,4)
scr=cv2.GaussianBlur(scr,(0,0),.7); z+=.05*scr
gy,gx=np.gradient(cv2.GaussianBlur(z.astype(np.float32),(0,0),.8),1/S)
inv=1/np.sqrt(gx*gx+gy*gy+1); nx,ny,nz=-gx*inv,-gy*inv,inv
# ---- the studio it reflects: light from the upper left, a dim room, a dark corner lower right ----
def room(rx,ry,rz):
    up=-ry; e=.84+.20*up-.10*rx
    e=e+1.9*smooth(.50,.72,up)*(1-smooth(.92,1.0,up))           # long light overhead
    e=e+1.5*smooth(.55,.78,-rx)*(1-smooth(.93,1.0,-rx))          # strip on the left
    e=e-.34*smooth(.35,.85,rx)-.26*smooth(.35,.85,ry)            # the dark side
    return np.clip(e,.04,None)
rx,ry,rz=2*nz*nx,2*nz*ny,2*nz*nz-1
F=.043+.957*(1-np.clip(nz,0,1))**5; F4=1-(1-F)**4
E=room(rx,ry,rz)
C=np.stack([E*F4*c for c in (.985,.995,1.0)],-1); A=F4.copy()
def over(col,al): # lay a tint on top
    global C,A
    C=C*(1-al[...,None])+np.array(col,np.float32)*al[...,None]; A=A*(1-al)+al
edge=np.exp(-(q/1.25)**2)*.40; over((.50,.53,.57),edge)                       # light is lost in the thickness of the edge
over((1,1,1),np.exp(-((q-2.7)/.75)**2)*.55*(1-.55*smooth(-.2,.9,(nx+ny)*0+((x-W/2)/W+(y-TOP-190)/390))) ) # and gathers just inside it
over((.62,.65,.69),weld*(.16+.12*hatch))
over((1,1,1),scr*.16)
C*=solid[...,None]; A*=solid
np.savez(WORK+'plastic.npz',C=C.astype(np.float16),A=A.astype(np.float16),n=np.stack([nx,ny,nz],-1).astype(np.float16),solid=solid.astype(np.float16),scr=scr.astype(np.float16))
if __name__=='__main__':
    bg=np.ones((H*S,W*S,3),np.float32); paper=np.clip(-card*S+.5,0,1)[...,None]
    im=bg*(1-paper)+np.array((.955,.95,.935),np.float32)*paper
    t=np.zeros((H*S,W*S,3),np.uint8); cv2.putText(t,'Salome',(int(34*S),int(172*S)),cv2.FONT_HERSHEY_DUPLEX,1.35*S/1.35,(255,255,255),int(3*S),cv2.LINE_AA); m=t[...,:1]/255.; im=im*(1-m)+.08*m
    out=C+im*(1-A[...,None]); cv2.imwrite(WORK+'plastic.png',cv2.resize((np.clip(out,0,1)[...,::-1]*255).astype(np.uint8),None,fx=.75,fy=.75,interpolation=cv2.INTER_AREA))
