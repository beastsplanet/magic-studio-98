"""Reopen the deliverable in a disposable Blender process and check every Ch36 take."""
import bpy,numpy as np
from pathlib import Path
C=bpy.context; D=bpy.data; sc=C.scene
rig=next(o for o in sc.objects if o.type=='ARMATURE')
actor=next(o for o in sc.objects if o.type=='MESH' and o.find_armature()==rig)
assert len(rig.pose.bones)==65 and len(sc.timeline_markers)==10
assert all(i.packed_file for i in D.images if i.source=='FILE' and i.users)
actions=sorted((a for a in D.actions if a.name.startswith('Magic_')),key=lambda x:x.name)
assert len(actions)==24
assert sc.frame_end==296 and sc.timeline_markers['Release 09'].frame==249
assert len([a for a in actions if a.name.startswith('Magic_09_SolarAegis')])==2
assert len([a for a in actions if a.name.startswith('Magic_10_StylizedJump')])==2
def surface(f):
    sc.frame_set(f)
    ev=actor.evaluated_get(C.evaluated_depsgraph_get())
    co=np.empty(len(ev.data.vertices)*3,np.float32)
    ev.data.vertices.foreach_get('co',co)
    assert np.isfinite(co).all()
    z=co.reshape(-1,3)@np.array(ev.matrix_world[2][:3])+ev.matrix_world[2][3]
    return z.min()*1000
report=[]
series=[surface(f) for f in range(1,sc.frame_end+1)]
report.append('Presentation: %d frames, floor min %.3f mm'%(len(series),min(series)))
assert min(series)>-2
# Check the actual NLA result in Blender space, after import and re-open.
rim=D.objects['09 | Sol rim']
offset=np.array([0.,-.235,.086])
errors=[];feet=[];ward=[]
for f in range(85):
    sc.frame_set(213+f)
    def world(b):return np.array(rig.matrix_world @ rig.pose.bones[b].head)
    ward.append(np.array([world(b.name) for b in rig.pose.bones]))
    if 29<=f<=62:
        assert rim.scale.x>.02
        errors.append(np.linalg.norm(np.array(rim.matrix_world.translation)-world('LeftHand')-offset))
    if 38<=f<=62:
        feet.append([world(b)[:2] for b in ('LeftFoot','RightFoot')])
    if f==49:assert D.objects['09 | Sol impact'].scale.x>.02
    if f in (0,84):assert rim.scale.length<1e-6
drift=np.linalg.norm(np.array(feet)-feet[0],axis=2).max()
report.append('Solar Aegis | wrist offset error %.4f mm | max ankle drift f38-62 %.3f mm'%(1000*max(errors),1000*drift))
assert max(errors)<.0001 and drift<.003
rig.animation_data.use_nla=False
for a in actions:
    rig.animation_data.action=a
    assert rig.animation_data.action_slot
    end=int(a.frame_range[1])
    points=[];angles=[]
    for f in range(end+1):
        points.append(surface(f))
        if a.name=='Magic_09_SolarAegis':
            assert np.max(np.abs(ward[f]-[world(b.name) for b in rig.pose.bones]))<.0001,('NLA misalignment',f)
        angles.append([tuple(b.rotation_quaternion) for b in rig.pose.bones])
    qs=np.array(angles)
    norm=np.linalg.norm(qs,axis=2,keepdims=True)
    assert np.all(norm>.99)
    qs/=norm
    def angle(x,y):
        return np.rad2deg(2*np.arccos(np.clip(abs((x*y).sum(axis=-1)),0,1))).max()
    peak=angle(qs[:-1],qs[1:])
    seam=angle(qs[0],qs[-1])
    report.append('%s | %d frames | min %.3f mm | peak %.2f deg/frame | end delta %.3f deg'%(a.name,end+1,min(points),peak,seam))
    if 'Death' not in a.name:assert seam<.1,a.name
    assert min(points)>-2 and peak<60,a.name
print('\n'.join(report))
Path(D.filepath).with_suffix('.checks.txt').write_text('\n'.join(report))
