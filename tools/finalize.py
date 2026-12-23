import bpy,math,sys,re
from pathlib import Path
C=bpy.context; D=bpy.data
sc=C.scene
path=Path(D.filepath)
rig=next(o for o in sc.objects if o.type=='ARMATURE')
assert len(rig.pose.bones)==65
acts=[a for a in D.actions if a.name.startswith('Spell_')]
print('clips',len(acts),len(sc.objects),[t.name for t in rig.animation_data.nla_tracks])
assert len(acts)==24
assert len(sc.timeline_markers)==10
if '.stage.' in path.name:
    sc.name='Magic Studio | Casting'
    rig.name='Ch36 | Rig'
    for a in acts:
        a.use_fake_user=True
        a.name=re.sub(r'\.\d{3}$','',a.name).replace('Spell_', 'Magic_')
        a.slots[0].name_display=rig.name
    actor=next(o for o in sc.objects if o.type=='MESH' and o.find_armature()==rig)
    for ob in sc.objects:
        ob.select_set(False)
        if ob.type in ('LIGHT','CAMERA'):ob.hide_select=True
        if ob.type=='MESH' and ob!=actor: ob.hide_select=True
    C.view_layer.objects.active=rig
    for screen in D.screens:
        for a in screen.areas:
            if a.type!='VIEW_3D':continue
            sp=a.spaces.active
            sp.overlay.show_overlays=False
            sp.camera=sc.camera
            sp.region_3d.view_perspective='CAMERA'
            sp.region_3d.view_camera_zoom=16
            sp.region_3d.view_rotation=sc.camera.rotation_euler.to_quaternion()
            sp.region_3d.view_distance=3.0
            sp.region_3d.view_location=(0,0,.9)
            sp.shading.color_type='MATERIAL'
            sp.shading.light='STUDIO'
            sp.shading.background_type='VIEWPORT'
            sp.shading.background_color=(.012,.018,.036)
            sp.shading.show_object_outline=False
    txt=D.texts.new('Magic Studio | Quick start')
    txt.write("""MAGIC STUDIO    /    Ch36  •  30 FPS
Space plays five casts. F12 renders the current frame with the glow pass.
Bolt 1–37, Fireball 37–96, Nova 96–159, Tome 159–213, Solar Aegis 213–297.
Solar Aegis: open at 249, impact at 262, recoil at 264.
The loop excludes the repeated last frame. Markers show release cues.

Select Ch36 | Rig in the Outliner. In NLA, mute both tracks to audition any
of the 24 Magic_ actions in the Action Editor. Hide VFX and PROPS when
testing another action. They are timed to this five-spell presentation only.
The standalone GLB contains the skeleton, materials and movement without FX.
RootMotion variants store travel on Hips. Death is a one-shot.
""")
    sc.render.use_persistent_data=False
    sc.frame_set(249)
    assert not path.with_name(path.name.replace('.stage.','.')).exists()
    bpy.ops.wm.save_as_mainfile(filepath=str(path.with_name(path.name.replace('.stage.','.'))),compress=True)

