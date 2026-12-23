"""Run via Blender MCP in a dedicated background process. Input is a pair of local GLB and cue files."""
import bpy, math, json, bmesh, re
from mathutils import Vector, Quaternion, Matrix
from pathlib import Path
C,D=bpy.context,bpy.data
base=Path(base)
stem=globals().get('stem','MagicStudio')
payload=json.loads((base/(stem+'.cues.json')).read_text())
scene=D.scenes.new('Magic Studio | Casting')
C.window.scene=scene
scene.render.fps=30
scene.render.fps_base=1
old=set(D.actions)
bpy.ops.import_scene.gltf(filepath=str(base/(stem+'.glb')),bone_heuristic='TEMPERANCE',import_pack_images=True)
rig=next(o for o in scene.objects if o.type=='ARMATURE')
actor=next(o for o in scene.objects if o.type=='MESH')
actor.name='Ch36 | Mage'
rig.name='Magic | Ch36'
rig.show_in_front=False
rig.data.display_type='STICK'
actions={}
for act in set(D.actions)-old:
    key=re.sub(r'\.\d{3}$','',act.name)
    act.name=key.replace('Magic_','Spell_')
    act.use_fake_user=True
    act.use_frame_range=True
    act.frame_start=0;act.frame_end=round(act.curve_frame_range[1])
    act.use_cyclic='Death' not in key and 'RootMotion' not in key
    actions[key]=act
assert len(actions)==24
rig.animation_data_clear()
track=rig.animation_data_create().nla_tracks.new()
track.name='Casting | 30 fps'
casting=track
def coll(name):
    co=D.collections.new(name)
    scene.collection.children.link(co)
    return co
stage=coll('STUDIO | Lighting and floor')
fx=coll('VFX | Spells')
props=coll('PROPS | Grimoire')
def obj(name,data,col):
    ob=D.objects.new(name,data)
    col.objects.link(ob)
    return ob
def mesh(name,verts,faces):
    m=D.meshes.new(name)
    m.from_pydata(verts,[],faces)
    m.update()
    return m
def color(hexcode):
    return tuple((int(hexcode[k:k+2],16)/255)**2.2 for k in (1,3,5))
def material(name,col,strength=0,metal=0):
    m=D.materials.new(name)
    m.use_nodes=True;m.diffuse_color=(*color(col),1)
    bs=m.node_tree.nodes.get('Principled BSDF')
    bs.inputs['Base Color'].default_value=m.diffuse_color
    bs.inputs['Roughness'].default_value=.38
    bs.inputs['Metallic'].default_value=metal
    if strength:
        bs.inputs['Emission Color'].default_value=m.diffuse_color
        bs.inputs['Emission Strength'].default_value=strength
    return m
def ring(name,radius,tube,seg=96,arc=math.tau):
    count=seg if arc==math.tau else seg+1
    vs=[];fs=[]
    for i in range(count):
        a=arc*i/seg
        for j in range(6):
            b=math.tau*j/6
            r=radius+tube*math.cos(b)
            vs.append((r*math.cos(a),r*math.sin(a),tube*math.sin(b)))
            if i<seg:
                p=i*6;q=((i+1)%count)*6;k=(j+1)%6
                fs.append((p+j,q+j,q+k,p+k))
    return mesh(name,vs,fs)
# Geometry in Three.js local axes. Convert each object from Y-up exactly once.
orient=Quaternion((1,0,0),math.pi*.5)
def point(p):return orient@Vector(p)
def quat(q):return orient@Quaternion((q[3],*q[:3]))
def key(ob,frame,pos,q,scale):
    ob.location=point(pos)
    ob.rotation_mode='QUATERNION'
    rot=quat(q)
    if rot.dot(ob.rotation_quaternion)<0:rot.negate()
    ob.rotation_quaternion=rot;ob.scale=scale
    for channel in ('location','scale','rotation_quaternion'):ob.keyframe_insert(data_path=channel,frame=frame)
def hide(ob,f):
    ob.scale=(0,)*3
    ob.keyframe_insert(data_path='scale',frame=f)
geo={'ring':ring('Sigil',1,.011),'arc':ring('Orbit',1,.028,48,math.tau*.72),'triangle':ring('Trine',1,.021,3)}
geo['diamond']=mesh('Shard',[(1,0,0),(0,0,1),(-1,0,0),(0,0,-1),(0,1,0),(0,-1,0)],[(i,(i+1)%4,4) for i in range(4)]+[((i+1)%4,i,5) for i in range(4)])
bm=bmesh.new();bmesh.ops.create_icosphere(bm,subdivisions=2,radius=1)
geo['core']=D.meshes.new('Plasma');bm.to_mesh(geo['core']);bm.free()
book=obj('Tome | Pivot',None,props)
book.empty_display_size=.035
bookM={}
for part in payload['book']:
    v=part['verts'];ids=part['idx'] or list(range(len(v)//3))
    me=mesh('Tome',[v[i:i+3] for i in range(0,len(v),3)],[ids[i:i+3] for i in range(0,len(ids),3)])
    if part['color'] not in bookM:bookM[part['color']]=material('Tome '+part['color'],part['color'],3 if part['lit'] else 0)
    me.materials.append(bookM[part['color']])
    obj('Tome',me,props).parent=book
hide(book,0)
start=1
endprev=0
for clip in payload['clips']:
    name=clip['name']
    act=actions[name]
    seq=clip['frames'];n=len(seq)-1
    track=casting
    if 'TomeCast' in name:
        track.strips[-1].extrapolation='HOLD_FORWARD'
        track=rig.animation_data.nla_tracks.new(prev=track)
        track.name='Tome | Transition'
    strip=track.strips.new(name,start,act)
    strip.extrapolation='NOTHING'
    strip.blend_type='REPLACE'
    if 'TomeCast' in name:
        strip.blend_in=6;strip.blend_out=6
    scene.timeline_markers.new(name.split('_')[2],frame=start)
    scene.timeline_markers.new('Release '+name[6:8],frame=start+clip['release'])
    events={};mats={}
    for i,fr in enumerate(seq):
        if fr['grip']:
            g=fr['grip']
            if i==0:hide(book,start-1)
            key(book,start+i,g['p'],g['q'],[min(1,i/6,(n-i)/6)]*3)
        for part in fr['parts']:
            shape=part['shape']
            if shape=='glow':continue
            events.setdefault(part['id'],[]).append((i+start,part))
    for label,samples in events.items():
        first=samples[0][1]
        shape=first['shape']
        tint=first['color']
        if shape=='light':
            data=D.lights.new(label,'POINT');data.color=color(tint)
            data.shadow_soft_size=.19
        else:
            data=geo[shape]
            if len(data.materials)==0:data.materials.append(None)
            if tint not in mats:mats[tint]=material(name+' '+tint,tint,2.25)
        o=obj(name[6:8]+' | '+label,data,fx)
        o.visible_shadow=False
        if shape!='light':
            o.material_slots[0].link='OBJECT';o.material_slots[0].material=mats[tint]
            hide(o,samples[0][0]-1)
        else:
            data.energy=0;data.keyframe_insert('energy',frame=samples[0][0]-1)
        for f,part in samples:
            if shape=='light':
                o.location=point(part['p']);o.keyframe_insert('location',frame=f)
                data.energy=part['alpha']*10;data.keyframe_insert('energy',frame=f)
            else:
                fade=min(1,part['alpha']*2, (f-samples[0][0]+1)/3,(samples[-1][0]-f+1)/3)
                key(o,f,part['p'],part['q'],[a*fade for a in part['s']])
        if shape=='light':
            data.energy=0;data.keyframe_insert('energy',frame=samples[-1][0]+1)
        else:hide(o,samples[-1][0]+1)
    start+=n
# The final ward returns to the base track after the grimoire transition.
assert start==297
scene.frame_start=1;scene.frame_end=start-1
camera=obj('Portrait | 3Q',D.cameras.new('Portrait'),stage)
camera.location=(-3.27,-3.55,2.04)
camera.rotation_euler=(Vector((0,-.29,.96))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=4.08
scene.camera=camera
def area(name,loc,watts,size,tint):
    l=obj(name,D.lights.new(name,'AREA'),stage);l.location=loc
    l.rotation_euler=(Vector((0,0,1))-l.location).to_track_quat('-Z','Y').to_euler()
    l.data.energy=watts;l.data.shape='DISK';l.data.size=size;l.data.color=color(tint)
area('Softbox',(-2.8,-3.7,4.2),285,3,'#ffecdb')
area('Edge',(2.5,2.4,3.8),248,2.6,'#7bdcff')
area('Fill',(-2.2,1.7,1.9),135,2.1,'#968fff')
scene.world=D.worlds.new('Midnight')
scene.world.color=(.013,.018,.042)
floor=mesh('Floor',[(-60,-60,0),(60,-60,0),(60,60,0),(-60,60,0)],[(0,1,2,3)])
floor.materials.append(material('Indigo slate','#202439',0,.15))
obj('Floor',floor,stage)
line=material('Inlay','#386088',.38)
for rad in (.89,.914,1.38,1.95,2.95):
    g=ring('Inlay',rad,.0025)
    g.materials.append(line)
    obj('Inlay',g,stage).location.z=.001
scene.render.engine='CYCLES'
scene.cycles.samples=6;scene.cycles.max_bounces=3;scene.cycles.use_denoising=True
scene.render.resolution_percentage=100
scene.render.resolution_x=960;scene.render.resolution_y=540
scene.render.image_settings.file_format='PNG';scene.render.image_settings.color_mode='RGB'
scene.render.filepath='//Frames/'
scene.view_settings.look='AgX - Medium High Contrast'
tree=D.node_groups.new('Arcane Bloom','CompositorNodeTree')
scene.compositing_node_group=tree
tree.interface.new_socket(name='Image',in_out='OUTPUT',socket_type='NodeSocketColor')
rl=tree.nodes.new('CompositorNodeRLayers')
rl.scene=scene
glow=tree.nodes.new('CompositorNodeGlare')
glow.inputs['Type'].default_value='Fog Glow'
for n,v in [('Threshold',1.25),('Size',.42),('Strength',1.1)]:
    if glow.inputs.get(n):glow.inputs[n].default_value=v
out=tree.nodes.new('NodeGroupOutput')
rl.location=(-380,0);out.location=(300,0)
tree.links.new(rl.outputs['Image'],glow.inputs['Image'])
tree.links.new(glow.outputs[0],out.inputs[0])
for ob in scene.objects:ob.select_set(False)
C.view_layer.objects.active=rig;rig.select_set(True)
scene.frame_set(249)
print('NLA',[(s.name,s.frame_start,s.frame_end,s.scale) for s in track.strips])
print('Take',scene.name,scene.frame_end,len(fx.objects))
bpy.data.libraries.write(str(base/(stem+'.stage.blend')),{scene,*actions.values()},fake_user=True,compress=True)
