"""Blender background only. Extract the ward from an exported Magic-Studio.blend."""
import bpy
from pathlib import Path
from mathutils import Vector

D=bpy.data
sc=bpy.context.scene
source=Path(D.filepath)
target=source.with_name('Solar-Aegis.blend')
assert bpy.app.background and source.name=='Magic-Studio.blend'
assert not target.exists(),target
rig=D.objects['Ch36 | Rig']
take='Magic_09_SolarAegis'
first=sc.timeline_markers['SolarAegis'].frame
assert first==213 and sc.frame_end==296
# Keep the action on the armature for direct editing, with local keys 0..84.
rig.animation_data_clear()
rig.animation_data_create().action=D.actions[take]
assert rig.animation_data.action_slot
for act in list(D.actions):
    if act.name.startswith('Magic_') and act.name!=take:
        D.actions.remove(act)
for o in list(D.collections['PROPS | Grimoire'].objects):
    D.objects.remove(o,do_unlink=True)
D.collections.remove(D.collections['PROPS | Grimoire'])
shifted=set()
for ob in list(D.collections['VFX | Spells'].objects):
    if not ob.name.startswith('09 | '):
        D.objects.remove(ob,do_unlink=True)
        continue
    for block in (ob,ob.data):
        ad=block.animation_data
        if not ad or not ad.action or ad.action in shifted:continue
        shifted.add(ad.action)
        for layer in ad.action.layers:
            for strip in layer.strips:
                for bag in strip.channelbags:
                    for curve in bag.fcurves:
                        for k in curve.keyframe_points:
                            k.co.x-=first
                            k.handle_left.x-=first
                            k.handle_right.x-=first
                        curve.update()
sc.name='09 | Solar Aegis'
sc.frame_start=0
sc.frame_end=83
sc.render.filepath='//Solar-Frames/solar_'
sc.render.resolution_x=1280
sc.render.resolution_y=720
sc.cycles.samples=16
sc.timeline_markers.clear()
for f,name in [(0,'Ready'),(17,'Gather'),(29,'Brace'),(36,'Cast'),(49,'Impact'),(51,'Recoil'),(56,'Repel'),(64,'Fold')]:
    sc.timeline_markers.new(name,frame=f)
txt=D.texts['Magic Studio | Quick start']
txt.clear()
txt.write("""SOLAR AEGIS   /   09   /   Ch36
Space plays the loop. F12 renders the current frame with glow.
0-83 at 30 fps. Key 84 repeats frame 0. Impact 49, recoil 51.
The active action is editable on Ch36 | Rig. Hide VFX | Spells to study body mechanics.
""")
D.orphans_purge(do_recursive=True)
sc.frame_set(36)
bpy.ops.wm.save_as_mainfile(filepath=str(target),compress=True)
bpy.ops.wm.open_mainfile(filepath=str(target),load_ui=False)
sc=bpy.context.scene
rig=D.objects['Ch36 | Rig']
assert rig.animation_data.action.name==take
assert [a.name for a in D.actions if a.name.startswith('Magic_')]==[take]
assert all(i.packed_file for i in D.images if i.source=='FILE' and i.users)
for f in range(85):
    sc.frame_set(f)
    rim=D.objects['09 | Sol rim']
    if 29<=f<=62:
        assert rim.scale.x>.02
        assert (rim.location-rig.matrix_world@rig.pose.bones['LeftHand'].head-Vector((0,-.235,.086))).length<.0001
    if f==49:assert D.objects['09 | Sol impact'].scale.x>.02
    if f in (0,84):assert rim.scale.length<1e-6
print('Solar Aegis solo OK',sc.frame_start,sc.frame_end,len(rig.pose.bones))
