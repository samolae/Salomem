"""The metal of the badge, modelled and rendered in Cycles: ferrule on the strap, fabric loop, D-ring, swivel and snap hook.
The hook hangs turned a little, its front half before the holder and its back half behind it, through the slot.
1 Blender unit = 10 css px; x and z are the picture, the viewer looks along +y. Two renders: everything, and only what is in front of the holder."""
import os, tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); ROOT=os.path.join(HERE,'..','..'); WORK=os.path.join(tempfile.gettempdir(),'samole-badge',''); os.makedirs(WORK,exist_ok=True)
import bpy, math, sys, numpy as np
from mathutils import Vector
OUT=WORK; SC=int(sys.argv[1]) if len(sys.argv)>1 else 4; SPP=int(sys.argv[2]) if len(sys.argv)>2 else 256
CX,CY,VW,VH=124,51,80,110 # the piece of the badge that is rendered, css px
X=lambda px:(px-CX)/10; Z=lambda py:-(py-CY)/10
bpy.ops.wm.read_factory_settings(use_empty=True); sc=bpy.context.scene
sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=SPP; sc.cycles.use_denoising=True; sc.cycles.max_bounces=8
sc.render.film_transparent=True; sc.render.resolution_x=VW*SC; sc.render.resolution_y=VH*SC; sc.render.threads_mode='FIXED'; sc.render.threads=2
sc.view_settings.view_transform='Standard'; sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='16'
cam=bpy.data.objects.new('c',bpy.data.cameras.new('c')); sc.collection.objects.link(cam); sc.camera=cam
cam.data.type='ORTHO'; cam.data.ortho_scale=VH/10; cam.location=(0,-30,0); cam.rotation_euler=(math.pi/2,0,0)
# ---- the studio: long light overhead, a strip on the left, a weak one on the right, dark in front and below ----
w,h=1024,512; v,u=np.mgrid[0:h,0:w].astype(np.float32); el=(v+.5)/h*180-90; az=(u+.5)/w*360-180 # az 0 looks along -y... turned below
s=lambda a,b,t:(lambda k:k*k*(3-2*k))(np.clip((t-a)/(b-a),0,1))
# az 0 is the viewer's side, +90 the left, -90 the right, 180 the wall the badge hangs against
E=.15+.62*s(-6,46,el)                                                          # light from above, fading down
E*=1-.62*np.exp(-((el+13)/11)**2)                                              # the dark line of the horizon that makes metal look like metal
E+=.20*(1-s(-56,-24,el))                                                       # the floor
E+=2.1*s(36,42,az)*(1-s(60,66,az))*s(-44,-34,el)*(1-s(48,60,el))               # a tall light at the left
E+=.75*s(-66,-62,az)*(1-s(-54,-50,az))*s(-36,-26,el)*(1-s(30,40,el))           # a thin one at the right
E*=1-.80*s(74,84,np.abs(az))*(1-s(104,126,np.abs(az)))                         # dark to both sides: it draws the outline
E+=.26*s(120,150,np.abs(az))                                                   # the white wall
im=bpy.data.images.new('env',w,h,float_buffer=True,alpha=False); px=np.ones((h,w,4),np.float32); px[...,0]=E*1.0; px[...,1]=E*1.0; px[...,2]=E*1.015; im.pixels.foreach_set(px.ravel()); im.update()
wd=bpy.data.worlds.new('w'); sc.world=wd; wd.use_nodes=True; nt=wd.node_tree; nt.nodes.clear()
tc=nt.nodes.new('ShaderNodeTexCoord'); mp=nt.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,math.radians(90)); et=nt.nodes.new('ShaderNodeTexEnvironment'); et.image=im; bgn=nt.nodes.new('ShaderNodeBackground'); on=nt.nodes.new('ShaderNodeOutputWorld')
nt.links.new(tc.outputs['Generated'],mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'],et.inputs['Vector']); nt.links.new(et.outputs['Color'],bgn.inputs['Color']); nt.links.new(bgn.outputs['Background'],on.inputs['Surface'])
def metal(name,rough,col=(.80,.79,.775),bump=.04):
    m=bpy.data.materials.new(name); m.use_nodes=True; n=m.node_tree; b=n.nodes['Principled BSDF']; b.inputs['Metallic'].default_value=1; b.inputs['Base Color'].default_value=(*col,1); b.inputs['Roughness'].default_value=rough
    t=n.nodes.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value=9; t.inputs['Detail'].default_value=8; k=n.nodes.new('ShaderNodeBump'); k.inputs['Strength'].default_value=bump; k.inputs['Distance'].default_value=.05
    n.links.new(t.outputs['Fac'],k.inputs['Height']); n.links.new(k.outputs['Normal'],b.inputs['Normal'])
    r=n.nodes.new('ShaderNodeMapRange'); r.inputs['To Min'].default_value=rough*.75; r.inputs['To Max'].default_value=rough*1.5; n.links.new(t.outputs['Fac'],r.inputs['Value']); n.links.new(r.outputs['Result'],b.inputs['Roughness']); return m
nickel=metal('nickel',.10,(.86,.85,.835),.03); plate=metal('plate',.21,(.80,.79,.775),.10)
def link(o,m): sc.collection.objects.link(o); o.data.materials.append(m); return o
def tube(pts,m,cyclic=False,res=10,name='t'): # pts: (px, py, front, radius) in css px
    c=bpy.data.curves.new(name,'CURVE'); c.dimensions='3D'; c.bevel_mode='ROUND'; c.bevel_depth=.1; c.bevel_resolution=res; c.use_fill_caps=True; c.resolution_u=24
    sp=c.splines.new('NURBS' if False else 'BEZIER'); sp.bezier_points.add(len(pts)-1); sp.use_cyclic_u=cyclic
    for q,(a,b,f,r) in zip(sp.bezier_points,pts): q.co=(X(a),-f/10,Z(b)); q.radius=r; q.handle_left_type=q.handle_right_type='AUTO'
    return link(bpy.data.objects.new(name,c),m)
def ball(px,py,f,rx,ry,rz,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=48,ring_count=24,location=(X(px),-f/10,Z(py))); o=bpy.context.object; o.scale=(rx/10,ry/10,rz/10); bpy.ops.object.shade_smooth(); o.data.materials.append(m); return o
def cyl(px,py0,py1,f,r,m,bev=.6):
    bpy.ops.mesh.primitive_cylinder_add(vertices=64,radius=r/10,depth=abs(py1-py0)/10,location=(X(px),-f/10,Z((py0+py1)/2))); o=bpy.context.object; o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=bev/10; b.segments=5; b.limit_method='ANGLE'; bpy.ops.object.shade_smooth(); return o
def rbox(px,py,f,hw,hh,hd,r,m):
    bpy.ops.mesh.primitive_cube_add(size=2,location=(X(px),-f/10,Z(py))); o=bpy.context.object; o.scale=(hw/10,hd/10,hh/10); bpy.ops.object.transform_apply(location=False,scale=True); o.data.materials.append(m)
    b=o.modifiers.new('b','BEVEL'); b.width=r/10; b.segments=6; b.limit_method='NONE'; bpy.ops.object.shade_smooth(); return o
# ---- ferrule: a plate folded over the two straps and pressed, two marks from the press ----
sec=[(0,-2.2),(.9,-2.9),(2.4,-3.35),(4.6,-3.5),(6.0,-3.15),(7.0,-2.55),(8.0,-2.55),(9.0,-3.15),(10.4,-3.5),(12.6,-3.35),(14.1,-2.9),(15,-2.2)] # across it, top to bottom: py, front (minus is toward us)
hw=15.6; rim=2.6; N=48; vs=[]; fs=[]
prof_x=[]
for i in range(N+1): # along it: flat in the middle, bent round to the back at the two ends
    t=i/N*2-1; u=abs(t); e=max(0,(u-.80)/.20); prof_x.append((math.copysign(min(u/.80,1)*(hw-rim)+rim*math.sin(e*math.pi/2),t),1-math.cos(e*math.pi/2)))
for (py,f) in sec:
    for (xx,back) in prof_x: vs.append((xx/10,(f*(1-back)+back*2.0)/10,Z(py-.2)))
for j in range(len(sec)-1):
    for i in range(N): a_=j*(N+1)+i; fs.append((a_,a_+1,a_+N+2,a_+N+1))
me=bpy.data.meshes.new('fer'); me.from_pydata(vs,[],fs); fer=link(bpy.data.objects.new('fer',me),plate)
for q in me.polygons: q.use_smooth=True
so=fer.modifiers.new('s','SOLIDIFY'); so.thickness=.085; so.offset=1; bv=fer.modifiers.new('b','BEVEL'); bv.width=.028; bv.segments=3; bv.limit_method='ANGLE'; bv.angle_limit=math.radians(50); su=fer.modifiers.new('u','SUBSURF'); su.levels=su.render_levels=2
# ---- the strap's loop round the ring: the same weave as the strap, a little sheen ----
fab=bpy.data.materials.new('fab'); fab.use_nodes=True; n=fab.node_tree; b=n.nodes['Principled BSDF']; b.inputs['Base Color'].default_value=(.012,.012,.013,1); b.inputs['Roughness'].default_value=.78; b.inputs['Sheen Weight'].default_value=.35; b.inputs['Sheen Roughness'].default_value=.4
g=n.nodes.new('ShaderNodeTexCoord'); wv=n.nodes.new('ShaderNodeTexWave'); wv.wave_type='BANDS'; wv.bands_direction='Z'; wv.inputs['Scale'].default_value=2.9; wv.inputs['Distortion'].default_value=.25
wx=n.nodes.new('ShaderNodeTexWave'); wx.wave_type='BANDS'; wx.bands_direction='X'; wx.inputs['Scale'].default_value=2.5; mu=n.nodes.new('ShaderNodeMath'); mu.operation='MULTIPLY'; bp=n.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value=.9; bp.inputs['Distance'].default_value=.05
n.links.new(g.outputs['Object'],wv.inputs['Vector']); n.links.new(g.outputs['Object'],wx.inputs['Vector']); n.links.new(wv.outputs['Fac'],mu.inputs[0]); n.links.new(wx.outputs['Fac'],mu.inputs[1]); n.links.new(mu.outputs[0],bp.inputs['Height']); n.links.new(bp.outputs['Normal'],b.inputs['Normal'])
prof=[(13,2.2),(17,2.6),(21,3.0),(24.5,3.3)]+[(27+3.4*math.sin(a)-.0,3.4*math.cos(a)) for a in np.linspace(.2,math.pi-.2,12)]+[(24.5,-3.3),(21,-2.8),(17,-2.0),(13,-1.4)]
vs=[];fs=[]; NX=14
for (py,f) in prof:
    pinch=1-.05*max(0,min(1,(py-13)/14))
    for i in range(NX+1): xx=(i/NX-.5)*2; vs.append((xx*1.26*pinch,-(f-.25*xx*xx)/10,Z(py)))
for j in range(len(prof)-1):
    for i in range(NX): a=j*(NX+1)+i; fs.append((a,a+1,a+NX+2,a+NX+1))
me=bpy.data.meshes.new('loop'); me.from_pydata(vs,[],fs); o=link(bpy.data.objects.new('loop',me),fab); so=o.modifiers.new('s','SOLIDIFY'); so.thickness=.10; so.offset=0; sb=o.modifiers.new('u','SUBSURF'); sb.levels=sb.render_levels=2
for q in me.polygons: q.use_smooth=True
# ---- D-ring, swivel, hook ----
tube([(110.5,27.2,0,1.75),(124,27.0,0,1.75),(137.5,27.2,0,1.75),(139.2,29.4,0,1.75),(135.5,34.2,0,1.8),(124,38.4,0,1.95),(112.5,34.2,0,1.8),(108.8,29.4,0,1.75)],nickel,True,name='dring')
tube([(124,34.6,-3.1,1.5),(124,38.3,-3.4,1.6),(124,41.6,0,1.9),(124,38.3,3.4,1.6),(124,34.6,3.1,1.5),(124,33.4,0,1.45)],nickel,True,name='eye')
cyl(124,40.6,47.2,0,2.3,nickel,.4); cyl(124,43.2,45.6,0,4.3,nickel,.9); cyl(124,46.6,51.2,0,3.7,nickel,1.1)
TH=math.radians(33); co,si=math.cos(TH),math.sin(TH)
P=lambda u,y,r,k=0:(124+u*co-k*si,y,u*si+k*co,r)
def oval(t): # t from the neck round the back and the bottom to the nose, an egg a little fuller below
    a=math.radians(90+t); u=-math.cos(a)*-1; v=math.sin(a); return (11.6*math.cos(a)*(1-.10*v),70.6-20.2*v)
pts=[]
for t in np.linspace(4,300,19): # degrees
    u,y=oval(t); r=3.25-(t/300)*.95; pts.append(P(u,y,r))
tube(pts,nickel,res=14,name='hook'); ball(*pts[-1][:3],2.3,2.3,2.3,nickel)
g=[oval(t) for t in (304,318,334,350)]
tube([P(g[0][0]-.1,g[0][1],1.65),P(g[1][0]-.6,g[1][1],1.75),P(g[2][0]-.9,g[2][1]+.3,1.8),P(g[3][0]-.6,g[3][1]+1.2,1.7)],plate,res=10,name='gate') # the spring gate
tube([P(g[1][0],g[1][1]-.6,1.45),P(g[1][0]+2.9,g[1][1]-1.4,1.4),P(g[1][0]+4.7,g[1][1]-3.4,1.3)],plate,res=8,name='thumb'); ball(*P(g[1][0]+5.0,g[1][1]-3.8,0)[:3],1.7,1.7,1.7,plate)
ball(*P(2.4,52.6,0)[:3],1.5,3.9,1.5,plate) # its rivet
def render(name): sc.render.filepath=OUT+name; bpy.ops.render.render(write_still=True)
render('clip_all.png')
hold=bpy.data.materials.new('hold'); hold.use_nodes=True; n=hold.node_tree; n.nodes.clear(); ho=n.nodes.new('ShaderNodeHoldout'); mo=n.nodes.new('ShaderNodeOutputMaterial'); n.links.new(ho.outputs[0],mo.inputs['Surface'])
for (x0,x1,y0,y1) in ((0,248,66,85.8),(0,94,85.8,95.2),(154,248,85.8,95.2),(0,248,95.2,140)):
    m=bpy.data.meshes.new('h'); m.from_pydata([(X(x0),0,Z(y0)),(X(x1),0,Z(y0)),(X(x1),0,Z(y1)),(X(x0),0,Z(y1))],[],[(0,1,2,3)]); link(bpy.data.objects.new('h',m),hold)
render('clip_front.png')
