"""Rebuild animated.glb and the editable animated.blend with Blender 5.3.

blender -b --python-exit-code 1 -P art/zelimkhan/animate.py -- art/zelimkhan
"""
import math
import sys
from math import cos, sin, tau
from pathlib import Path

import bmesh
import bpy
from mathutils import Matrix, Vector


FPS = 60
SPEED = 5.2
SPRINT_SPEED = 8.4
IDLE_FRAMES = 180
RUN_FRAMES = 36
SPRINT_FRAMES = 26
SHOOT_RIFLE_FRAMES = 48
SHOOT_PISTOL_FRAMES = 36
STRIDE = SPEED * RUN_FRAMES / FPS
SPRINT_STRIDE = SPRINT_SPEED * SPRINT_FRAMES / FPS
SIDES = (("L", 1), ("R", -1))
PELVIS = Vector((0, 0, .765))
WAIST = Vector((0, 0, .883))
NECK = Vector((0, .012, 1.302))
SHOULDER = Vector((0, .03, 1.192))
WEAPON_HOME = Vector((0, .02, 1.05))
HIDDEN_SCALE = 0.0001
RIFLE_SCALE = 0.88
RIFLE_GRIP_LOCAL = Vector((-0.165, 0.0, -0.042))
PISTOL_SCALE = 0.82
PISTOL_GRIP_LOCAL = Vector((-0.132, 0.0, -0.062))
translate = Matrix.Translation


def rotation(x=0, y=0, z=0):
    return Matrix.Rotation(z, 4, 'Z') @ Matrix.Rotation(y, 4, 'Y') @ Matrix.Rotation(x, 4, 'X')


def at(pivot, rot):
    return translate(pivot) @ rot @ translate(-pivot)


def smoothstep(t):
    t = min(1.0, max(0.0, t))
    return t * t * (3.0 - 2.0 * t)


def pulse(t, t0, t_peak, t1):
    """Smooth asymmetric impulse peaking at 1.0 at t_peak between t0 and t1."""
    if t <= t0 or t >= t1:
        return 0.0
    if t <= t_peak:
        return smoothstep((t - t0) / max(1e-6, t_peak - t0))
    return 1.0 - smoothstep((t - t_peak) / max(1e-6, t1 - t_peak))


def make_rig():
    data = bpy.data.armatures.new("Zelimkhan")
    rig = bpy.data.objects.new("ZelimkhanRig", data)
    bpy.context.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    bpy.ops.object.mode_set(mode='EDIT')

    def bone(name, start, end, parent):
        joint = data.edit_bones.new(name)
        joint.head, joint.tail = start, end
        if parent:
            joint.parent = data.edit_bones[parent]
        joint.use_deform = name != "root"

    bone("root", (0, 0, 0), (0, -.2, 0), None)
    bone("pelvis", PELVIS, WAIST, "root")
    bone("chest", WAIST, NECK, "pelvis")
    bone("head", NECK, (0, .02, 1.62), "chest")
    bone("cape", SHOULDER, (0, .25, .79), "chest")
    bone("cape_end", (0, .25, .79), (0, .39, .21), "cape")
    bone("hem_back", (0, 0, .773), (0, .14, .39), "pelvis")
    bone("weapon_rifle", WEAPON_HOME, WEAPON_HOME + Vector((0, -.25, 0)), "chest")
    bone("weapon_pistol", WEAPON_HOME, WEAPON_HOME + Vector((0, -.20, 0)), "chest")
    for side, s in SIDES:
        hip = (.102*s, 0, .765)
        knee = (.118*s, -.016, .411)
        ankle = (.127*s, 0, .102)
        shoulder = (.213*s, .03, 1.155)
        elbow = (.222*s, .045, .926)
        wrist = (.254*s, .01, .742)
        bone("thigh."+side, hip, knee, "pelvis")
        bone("shin."+side, knee, ankle, "thigh."+side)
        bone("foot."+side, ankle, (.127*s, -.15, .043), "shin."+side)
        bone("upper_arm."+side, shoulder, elbow, "chest")
        bone("forearm."+side, elbow, wrist, "upper_arm."+side)
        bone("hand."+side, wrist, (.258*s, 0, .624), "forearm."+side)
        bone("hem."+side, (.08*s, 0, .773), (.162*s, -.11, .38), "pelvis")
    bpy.ops.object.mode_set(mode='OBJECT')
    data.display_type = 'STICK'
    return rig


def ramp(x, low, high):
    return min(1, max(0, (x-low)/(high-low)))


def mix(first, second, t):
    if t <= 0:
        return {first: 1.0}
    if t >= 1:
        return {second: 1.0}
    return {first: 1-t, second: t}


def weights(name, parent, point):
    x, y, z = point
    side = name[-1]
    if parent == "Head":
        if name == "neck":
            return mix("chest", "head", ramp(z, 1.25, 1.375))
        return {"head": 1}
    if parent == "Belt":
        return {"pelvis": 1}
    if name == "burka":
        if 1.07 < z < 1.12 and y < 0:
            return mix("chest", "upper_arm." + ("L" if x > 0 else "R"), .85)
        if z > .92:
            return mix("chest", "cape", ramp(z, 1.19, .955))
        return mix("cape", "cape_end", ramp(z, .78, .305))
    if name in ("panel_L", "panel_R", "skirt"):
        if z > .8:
            return {"pelvis": 1}
        back = ramp(y, -.04, .079)
        drape = .42*ramp(abs(x), .21, .29)*(1-ramp(abs(y), .03, .09))
        left = ramp(x, -.04, .04)
        return {key: val for key, val in (
            ("pelvis", drape), ("hem_back", (1-drape)*back),
            ("hem.L", (1-drape)*(1-back)*left), ("hem.R", (1-drape)*(1-back)*(1-left))
        ) if val > 0}
    if parent.startswith("Leg_"):
        if name.startswith("leg_"):
            return mix("shin."+side, "thigh."+side, ramp(z, .331, .49))
        if name.startswith("boot_"):
            return mix("foot."+side, "shin."+side, ramp(z, .086, .153))
        return {"foot."+side: 1}
    if parent.startswith("Arm_"):
        if name.startswith("sleeve_"):
            return mix("forearm."+side, "upper_arm."+side, ramp(z, .868, .99))
        return {("forearm." if name.startswith("cuff_") else "hand.") + side: 1}
    if name in ("chest", "seam"):
        return mix("pelvis", "chest", ramp(z, .87, .984))
    return {"chest": 1}


def bind(rig, parts):
    # Work in model space. The static export shares some geometry across nodes.
    bpy.ops.object.select_all(action='DESELECT')
    for obj in parts:
        parent = obj.parent.name
        mesh = obj.data = obj.data.copy()
        mesh.transform(obj.matrix_world)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        if obj.name == "skirt":
            # Open the bottom of the static loft so the legs can swing freely.
            bm = bmesh.new()
            bm.from_mesh(mesh)
            for face in list(bm.faces):
                if all(v.co.z < .4 for v in face.verts):
                    bm.faces.remove(face)
            bm.to_mesh(mesh)
            bm.free()
        for vertex in mesh.vertices:
            # Clearance under the coat, over the knees and around the sleeves.
            point = vertex.co
            if obj.name.startswith("leg_") and point.z > .56:
                point.x = point.x*.61 + (.045 if obj.name.endswith("L") else -.045)
                point.y *= .68
            if obj.name.startswith("sleeve_"):
                point.y += (.03-point.y)*.33*ramp(point.z, 1.01, 1.12)
            if obj.name == "burka":
                if 1.07 < point.z < 1.12 and point.y < 0:
                    point.x *= 1.18
                    point.y -= .014
                if .92 < point.z < 1.02 and point.y < .1:
                    point.x *= 1.10
            if obj.name in ("panel_L", "panel_R", "skirt") and point.z < .5:
                point.x *= 1.07
                point.y *= 1.17
                if obj.name == "skirt" and abs(point.x) < .04 and point.y < 0:
                    point.x, point.y = 0, -.17
            for name, value in weights(obj.name, parent, point).items():
                group = obj.vertex_groups.get(name) or obj.vertex_groups.new(name=name)
                group.add([vertex.index], value, 'REPLACE')
        obj.select_set(True)
    bpy.context.view_layer.objects.active = parts[0]
    bpy.ops.object.join()
    body = bpy.context.object
    body.name = body.data.name = "Zelimkhan"
    for obj in list(bpy.context.scene.objects):
        if obj.type == 'EMPTY':
            bpy.data.objects.remove(obj, do_unlink=True)
    body.parent = rig
    body.modifiers.new("Skeleton", 'ARMATURE').object = rig
    return body


def attach_weapon(rig, glb_path, mesh_name, bone_name, grip_local, scale):
    """Import a Forma weapon GLB, align its grip to WEAPON_HOME facing -Y, and skin to bone_name."""
    if not glb_path.exists():
        return None
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=str(glb_path))
    added = [o for o in bpy.data.objects if o not in before]
    meshes = [o for o in added if o.type == 'MESH']
    empties = [o for o in added if o.type == 'EMPTY']
    if not meshes:
        return None

    # Bake each imported part into aligned weapon space:
    # 1. Translate grip_local to origin
    # 2. Scale to hero proportions
    # 3. Rotate -90 deg around Z so +X muzzle points forward (-Y) and -Y lock faces outer right (-X)
    # 4. Translate to WEAPON_HOME (rest head of weapon bone)
    align = (
        translate(WEAPON_HOME)
        @ Matrix.Rotation(-math.pi / 2, 4, 'Z')
        @ Matrix.Diagonal((scale, scale, scale, 1.0))
        @ translate(-grip_local)
    )
    bpy.ops.object.select_all(action='DESELECT')
    for obj in meshes:
        mesh = obj.data = obj.data.copy()
        mesh.transform(align @ obj.matrix_world)
        obj.parent = None
        obj.matrix_world = Matrix.Identity(4)
        obj.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.join()
    weapon = bpy.context.object
    weapon.name = weapon.data.name = mesh_name
    for obj in empties:
        bpy.data.objects.remove(obj, do_unlink=True)
    group = weapon.vertex_groups.new(name=bone_name)
    group.add(range(len(weapon.data.vertices)), 1.0, 'REPLACE')
    weapon.parent = rig
    weapon.modifiers.new("Skeleton", 'ARMATURE').object = rig
    return weapon


def flight(t):
    # Phase, ankle offset along Y, height, boot pitch. Hermite interpolation
    # carries the foot through toe-off, recovery, knee lift and landing.
    points = [
        (.25, .358, .1822, .72), (.34, .529, .369, 1.205),
        (.422, .513, .524, 1.36), (.51, .367, .523, 1.21),
        (.622, .082, .411, .79), (.713, -.162, .317, .42),
        (.815, -.33, .237, .035), (.904, -.373, .206, -.206),
        (.968, -.365, .146, -.216), (1, -.328, .109, -.13),
    ]
    for i, (a, b) in enumerate(zip(points, points[1:])):
        if t > b[0]:
            continue
        h = b[0] - a[0]
        u = (t-a[0])/h
        prev, nxt = points[max(0, i-1)], points[min(len(points)-1, i+2)]
        result = []
        for k in (1, 2, 3):
            v0 = (b[k]-prev[k])/(b[0]-prev[0]) if i else (1.45, .6, 9.0)[k-1]
            v1 = (nxt[k]-a[k])/(nxt[0]-a[0]) if b[0] < 1 else (2.6, -.23, 4.7)[k-1]
            result.append(a[k] + (b[k]-a[k])*u*u*(3-2*u)
                          + h*u*(1-u)*((1-u)*v0-u*v1))
        return result


def footprint(phase, s, stride=STRIDE, lift_scale=1.0, reach_scale=1.0):
    if phase <= .25:
        # Heel -> flat sole -> toe roll. Cancel world travel at the contact point.
        pitch = -.13 * (1-ramp(phase, 0, .055))**2 + .72*ramp(phase, .15, .25)**1.5
        contact = .063 if pitch < 0 else -.16
        y = -.315 * reach_scale + stride*phase + contact*(1-cos(pitch)) - .102*sin(pitch)
        z = .102*cos(pitch) - contact*sin(pitch)
    else:
        y, z, pitch = flight(phase)
        y *= reach_scale
        z = .102 + (z - .102) * lift_scale
        pitch *= (0.85 + 0.15 * lift_scale)
    return Vector((s*(.092+.021*sin(math.pi*ramp(phase, .25, 1))**2), y, z)), pitch


def limb(bone, start, end):
    direction = end-start
    turn = (bone.tail_local-bone.head_local).rotation_difference(direction)
    return translate(start) @ turn.to_matrix().to_4x4() @ translate(-bone.head_local)


def leg(motion, bones, side, goal, pitch):
    thigh, shin, boot = ("thigh."+side, "shin."+side, "foot."+side)
    hip = motion["pelvis"] @ bones[thigh].head_local
    a, b = bones[thigh].length, bones[shin].length
    line = goal-hip
    distance = line.length
    if distance >= a + b - 0.004:
        goal = hip + line.normalized() * (a + b - 0.004)
        line = goal - hip
        distance = line.length
    axis = line.normalized()
    # Keep the knees slightly apart, relaxing the outward turn on recovery.
    bend = Vector((math.copysign(.05, hip.x)*ramp(goal.y, .15, -.12), -1, 0))
    pole = (bend - axis*axis.dot(bend)).normalized()
    along = (a*a-b*b+distance**2)/(2*distance)
    knee = hip + axis*along + pole*math.sqrt(max(1e-8, a*a-along*along))
    motion[thigh] = limb(bones[thigh], hip, knee)
    motion[shin] = limb(bones[shin], knee, goal)
    motion[boot] = translate(goal) @ rotation(pitch) @ translate(-bones[boot].head_local)
    return math.atan2(knee.y-hip.y, hip.z-knee.z)


def arm_ik(motion, bones, side, wrist_goal, pole_hint, hand_target=None):
    """Two-bone analytical IK for an arm, aiming the hand toward hand_target (or along forearm)."""
    upper, lower, hand = "upper_arm."+side, "forearm."+side, "hand."+side
    shoulder = motion["chest"] @ bones[upper].head_local
    a, b = bones[upper].length, bones[lower].length
    line = wrist_goal - shoulder
    distance = line.length
    max_reach = a + b - 0.006
    if distance > max_reach:
        wrist_goal = shoulder + line.normalized() * max_reach
        line = wrist_goal - shoulder
        distance = line.length
    min_reach = abs(a - b) + 0.02
    if distance < min_reach:
        wrist_goal = shoulder + line.normalized() * min_reach
        line = wrist_goal - shoulder
        distance = line.length
    axis = line.normalized()
    pole = pole_hint - axis * axis.dot(pole_hint)
    if pole.length < 1e-5:
        pole = Vector((0, 0, -1))
    else:
        pole.normalize()
    along = (a*a - b*b + distance*distance) / (2*distance)
    elbow = shoulder + axis*along + pole*math.sqrt(max(1e-8, a*a - along*along))
    motion[upper] = limb(bones[upper], shoulder, elbow)
    motion[lower] = limb(bones[lower], elbow, wrist_goal)
    if hand_target is not None:
        motion[hand] = limb(bones[hand], wrist_goal, hand_target)
    else:
        hand_dir = (wrist_goal - elbow).normalized()
        motion[hand] = limb(bones[hand], wrist_goal, wrist_goal + hand_dir * bones[hand].length)


def hidden_weapon(chest):
    return chest @ translate(WEAPON_HOME) @ Matrix.Diagonal((HIDDEN_SCALE, HIDDEN_SCALE, HIDDEN_SCALE, 1.0)) @ translate(-WEAPON_HOME)


def pose_locomotion(bones, t, mode):
    p = tau*t
    swing = cos(p+.45)
    breath = sin(p)
    running = mode in ("Run", "Sprint")
    sprint = mode == "Sprint"
    if sprint:
        shift = (.020*cos(p-.63), 0, -.110 - .040*sin(2*p))
        hips = rotation(0, .052*sin(p), -.155*swing)
        torso = rotation(.320+.032*cos(2*p), -.052*cos(p-.34), .180*swing)
        look = rotation(-.06+.028*sin(2*p-.42), -.026*cos(p-.68), .032*cos(p-.06))
        lift, trail = .72+.062*sin(2*p-.75), .16+.105*sin(2*p-1.6)
    elif running:
        shift = (.018*cos(p-.63), 0, -.085 - .037*sin(2*p))
        hips = rotation(0, .044*sin(p), -.125*swing)
        torso = rotation(.205+.028*cos(2*p), -.046*cos(p-.34), .145*swing)
        look = rotation(.072+.028*sin(2*p-.42), -.025*cos(p-.68), .032*cos(p-.06))
        lift, trail = .63+.052*sin(2*p-.75), .09+.085*sin(2*p-1.6)
    else:
        shift = (.013*sin(p-.35), 0, -.009+.005*breath)
        hips = rotation(0, .009*sin(p), .016*sin(p-.9))
        torso = rotation(.009-.02*breath, .012*sin(p+.32), .04*sin(p-.42))
        look = rotation(.026*cos(p+.4), .023*sin(p+.24), .135*sin(p-.12)+.038*sin(2*p))
        lift, trail = .018+.018*sin(p-.65), .02*sin(p-1.29)
    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_rifle": hidden_weapon(chest),
        "weapon_pistol": hidden_weapon(chest),
    }
    cape = translate(chest @ SHOULDER) @ rotation(lift, .032*sin(p-.7), .041*cos(p-.8)) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, .032*sin(p-1.33)))
    backs = []
    for side, s in SIDES:
        upper, lower, hand = "upper_arm."+side, "forearm."+side, "hand."+side
        if sprint:
            angle, bend = .11 + s*.96*swing, -1.24 + s*.26*swing
            spread = .09 + .13*max(0, s*swing)
            target, pitch = footprint((t+(0 if s==1 else .5)) % 1, s,
                                      stride=SPRINT_STRIDE, lift_scale=1.00, reach_scale=1.06)
        elif running:
            angle, bend = .052+s*.805*swing, -1.02+s*.243*swing
            spread = .075+.12*max(0, s*swing)
            target, pitch = footprint((t+(0 if s==1 else .5)) % 1, s)
        else:
            angle, bend = .038*s*cos(p-.53), -.065+.032*sin(p-.43)
            spread = .05+.014*breath
            target, pitch = bones["foot."+side].head_local, 0
        motion[upper] = chest @ at(bones[upper].head_local, rotation(angle, -s*spread))
        motion[lower] = motion[upper] @ at(bones[lower].head_local, rotation(bend))
        motion[hand] = motion[lower] @ at(bones[hand].head_local, rotation(-bend*.1))
        thigh_angle = leg(motion, bones, side, target, pitch)
        backs.append(math.atan2(target.y, PELVIS.z+shift[2]-target.z))
        flap = min(.96*thigh_angle-.04, .10) if running else -.043+.012*sin(p-.74)
        motion["hem."+side] = pelvis @ at(bones["hem."+side].head_local, rotation(flap))
    back = max(.42 if sprint else .35, max(backs)-.075) if running else .018*sin(p-1.18)
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(back))
    return motion


def pose_shoot_rifle(bones, t):
    """Two-handed marksman stance with Caucasian mountain rifle: steady aim -> crisp recoil -> settle."""
    p = tau * t
    kick = pulse(t, 0.24, 0.34, 0.72)
    settle = pulse(t, 0.50, 0.68, 0.96)
    sway = sin(p)

    # Bladed shooter stance: left foot forward, right foot braced back, torso angled ~34 deg
    shift = Vector((0.015 * kick, 0.045 * kick, -0.055 - 0.012 * kick + 0.004 * sway))
    hips = rotation(0.03 - 0.04 * kick, 0.02, -0.46 + 0.04 * kick)
    torso = rotation(0.09 - 0.11 * kick, -0.04 - 0.03 * kick, -0.62 + 0.08 * kick)
    # Head counters torso yaw to sight straight down the barrel (-Y) with slight cheek-weld tilt
    look = rotation(0.04 - 0.05 * kick, -0.10, 0.04)

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_pistol": hidden_weapon(chest),
    }

    # Burka sweeps cleanly back over the shoulders and pulses slightly on shot recoil
    lift = 0.20 + 0.14 * kick + 0.03 * settle
    trail = 0.06 + 0.12 * settle
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.05, 0.08) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.03))

    # Aimed rifle transform in world space (origin at right-hand grip, muzzle straight along -Y)
    # Negative X rotation pitches muzzle UPWARD on recoil!
    rifle_pos = Vector((-0.075, -0.215 + 0.058 * kick, 1.095 + 0.024 * kick + 0.004 * sway))
    rifle_rot = rotation(-0.16 * kick + 0.02 * settle, 0.0, 0.0)
    rifle_xform = translate(rifle_pos) @ rifle_rot @ translate(-WEAPON_HOME)
    motion["weapon_rifle"] = rifle_xform

    # Right wrist & hand grip the rifle wrist; left wrist & hand cradle the forend under the barrel
    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.022, 0.062, -0.026)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.008, -0.004)))
    l_wrist = rifle_xform @ (WEAPON_HOME + Vector((0.020, -0.210, -0.052)))
    l_palm  = rifle_xform @ (WEAPON_HOME + Vector((0.002, -0.260, -0.016)))

    arm_ik(motion, bones, "R", r_wrist, Vector((-0.90, 0.25, -0.45)), r_palm)
    arm_ik(motion, bones, "L", l_wrist, Vector((0.55, 0.15, -0.92)), l_palm)

    # Planted wide rifleman stance (left foot forward, right foot braced back)
    foot_l = Vector((0.155, -0.145, 0.102))
    foot_r = Vector((-0.145, 0.145, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.06)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.06)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.16 + 0.05 * kick))
    return motion


def pose_shoot_pistol(bones, t):
    """One-handed agile marksman shot with Caucasian flintlock pistol: extend -> snap recoil -> settle."""
    p = tau * t
    kick = pulse(t, 0.22, 0.33, 0.72)
    settle = pulse(t, 0.48, 0.68, 0.96)
    sway = sin(p)

    # Right shoulder slightly forward in classic side-on duelist stance
    shift = Vector((-0.010 * kick, 0.032 * kick, -0.042 - 0.010 * kick + 0.004 * sway))
    hips = rotation(0.02 - 0.03 * kick, -0.01, 0.28 - 0.04 * kick)
    torso = rotation(0.05 - 0.08 * kick, 0.03, 0.34 - 0.07 * kick)
    look = rotation(0.02 - 0.03 * kick, 0.02, -0.02)

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_rifle": hidden_weapon(chest),
    }

    lift = 0.16 + 0.15 * kick + 0.03 * settle
    trail = 0.05 + 0.12 * settle
    cape = translate(chest @ SHOULDER) @ rotation(lift, -0.04, -0.05) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, -0.03))

    # Right arm extends forward aiming straight along -Y with snappy UPWARD muzzle flip on recoil!
    pistol_pitch = -0.44 * kick + 0.04 * settle
    pistol_pos = Vector((-0.155, -0.445 + 0.050 * kick, 1.125 + 0.055 * kick + 0.005 * sway))
    pistol_rot = rotation(pistol_pitch, 0.0, 0.0)
    pistol_xform = translate(pistol_pos) @ pistol_rot @ translate(-WEAPON_HOME)
    motion["weapon_pistol"] = pistol_xform

    r_wrist = pistol_xform @ (WEAPON_HOME + Vector((-0.006, 0.072, -0.026)))
    r_palm  = pistol_xform @ (WEAPON_HOME + Vector((0.0, 0.004, -0.006)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.45, 0.15, -0.90)), r_palm)

    # Left arm balanced cleanly near left hip/side, clearing the burka
    l_wrist = chest @ Vector((0.275, 0.075, 0.855)) + Vector((0.0, 0.025 * kick, 0.015 * kick))
    l_palm  = l_wrist + Vector((0.01, -0.04, -0.08))
    arm_ik(motion, bones, "L", l_wrist, Vector((0.80, 0.55, -0.25)), l_palm)

    # Agile duelist footing (right foot slightly forward, left braced back)
    foot_r = Vector((-0.145, -0.125, 0.102))
    foot_l = Vector((0.145, 0.125, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.06)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.06)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.14 + 0.05 * kick))
    return motion


def pose(bones, t, name):
    if name in ("Idle", "Run", "Sprint"):
        return pose_locomotion(bones, t, name)
    if name == "ShootRifle":
        return pose_shoot_rifle(bones, t)
    if name == "ShootPistol":
        return pose_shoot_pistol(bones, t)
    raise ValueError(f"Unknown action: {name}")


def animate(rig, name, frames, cyclic=True):
    action = bpy.data.actions.new(name)
    action.use_fake_user = True
    rig.animation_data.action = action
    bones = rig.data.bones
    weapon_bones = {"weapon_rifle", "weapon_pistol"}
    for i in range(frames+1):
        t = (i % frames) / frames if cyclic else i / frames
        motion = pose(bones, t, name)
        for joint in rig.pose.bones:
            if not joint.parent:
                continue
            rest = joint.bone.matrix_local
            relative = motion[joint.parent.name].inverted() @ motion[joint.name]
            basis = rest.inverted() @ relative @ rest
            loc, quat, scale = basis.decompose()
            if quat.dot(joint.rotation_quaternion) < 0:
                quat.negate()
            joint.rotation_quaternion = quat
            joint.keyframe_insert("rotation_quaternion", frame=i+1, group=joint.name)
            if joint.name == "pelvis":
                joint.location = loc
                joint.keyframe_insert("location", frame=i+1, group=joint.name)
            elif joint.name in weapon_bones:
                joint.location = loc
                joint.scale = scale
                joint.keyframe_insert("location", frame=i+1, group=joint.name)
                joint.keyframe_insert("scale", frame=i+1, group=joint.name)
            else:
                assert loc.length < .00001, (name, joint.name, loc)
    action.use_cyclic = cyclic
    return action


def preview(scene, rig, strips):
    # Keep all actions editable. Space plays Idle -> Run -> Sprint -> ShootRifle -> ShootPistol.
    anim = rig.animation_data
    anim.action = None
    track = anim.nla_tracks.new()
    track.name = "Preview"
    cursor = 1
    for action, frames, repeat in strips:
        strip = track.strips.new(action.name, cursor, action)
        strip.action_frame_end = frames
        strip.repeat = repeat
        strip.frame_end = cursor + frames * repeat - 1
        scene.timeline_markers.new(action.name, frame=cursor)
        cursor += frames * repeat
    scene.frame_end = cursor - 1
    scene.frame_set(1)
    for area in bpy.context.screen.areas:
        if area.type == 'VIEW_3D':
            view = area.spaces.active
            view.overlay.show_overlays = False
            view.shading.color_type = 'MATERIAL'
            view.region_3d.view_location = (0, 0, .84)
            view.region_3d.view_rotation = rotation(1.48, 0, .36).to_quaternion()
            view.region_3d.view_distance = 3.25
            view.region_3d.view_perspective = 'ORTHO'


def build():
    out = Path(sys.argv[sys.argv.index("--")+1]).resolve()
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    base_dir = Path(__file__).resolve().parent
    bpy.ops.import_scene.gltf(filepath=str(base_dir/"zelimkhan.glb"))
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, IDLE_FRAMES+1
    bpy.context.view_layer.update()
    parts = [obj for obj in scene.objects if obj.type == 'MESH']
    rig = make_rig()
    body = bind(rig, parts)
    rifle = attach_weapon(rig, base_dir/"rifle.glb", "Rifle", "weapon_rifle", RIFLE_GRIP_LOCAL, RIFLE_SCALE)
    pistol = attach_weapon(rig, base_dir/"pistol.glb", "Pistol", "weapon_pistol", PISTOL_GRIP_LOCAL, PISTOL_SCALE)
    rig.animation_data_create()
    idle = animate(rig, "Idle", IDLE_FRAMES, cyclic=True)
    run = animate(rig, "Run", RUN_FRAMES, cyclic=True)
    sprint = animate(rig, "Sprint", SPRINT_FRAMES, cyclic=True)
    shoot_rifle = animate(rig, "ShootRifle", SHOOT_RIFLE_FRAMES, cyclic=True)
    shoot_pistol = animate(rig, "ShootPistol", SHOOT_PISTOL_FRAMES, cyclic=True)
    rig.animation_data.action = idle
    scene.frame_set(1)
    bpy.ops.object.select_all(action='DESELECT')
    bpy.context.view_layer.objects.active = rig
    rig.select_set(True)
    for mesh_obj in (body, rifle, pistol):
        if mesh_obj:
            mesh_obj.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out/"animated.glb"), export_format='GLB', export_animation_mode='ACTIONS',
        export_animations=True, export_skins=True, export_frame_range=False,
        export_force_sampling=True, export_optimize_animation_size=True,
        export_anim_slide_to_zero=True, export_rest_position_armature=True)
    preview(scene, rig, [
        (idle, IDLE_FRAMES, 1),
        (run, RUN_FRAMES, 4),
        (sprint, SPRINT_FRAMES, 4),
        (shoot_rifle, SHOOT_RIFLE_FRAMES, 2),
        (shoot_pistol, SHOOT_PISTOL_FRAMES, 2),
    ])
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"animated.blend"), compress=True)
    total_tris = sum(len(o.data.polygons) for o in (body, rifle, pistol) if o)
    print("Zelimkhan", len(rig.data.bones), "bones,", total_tris, "polygons (body + weapons)")


if __name__ == "__main__":
    build()
