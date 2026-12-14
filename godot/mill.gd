extends RefCounted
## The shaft follows local +Z, perpendicular to the current. Only the wheel
## is a separate draw. The mill and hay are baked into the terrain.
const HUB := Vector3(-12.12,1.04,.53)
const YAW := .51
const WALNUT := Color("6c351d")
const CEDAR := Color("b76b36")
const BRASS := Color("ffbf56")
const STONE := Color("dbb67c")
const DARK := Color("402a2b")
const SLATE := Color("284463")

static func scenery(t) -> void:
    var start: int = t._points.size()
    # A stone apron above the sluice keeps a dry path to the mill steps.
    t._box(Vector3(-2.39,.071,-.83),Vector3(1.86,.19,2.67),Color("8b7665"))
    for j in 6:
        t._box(Vector3(-3.14+j*.28,.172,.31),Vector3(.256,.09,.34),Color("b19a79"))
    var c := Vector3(-1.11,0,-1.47)
    t._box(c+Vector3.UP*.17,Vector3(2.72,.34,2.25),Color("8f725b"),0,.94)
    t._box(c+Vector3.UP*1.,Vector3(2.53,1.59,2.06),STONE,0,.94)
    t._box(c+Vector3.UP*1.61,Vector3(2.64,.24,2.19),WALNUT)
    for x in [-2.26,-1.57,-.72,.03]:
        t._box(Vector3(x,.96,-.423),Vector3(.102,1.38,.103),WALNUT)
    t._box(Vector3(-1.92,.74,-.39),Vector3(.52,1.06,.08),DARK)
    t._box(Vector3(-1.92,.70,-.34),Vector3(.37,.95,.055),CEDAR)
    for y in [.49,.94]:
        t._box(Vector3(-1.92,y,-.294),Vector3(.398,.074,.072),WALNUT)
    for step in 3:
        t._box(Vector3(-1.92,.191+step*.065,.1-step*.17),Vector3(.84,.118,.24),STONE)
    for x in [-1.17,-.41]:
        t._box(Vector3(x,1.11,-.396),Vector3(.43,.58,.087),DARK)
        t._box(Vector3(x,1.11,-.344),Vector3(.31,.43,.042),BRASS)
        t._box(Vector3(x,1.11,-.314),Vector3(.044,.52,.044),WALNUT)
    for side in [-1,1]:
        var peak := c+Vector3.UP*2.52
        var eave: Vector3 = c+Vector3(0,1.65,1.29*side)
        var span := Vector3.RIGHT*1.51
        for row in 6:
            var p := eave.lerp(peak,row/6.)
            var q := eave.lerp(peak,(row+1)/6.)
            t._quad(p-span,p+span,q+span,q-span,SLATE.lightened(.039*row))
            t._box(p,Vector3(3.08,.056,.075),DARK if row==0 else SLATE)
            for i in range(-4,5):
                var seam := Vector3(i*.31+.11*(row%2),.015,0)
                t._quad(p+seam,q+seam,q+seam+Vector3.RIGHT*.02,p+seam+Vector3.RIGHT*.02,Color("293954"))
        for hand in [-1,1]:
            var apex: Vector3 = peak+Vector3.RIGHT*1.29*hand
            t._tri(apex,eave+Vector3.RIGHT*1.29*hand,apex-Vector3.UP*.88,CEDAR)
    for side in [-1,1]:
        t._box(c+Vector3(1.48*side,1.65,1.27),Vector3(.16,.18,.16),BRASS)
    t._box(c+Vector3.UP*2.54,Vector3(3.16,.114,.122),CEDAR)
    for x in [-1.52,-.9,0.,.9,1.52]:
        t._box(c+Vector3(x,2.54,0),Vector3(.105,.134,.15),BRASS)
    t._box(c+Vector3(-.84,2.37,-.43),Vector3(.34,.98,.33),STONE)
    t._box(c+Vector3(-.84,2.86,-.43),Vector3(.43,.15,.43),WALNUT)
    t._box(Vector3(0,HUB.y,.047),Vector3(.23,.23,1.22),WALNUT)
    t._box(Vector3(0,.52,.52),Vector3(.141,1.25,.148),WALNUT)
    t._box(Vector3(0,HUB.y,.57),Vector3(.32,.33,.23),BRASS)
    t._box(Vector3(0,HUB.y,.69),Vector3(.154,.15,.066),DARK)
    # Chests and sacks of flour under the eaves.
    for i in 3:
        var pos := Vector3(-2.88,.38,-.2-i*.47)
        t._box(pos,Vector3(.43,.58,.41),CEDAR,0,.91)
        for band in [.16,-.16]:
            t._box(pos+Vector3.UP*band,Vector3(.44,.07,.421),DARK)
    for i in 3:
        t._lump(Vector3(-2.6-i*.22,.15,.13),Vector3(.19,.42-i*.065,.19),STONE,false)
    var base := HUB-Vector3.UP*HUB.y
    for i in range(start,t._points.size()):
        t._points[i] = base + t._points[i].rotated(Vector3.UP,YAW)
    var flow := Vector3.LEFT.rotated(Vector3.UP,YAW)
    var cross := Vector3.BACK.rotated(Vector3.UP,YAW)
    for i in 49:
        var a: Vector3 = base+Vector3.UP*.009+flow*t._rand(.27,1.04)+cross*t._rand(-.59,.66)
        var hue := Color("5dd9c9").lerp(Color("f0ffff"),t._rng.randf())
        t._tri(a,a+cross*.088,a+flow*t._rand(.078,.39),hue)
    # Stone lining at the foot of the sluice.
    var previous := Vector3.ZERO
    for i in 11:
        var z := .91+i*.147
        var here := Vector3(t._river_x(z)+t._half_width(z),.049,z)
        if i>0:
            var delta := here-previous
            var stone := Vector3(.224,.164,delta.length()+.017)
            t._box((previous+here)*.5,stone,STONE.darkened(.21+.08*(i%3)),atan2(delta.x,delta.z))
        previous=here
    t._ao(-13.98,-.31,2.31,.86)
    t._ao(HUB.x,HUB.z,1.62,.65)

static func make_wheel(t) -> MeshInstance3D:
    for i in 16:
        var start: int = t._points.size()
        t._box(Vector3(0,1.075,0),Vector3(.108,.34,.83),CEDAR if i%2 else WALNUT)
        t._box(Vector3(0,1.236,0),Vector3(.13,.027,.852),Color("d99a54"))
        for side in [-1,1]:
            var rim := Vector3(0,1.011,.362*side)
            t._box(rim,Vector3(.425,.158,.113),WALNUT)
            t._box(rim+Vector3(0,0,.065*side),Vector3(.425,.048,.03),BRASS)
            if i%2==0:
                t._box(Vector3(0,.49,.30*side),Vector3(.10,.99,.114),Color("e4984b"))
                t._box(rim+Vector3(0,0,.086*side),Vector3(.079,.081,.037),DARK)
        var angle := i*TAU/16.
        for j in range(start,t._points.size()):
            t._points[j]=t._points[j].rotated(Vector3.BACK,angle)
    t._box(Vector3.ZERO,Vector3(.305,.305,.88),WALNUT)
    var wheel: MeshInstance3D = t._add_mesh(t._bake())
    wheel.name="Waterwheel"
    wheel.position=HUB
    wheel.rotation.y=YAW
    return wheel

# Parallel rows follow the slope of each terrace. A staggered edge and
# the road clearance allow the fields to wrap around the build sites.
static func fields(t) -> void:
    for patch in [
        Vector3(-15.,2.46,.29),Vector3(-14.76,-2.61,-.14),
        Vector3(-9.24,-1.53,.21),Vector3(-9.42,2.77,-.32),
        Vector3(-7.12,-6.22,-.28),Vector3(-5.60,6.20,.19),
        Vector3(-3.82,-2.62,-.3),Vector3(-3.91,2.90,.17),
        Vector3(.38,-2.75,.22),Vector3(-.16,2.93,-.33),
        Vector3(3.43,-5.70,.23),Vector3(4.05,5.75,-.16),
        Vector3(6.7,.1,-.28),Vector3(9.59,3.20,.24),
        Vector3(14.03,5.40,.19)
    ]:
        var along := Vector3(cos(patch.z),0,sin(patch.z))
        var across := Vector3(-along.z,0,along.x)
        var mid := Vector3(patch.x,.009,patch.y)
        for j in range(-5,6):
            var light: float = t._rand(.87,1.08)
            for i in range(-6,7):
                var p: Vector3 = mid + along*(i*.247+t._rand(-.052,.052))
                p += across*(j*.272+t._rand(-.044,.044)+.096*sin(i*.57+j*.32))
                if not t._free(p.x,p.z,.16) or not t._free(p.x,p.z-.22,.10): continue
                var foot := Color("92521c")
                var head: Color = t._shade(Color("eeb742"),light*t._rand(.91,1.06))
                if j%3==0 and i%3==0: t._ao(p.x,p.z,.74,.28)
                var ear: Vector3 = p+Vector3(.05,t._rand(.24,.45),.0)
                for k in range(-1,2):
                    var tip: Vector3 = ear+along*k*.112+Vector3.UP*t._rand(-.08,.04)
                    var d: Vector3 = Vector3(t._rand(.0,.08),t._rand(.08,.2),-.031)
                    var r := along*.047
                    var base := p+along*k*.112
                    t._tri(base-r*2.7,base+r*2.7,tip,foot,foot,head)
                    t._tri(base-r*1.16,tip-r*1.07,tip+r*1.13,foot,head,head)
                    t._quad(tip,tip+r+d*.5,tip+d,tip-r+d*.5,head.lightened(t._rand(.12,.46)))
        t._mark(Vector2(mid.x,mid.z),1.44)

# Long, soft patches of light from gaps in the eastern ridge. The edges
# feather into the ground, leaving the roads and pads unobscured.
static func mist(t) -> void:
    for island in [Vector3(-8.,1.4,.15),Vector3(-2.2,3.8,.22),Vector3(4.,2.,.30),
            Vector3(7.,.94,.26),Vector3(12.,3.,.27),Vector3(16.,1.5,.20)]:
        var start := Vector3(island.x,.007,-9.)
        var end := start + Vector3(-5.3,0,14.7)
        var warm := Color("ffb454")
        var tint := Color(warm,island.z)
        var transparent := Color(warm,0.)
        for side in [-1,1]:
            var width: Vector3 = Vector3.RIGHT*island.y*side
            t._tri(start,start+width,end,tint,transparent,transparent)
