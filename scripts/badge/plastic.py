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
gy,gx=np.gradient(cv2.GaussianBlur(z.astype(np.float32),(0,0),.8),1/S)
inv=1/np.sqrt(gx*gx+gy*gy+1); nx,ny,nz=-gx*inv,-gy*inv,inv
# ---- the studio it reflects: a white room, so nothing greys the card. Only the steep sides, that is the rolled edge
# and the weld, see its darker corner lower right: that draws the plastic as thin lines, the way glass is shown on white ----
def room(rx,ry,rz):
    up=-ry; e=1.0+.04*up
    e=e+1.2*smooth(.50,.72,up)*(1-smooth(.92,1.0,up))           # long light overhead
    e=e+.9*smooth(.55,.78,-rx)*(1-smooth(.93,1.0,-rx))           # strip on the left
    e=e-.42*smooth(.60,.95,rx)-.34*smooth(.60,.95,ry)            # the darker corner
    return np.clip(e,.10,None)
rx,ry,rz=2*nz*nx,2*nz*ny,2*nz*nz-1
F=.043+.957*(1-np.clip(nz,0,1))**5
inside=smooth(1.2,-1.2,card) # over the card
F4=1-(1-F)**(4-3*inside) # two sheets where it is empty; over the card barely a breath, so black stays black and the orange orange
E=room(rx,ry,rz)
C=np.stack([E*F4*c for c in (.99,.997,1.0)],-1); A=F4.copy()
def over(col,al): # lay a tint on top
    global C,A
    C=C*(1-al[...,None])+np.array(col,np.float32)*al[...,None]; A=A*(1-al)+al
low=smooth(-.5,.9,(x-W/2)/W+(y-TOP-190)/390) # 0 at the upper left, where the light is, 1 at the lower right
over((.80,.90,.97),(1-inside)*(.075+.05*low))                                  # clear vinyl has a breath of blue in it, and only where nothing white lies behind it
edge=np.exp(-(q/1.05)**2)*(.30+.14*low); over((.40,.53,.68),edge)              # light is lost in the thickness of the edge
over((1,1,1),np.exp(-((q-2.6)/.75)**2)*.75*(1-.45*low))                        # and gathers just inside it
over((.55,.69,.83),weld*(.10+.08*hatch))
C*=solid[...,None]; A*=solid
np.savez(WORK+'plastic.npz',C=C.astype(np.float16),A=A.astype(np.float16),n=np.stack([nx,ny,nz],-1).astype(np.float16),solid=solid.astype(np.float16))
if __name__=='__main__':
    bg=np.ones((H*S,W*S,3),np.float32); paper=np.clip(-card*S+.5,0,1)[...,None]
    im=bg*(1-paper)+np.array((.995,.996,.998),np.float32)*paper
    t=np.zeros((H*S,W*S,3),np.uint8); cv2.putText(t,'Salome',(int(34*S),int(172*S)),cv2.FONT_HERSHEY_DUPLEX,1.35*S/1.35,(255,255,255),int(3*S),cv2.LINE_AA); m=t[...,:1]/255.; im=im*(1-m)+.08*m
    out=C+im*(1-A[...,None]); cv2.imwrite(WORK+'plastic.png',cv2.resize((np.clip(out,0,1)[...,::-1]*255).astype(np.uint8),None,fx=.75,fy=.75,interpolation=cv2.INTER_AREA))
