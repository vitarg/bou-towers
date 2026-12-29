"""Build animated.glb, shalta.glb and the editable animated.blend in Blender 5.3.

blender -b --python-exit-code 1 -P art/zelimkhan/animate.py -- art/zelimkhan
"""
import math
import sys
from math import cos, sin, tau
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

sys.path.insert(0, str(Path(__file__).resolve().parent))
from tailor import character, dagger, firearm


FPS = 60
SPEED = 5.2
SPRINT_SPEED = 8.4
IDLE_FRAMES = 180
RUN_FRAMES = 36
SPRINT_FRAMES = 26
SHOOT_RIFLE_FRAMES = 48
SHOOT_PISTOL_FRAMES = 36
RUN_SHOOT_PISTOL_FRAMES = 36
BOAT_FRAMES = 180
VICTORY_FRAMES = 96
STRIDE = SPEED * RUN_FRAMES / FPS
SPRINT_STRIDE = SPRINT_SPEED * SPRINT_FRAMES / FPS
SIDES = (("L", 1), ("R", -1))
PELVIS = Vector((0, 0, .765))
WAIST = Vector((0, 0, .883))
NECK = Vector((0, .012, 1.302))
SHOULDER = Vector((0, .03, 1.192))
WEAPON_HOME = Vector((0, .02, 1.05))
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
    bone("weapon_pistol", WEAPON_HOME, WEAPON_HOME + Vector((0, -.20, 0)), "pelvis")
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


def flight(t):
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
    bend = Vector((math.copysign(.05, hip.x)*ramp(goal.y, .15, -.12), -1, 0))
    pole = (bend - axis*axis.dot(bend)).normalized()
    along = (a*a-b*b+distance**2)/(2*distance)
    knee = hip + axis*along + pole*math.sqrt(max(1e-8, a*a-along*along))
    motion[thigh] = limb(bones[thigh], hip, knee)
    motion[shin] = limb(bones[shin], knee, goal)
    motion[boot] = translate(goal) @ rotation(pitch) @ translate(-bones[boot].head_local)
    return math.atan2(knee.y-hip.y, hip.z-knee.z)


def arm_ik(motion, bones, side, wrist_goal, pole_hint, hand_target=None):
    """Two-bone analytical IK for an arm, aiming the hand toward hand_target."""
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


def pistol_holstered(pelvis, swing=0):
    """Keep the pistol on the right, clear of the dagger at the left of the belt."""
    pos = Vector((-0.137, -0.100, 0.876))
    rot = rotation(swing) @ rotation(2.03, 0.30, 1.20)
    return pelvis @ translate(pos) @ rot @ translate(-WEAPON_HOME)


def rifle_left_trail(motion, bones, chest, extra_pitch=0.0):
    """Hold the rifle lowered cleanly in his left hand at his left side (clears legs & burka)."""
    rifle_xform = chest @ translate(Vector((0.265, -0.02, 0.77))) @ rotation(0.32 + extra_pitch, 0.14, 0.14) @ translate(-WEAPON_HOME)
    motion["weapon_rifle"] = rifle_xform
    # Left hand grips the rifle balance point right ahead of the lockplate.
    l_wrist = rifle_xform @ (WEAPON_HOME + Vector((0.028, -0.075, 0.048)))
    l_palm  = rifle_xform @ (WEAPON_HOME + Vector((0.005, -0.105, -0.005)))
    arm_ik(motion, bones, "L", l_wrist, Vector((0.85, 0.45, -0.25)), l_palm)


def rifle_right_trail(motion, bones, chest, swing_offset=0.0, lean=0.0):
    """Carry the rifle comfortably in his right hand at his right side while running/sprinting."""
    rifle_xform = (
        chest
        @ translate(Vector((-0.268, -0.045 - 0.055 * swing_offset, 0.805 + 0.02 * abs(swing_offset))))
        @ rotation(-0.22 - 0.14 * swing_offset - lean, -0.10, -0.08)
        @ translate(-WEAPON_HOME)
    )
    motion["weapon_rifle"] = rifle_xform
    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.024, -0.045, 0.045)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.085, -0.004)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.85, 0.45, -0.35)), r_palm)


def pose_idle(bones, t):
    """Calm mountain-hero stance: rifle held low-ready in both hands, pistol tucked in belt."""
    p = tau * t
    breath = sin(p)
    shift = (0.011 * sin(p - 0.35), 0.0, -0.012 + 0.005 * breath)
    hips = rotation(0.0, 0.008 * sin(p), -0.16 + 0.016 * sin(p - 0.9))
    torso = rotation(0.015 - 0.018 * breath, 0.010 * sin(p + 0.32), -0.18 + 0.032 * sin(p - 0.42))
    look = rotation(0.022 * cos(p + 0.4), 0.020 * sin(p + 0.24), 0.14 * sin(p - 0.12) + 0.035 * sin(2 * p))

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_pistol": pistol_holstered(pelvis),
    }
    lift = 0.035 + 0.016 * sin(p - 0.65)
    trail = 0.022 * sin(p - 1.29)
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.026 * sin(p - 0.7), 0.032 * cos(p - 0.8)) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.028 * sin(p - 1.33)))

    # Low-ready carry diagonally across his front: right hand on wrist grip, left hand on forend.
    rifle_xform = (
        chest
        @ translate(Vector((-0.145, -0.210, 0.875 + 0.008 * breath)))
        @ rotation(-0.34 + 0.02 * breath, 0.05, 0.84)
        @ translate(-WEAPON_HOME)
    )
    motion["weapon_rifle"] = rifle_xform
    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.020, 0.055, -0.024)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.010, -0.004)))
    l_wrist = rifle_xform @ (WEAPON_HOME + Vector((0.022, -0.220, -0.052)))
    l_palm  = rifle_xform @ (WEAPON_HOME + Vector((0.002, -0.265, -0.015)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.85, 0.35, -0.45)), r_palm)
    arm_ik(motion, bones, "L", l_wrist, Vector((0.65, 0.25, -0.85)), l_palm)

    for side, s in SIDES:
        target = bones["foot."+side].head_local + Vector((0.01 * s, -0.025 * s, 0.0))
        leg(motion, bones, side, target, 0.0)
        motion["hem."+side] = pelvis @ at(bones["hem."+side].head_local, rotation(-0.04 + 0.01 * sin(p - 0.74)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.02 * sin(p - 1.18)))
    return motion


def pose_boat(bones, t):
    """Steady braced stance on Lake Kezenoy ferry: gentle hull roll, rifle held ready, pistol at belt."""
    p = tau * t
    roll = sin(p)
    bob = cos(2 * p)
    shift = (0.026 * roll, 0.008 * sin(2 * p), -0.036 + 0.010 * bob)
    hips = rotation(0.02 * bob, 0.048 * roll, -0.18)
    torso = rotation(0.04 - 0.02 * bob, -0.032 * roll, -0.20)
    look = rotation(-0.03 + 0.02 * bob, -0.02 * roll, 0.16 * sin(p * 0.5) + 0.05 * sin(p))

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_pistol": pistol_holstered(pelvis),
    }
    # Lake breeze lifts burka gently.
    lift = 0.14 + 0.045 * sin(p - 0.5)
    trail = 0.08 + 0.055 * sin(p - 1.1)
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.045 * roll, 0.05 * cos(p)) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.04 * sin(p - 1.2)))

    # Braced scout carry with rifle angled forward-upward.
    rifle_xform = (
        chest
        @ translate(Vector((-0.145, -0.220, 0.905 + 0.008 * bob)))
        @ rotation(-0.46 + 0.03 * roll, 0.05, 0.58)
        @ translate(-WEAPON_HOME)
    )
    motion["weapon_rifle"] = rifle_xform
    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.020, 0.055, -0.024)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.010, -0.004)))
    l_wrist = rifle_xform @ (WEAPON_HOME + Vector((0.022, -0.220, -0.050)))
    l_palm  = rifle_xform @ (WEAPON_HOME + Vector((0.002, -0.265, -0.015)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.85, 0.35, -0.45)), r_palm)
    arm_ik(motion, bones, "L", l_wrist, Vector((0.65, 0.25, -0.85)), l_palm)

    # Wide deck footing.
    foot_l = Vector((0.165, -0.075, 0.102))
    foot_r = Vector((-0.165, 0.075, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.05)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.05)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.08 + 0.03 * roll))
    return motion


def pose_locomotion(bones, t, mode):
    p = tau*t
    swing = cos(p+.45)
    sprint = mode == "Sprint"
    if sprint:
        shift = (.020*cos(p-.63), 0, -.110 - .040*sin(2*p))
        hips = rotation(0, .052*sin(p), -.155*swing)
        torso = rotation(.320+.032*cos(2*p), -.052*cos(p-.34), .180*swing)
        look = rotation(-.06+.028*sin(2*p-.42), -.026*cos(p-.68), .032*cos(p-.06))
        lift, trail = .72+.062*sin(2*p-.75), .16+.105*sin(2*p-1.6)
    else:
        shift = (.018*cos(p-.63), 0, -.085 - .037*sin(2*p))
        hips = rotation(0, .044*sin(p), -.125*swing)
        torso = rotation(.205+.028*cos(2*p), -.046*cos(p-.34), .145*swing)
        look = rotation(.072+.028*sin(2*p-.42), -.025*cos(p-.68), .032*cos(p-.06))
        lift, trail = .63+.052*sin(2*p-.75), .09+.085*sin(2*p-1.6)
    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
    }
    cape = translate(chest @ SHOULDER) @ rotation(lift, .032*sin(p-.7), .041*cos(p-.8)) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, .032*sin(p-1.33)))

    # Right arm carries rifle cleanly at right trail; left arm pumps naturally.
    rifle_right_trail(motion, bones, chest, swing_offset=swing, lean=.16 if sprint else .06)

    upper_l, lower_l, hand_l = "upper_arm.L", "forearm.L", "hand.L"
    if sprint:
        angle_l, bend_l = .11 + .96*swing, -1.24 + .26*swing
        spread_l = .09 + .13*max(0, swing)
    else:
        angle_l, bend_l = .052 + .805*swing, -1.02 + .243*swing
        spread_l = .075 + .12*max(0, swing)
    motion[upper_l] = chest @ at(bones[upper_l].head_local, rotation(angle_l, -spread_l))
    motion[lower_l] = motion[upper_l] @ at(bones[lower_l].head_local, rotation(bend_l))
    motion[hand_l] = motion[lower_l] @ at(bones[hand_l].head_local, rotation(-bend_l*.1))

    backs = []
    for side, s in SIDES:
        if sprint:
            target, pitch = footprint((t+(0 if s==1 else .5)) % 1, s,
                                      stride=SPRINT_STRIDE, lift_scale=1.00, reach_scale=1.06)
        else:
            target, pitch = footprint((t+(0 if s==1 else .5)) % 1, s)
        thigh_angle = leg(motion, bones, side, target, pitch)
        backs.append(math.atan2(target.y, PELVIS.z+shift[2]-target.z))
        flap = min(.96*thigh_angle-.04, .10)
        motion["hem."+side] = pelvis @ at(bones["hem."+side].head_local, rotation(flap))
        if side == "R":
            # The belt loop pivots as the raised knee lifts the coat.
            motion["weapon_pistol"] = pistol_holstered(pelvis, min(0, flap) * .85)
    back = max(.42 if sprint else .35, max(backs)-.075)
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(back))
    return motion


def pose_shoot_rifle(bones, t):
    """Two-handed marksman stance with Caucasian mountain rifle; pistol stays tucked in belt."""
    p = tau * t
    kick = pulse(t, 0.24, 0.34, 0.72)
    settle = pulse(t, 0.50, 0.68, 0.96)
    sway = sin(p)

    shift = Vector((0.015 * kick, 0.045 * kick, -0.055 - 0.012 * kick + 0.004 * sway))
    hips = rotation(0.03 - 0.04 * kick, 0.02, -0.46 + 0.04 * kick)
    torso = rotation(0.09 - 0.11 * kick, -0.04 - 0.03 * kick, -0.62 + 0.08 * kick)
    look = rotation(0.04 - 0.05 * kick, -0.10, 0.04)

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_pistol": pistol_holstered(pelvis),
    }

    lift = 0.20 + 0.14 * kick + 0.03 * settle
    trail = 0.06 + 0.12 * settle
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.05, 0.08) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.03))

    rifle_pos = Vector((-0.075, -0.215 + 0.058 * kick, 1.095 + 0.024 * kick + 0.004 * sway))
    rifle_rot = rotation(-0.16 * kick + 0.02 * settle, 0.0, 0.0)
    rifle_xform = translate(rifle_pos) @ rifle_rot @ translate(-WEAPON_HOME)
    motion["weapon_rifle"] = rifle_xform

    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.022, 0.062, -0.026)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.008, -0.004)))
    l_wrist = rifle_xform @ (WEAPON_HOME + Vector((0.020, -0.210, -0.052)))
    l_palm  = rifle_xform @ (WEAPON_HOME + Vector((0.002, -0.260, -0.016)))

    arm_ik(motion, bones, "R", r_wrist, Vector((-0.90, 0.25, -0.45)), r_palm)
    arm_ik(motion, bones, "L", l_wrist, Vector((0.55, 0.15, -0.92)), l_palm)

    foot_l = Vector((0.155, -0.145, 0.102))
    foot_r = Vector((-0.145, 0.145, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.06)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.06)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.16 + 0.05 * kick))
    return motion


def pose_shoot_pistol(bones, t):
    """One-handed marksman shot with Caucasian pistol; left hand holds rifle lowered at left side."""
    p = tau * t
    kick = pulse(t, 0.22, 0.33, 0.72)
    settle = pulse(t, 0.48, 0.68, 0.96)
    sway = sin(p)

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
    }

    lift = 0.16 + 0.15 * kick + 0.03 * settle
    trail = 0.05 + 0.12 * settle
    cape = translate(chest @ SHOULDER) @ rotation(lift, -0.04, -0.05) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, -0.03))

    # Right arm extends forward aiming pistol with upward muzzle flip on recoil.
    pistol_pitch = -0.44 * kick + 0.04 * settle
    pistol_pos = Vector((-0.155, -0.445 + 0.050 * kick, 1.125 + 0.055 * kick + 0.005 * sway))
    pistol_rot = rotation(pistol_pitch, 0.0, 0.0)
    pistol_xform = translate(pistol_pos) @ pistol_rot @ translate(-WEAPON_HOME)
    motion["weapon_pistol"] = pistol_xform

    r_wrist = pistol_xform @ (WEAPON_HOME + Vector((-0.006, 0.072, -0.026)))
    r_palm  = pistol_xform @ (WEAPON_HOME + Vector((0.0, 0.004, -0.006)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.45, 0.15, -0.90)), r_palm)

    # Left hand carries rifle safely lowered at his left hip.
    rifle_left_trail(motion, bones, chest, extra_pitch=-0.06 * kick)

    foot_r = Vector((-0.145, -0.125, 0.102))
    foot_l = Vector((0.145, 0.125, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.06)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.06)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.14 + 0.05 * kick))
    return motion


def pose_run_shoot_pistol(bones, t):
    """Fire Caucasian pistol on the run: legs run in full stride, left hand trails rifle, right fires."""
    p = tau * t
    swing = cos(p + .45)
    kick = pulse(t, 0.18, 0.30, 0.72)
    settle = pulse(t, 0.48, 0.68, 0.96)

    shift = Vector((0.018 * cos(p - .63), 0.0, -0.090 - 0.036 * sin(2 * p)))
    hips = rotation(0.0, 0.044 * sin(p), -0.12 * swing)
    torso = rotation(0.18 - 0.06 * kick + 0.022 * cos(2 * p), -0.02 * cos(p), 0.24 - 0.06 * kick)
    look = rotation(-0.04 - 0.03 * kick, 0.0, -0.04)

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
    }

    lift = 0.66 + 0.08 * kick + 0.05 * sin(2 * p - 0.75)
    trail = 0.12 + 0.08 * sin(2 * p - 1.6)
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.03 * sin(p - 0.7), 0.04 * cos(p - 0.8)) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.03 * sin(p - 1.33)))

    # Right arm fires pistol forward while running.
    pistol_pitch = -0.40 * kick + 0.03 * settle
    pistol_pos = Vector((-0.155, -0.455 + 0.045 * kick, 1.075 + 0.045 * kick - 0.025 * sin(2 * p)))
    pistol_rot = rotation(pistol_pitch, 0.0, 0.0)
    pistol_xform = translate(pistol_pos) @ pistol_rot @ translate(-WEAPON_HOME)
    motion["weapon_pistol"] = pistol_xform

    r_wrist = pistol_xform @ (WEAPON_HOME + Vector((-0.006, 0.072, -0.026)))
    r_palm  = pistol_xform @ (WEAPON_HOME + Vector((0.0, 0.004, -0.006)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.45, 0.15, -0.90)), r_palm)

    # Left hand carries rifle lowered on left side while legs run.
    rifle_left_trail(motion, bones, chest, extra_pitch=0.14 + 0.08 * swing)

    backs = []
    for side, s in SIDES:
        target, pitch = footprint((t + (0 if s == 1 else 0.5)) % 1, s)
        thigh_angle = leg(motion, bones, side, target, pitch)
        backs.append(math.atan2(target.y, PELVIS.z + shift[2] - target.z))
        motion["hem."+side] = pelvis @ at(bones["hem."+side].head_local, rotation(min(0.96 * thigh_angle - 0.04, 0.10)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(max(0.35, max(backs) - 0.075)))
    return motion


def pose_victory(bones, t):
    """Proud celebratory victory pose: raises Caucasian mountain rifle aloft, burka billowing."""
    raise_u = smoothstep(t / 0.36)
    hold_p = tau * max(0.0, (t - 0.36) / 0.64)
    breathe = sin(hold_p) * raise_u
    cheer = pulse(t, 0.28, 0.42, 0.62)

    shift = Vector((0.0, -0.015 * raise_u, -0.028 * (1.0 - 0.45 * raise_u) + 0.014 * cheer + 0.005 * breathe))
    hips = rotation(-0.02 * raise_u, 0.0, -0.14 * raise_u)
    torso = rotation(-0.08 * raise_u - 0.03 * cheer, -0.04 * raise_u, -0.16 * raise_u)
    look = rotation(-0.14 * raise_u, 0.0, 0.06 * raise_u + 0.05 * breathe)

    pelvis = translate(shift) @ at(PELVIS, hips)
    chest = translate(pelvis @ WAIST) @ torso @ translate(-WAIST)
    motion = {
        "root": Matrix.Identity(4),
        "pelvis": pelvis,
        "chest": chest,
        "head": translate(chest @ NECK) @ look @ translate(-NECK),
        "weapon_pistol": pistol_holstered(pelvis),
    }

    lift = 0.06 + 0.24 * raise_u + 0.08 * cheer + 0.03 * breathe
    trail = 0.04 + 0.14 * raise_u + 0.05 * breathe
    cape = translate(chest @ SHOULDER) @ rotation(lift, 0.04 * breathe, 0.06 * raise_u) @ translate(-SHOULDER)
    motion["cape"] = cape
    motion["cape_end"] = cape @ at(bones["cape_end"].head_local, rotation(trail, 0.04 * sin(hold_p - 0.6)))

    # Smoothly sweep rifle from low-ready up overhead in his right hand!
    pos_low = Vector((-0.145, -0.215, 0.865))
    pos_hi  = Vector((-0.245, -0.145, 1.385 + 0.035 * cheer + 0.012 * breathe))
    r_pos = pos_low.lerp(pos_hi, raise_u)
    r_pitch = -0.24 * (1.0 - raise_u) - 1.18 * raise_u - 0.06 * cheer
    r_roll  =  0.06 * (1.0 - raise_u) - 0.22 * raise_u
    r_yaw   =  0.68 * (1.0 - raise_u) - 0.18 * raise_u
    rifle_xform = chest @ translate(r_pos) @ rotation(r_pitch, r_roll, r_yaw) @ translate(-WEAPON_HOME)
    motion["weapon_rifle"] = rifle_xform

    r_wrist = rifle_xform @ (WEAPON_HOME + Vector((-0.022, 0.025, -0.024)))
    r_palm  = rifle_xform @ (WEAPON_HOME + Vector((-0.004, -0.035, -0.002)))
    arm_ik(motion, bones, "R", r_wrist, Vector((-0.90, 0.25, -0.35)), r_palm)

    # Left hand moves from forend onto his left hip proudly.
    l_low = rifle_xform @ (WEAPON_HOME + Vector((0.022, -0.220, -0.052)))
    l_hip = chest @ Vector((0.235, -0.045, 0.875))
    l_wrist = l_low.lerp(l_hip, raise_u)
    l_palm = l_wrist + Vector((-0.05, -0.04, -0.04))
    arm_ik(motion, bones, "L", l_wrist, Vector((0.92, 0.35, -0.15)), l_palm)

    foot_l = Vector((0.155, -0.085 * raise_u, 0.102))
    foot_r = Vector((-0.155, 0.075 * raise_u, 0.102))
    th_l = leg(motion, bones, "L", foot_l, 0.0)
    th_r = leg(motion, bones, "R", foot_r, 0.0)
    motion["hem.L"] = pelvis @ at(bones["hem.L"].head_local, rotation(min(0.85 * th_l - 0.04, 0.05)))
    motion["hem.R"] = pelvis @ at(bones["hem.R"].head_local, rotation(min(0.85 * th_r - 0.04, 0.05)))
    motion["hem_back"] = pelvis @ at(bones["hem_back"].head_local, rotation(0.08 * raise_u))
    return motion


def pose(bones, t, name):
    if name == "Idle":
        return pose_idle(bones, t)
    if name in ("Run", "Sprint"):
        return pose_locomotion(bones, t, name)
    if name == "ShootRifle":
        return pose_shoot_rifle(bones, t)
    if name == "ShootPistol":
        return pose_shoot_pistol(bones, t)
    if name == "RunShootPistol":
        return pose_run_shoot_pistol(bones, t)
    if name == "Boat":
        return pose_boat(bones, t)
    if name == "Victory":
        return pose_victory(bones, t)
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
            view.shading.color_type = 'VERTEX'
            view.region_3d.view_location = (0, 0, .84)
            view.region_3d.view_rotation = rotation(1.48, 0, .36).to_quaternion()
            view.region_3d.view_distance = 3.25
            view.region_3d.view_perspective = 'ORTHO'


def build():
    out = Path(sys.argv[sys.argv.index("--")+1]).resolve() if "--" in sys.argv else Path(__file__).parent
    out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.preferences.filepaths.save_version = 0
    scene = bpy.context.scene
    scene.render.fps = FPS
    scene.frame_start, scene.frame_end = 1, IDLE_FRAMES+1
    rig = make_rig()
    body = character(rig)
    rifle = firearm(rig, WEAPON_HOME)
    pistol = firearm(rig, WEAPON_HOME, pistol=True)
    rig.animation_data_create()
    idle = animate(rig, "Idle", IDLE_FRAMES, cyclic=True)
    run = animate(rig, "Run", RUN_FRAMES, cyclic=True)
    sprint = animate(rig, "Sprint", SPRINT_FRAMES, cyclic=True)
    shoot_rifle = animate(rig, "ShootRifle", SHOOT_RIFLE_FRAMES, cyclic=True)
    shoot_pistol = animate(rig, "ShootPistol", SHOOT_PISTOL_FRAMES, cyclic=True)
    run_shoot_pistol = animate(rig, "RunShootPistol", RUN_SHOOT_PISTOL_FRAMES, cyclic=True)
    boat = animate(rig, "Boat", BOAT_FRAMES, cyclic=True)
    victory = animate(rig, "Victory", VICTORY_FRAMES, cyclic=False)
    rig.animation_data.action = idle
    scene.frame_set(1)
    bpy.ops.export_scene.gltf(
        filepath=str(out/"animated.glb"), export_format='GLB', export_animation_mode='ACTIONS',
        export_animations=True, export_skins=True, export_frame_range=False,
        export_force_sampling=True, export_optimize_animation_size=True,
        export_anim_slide_to_zero=True, export_rest_position_armature=True,
        export_vertex_color='ACTIVE', export_texcoords=False)
    shalta = dagger()
    bpy.ops.object.select_all(action='DESELECT')
    shalta.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=str(out/"shalta.glb"), export_format='GLB', use_selection=True,
        export_animations=False, export_vertex_color='ACTIVE', export_texcoords=False)
    # Preview the same belt socket and local XYZ rotation as in src/zelimkhan.js.
    shalta.parent = rig
    shalta.parent_type = 'BONE'
    shalta.parent_bone = "pelvis"
    shalta.matrix_basis = (translate((.098, .116-rig.data.bones["pelvis"].length, .136))
                           @ rotation(x=-.21) @ rotation(y=.08) @ rotation(z=.8)
                           @ rotation(x=-math.pi/2) @ Matrix.Scale(.95, 4))
    preview(scene, rig, [
        (idle, IDLE_FRAMES, 1),
        (run, RUN_FRAMES, 4),
        (sprint, SPRINT_FRAMES, 4),
        (shoot_rifle, SHOOT_RIFLE_FRAMES, 2),
        (shoot_pistol, SHOOT_PISTOL_FRAMES, 2),
        (run_shoot_pistol, RUN_SHOOT_PISTOL_FRAMES, 3),
        (boat, BOAT_FRAMES, 1),
        (victory, VICTORY_FRAMES, 1),
    ])
    bpy.ops.wm.save_as_mainfile(filepath=str(out/"animated.blend"), compress=True)
    for obj in (body, rifle, pistol, shalta):
        print(obj.name, len(obj.data.loop_triangles), "triangles")


if __name__ == "__main__":
    build()
