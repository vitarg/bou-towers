extends Skeleton3D
## +Z forward. Each kind shares one mesh. Every figure has its own pose.
const Geometry = preload("res://geometry.gd")
const IVORY := Color("ffecc4")
const GOLD := Color("f3bb4e")
const RED := Color("d13826")
const INK := Color("202330")
const BOOT := Color("39232a")
const LEATHER := Color("783e23")
const SKIN := Color("d99563")
const HAIR := Color("38211d")
const COATS := [Color("19523f"), Color("c74829"), Color("36445c"), Color("224a89"), Color("792a49")]
const RUNNER := 1
const GUARD := 2
const RIDER := 3
const CHIEF := 4
const MAX_JOINTS := 16 # The rider has the largest skeleton.
static var _meshes := {}

var _material := ShaderMaterial.new()
var _rows := PackedVector4Array()
var _inverse_bind: Array[Transform3D] = []
var _kind: int
var _pivot: int
var _side: float
var _body: int
var _head: int
var _arms: int
var _legs: int
var _horse: int
var _neck: int
var _tail: int
var _cape: int
var _hp := 0.0
var _hit_time := -1.0

func _init(kind: int):
	_kind = kind
	name = "Pawn%d"%kind
	var mounted := kind==RIDER
	_pivot = _joint(-1, Vector3.ZERO)
	scale = Vector3.ONE * [1.16, 1.08, 1.22, .97, 1.57][kind]
	if mounted:
		_horse = _joint(_pivot, Vector3(0,.72,0))
		_neck = _joint(_horse, Vector3(0,.071,.392))
		_tail = _joint(_horse, Vector3(0,.149,-.615))
	_body = _joint(_horse if mounted else _pivot, Vector3(0,.328,-.044) if mounted else Vector3(0,.39,0))
	_head = _joint(_body, Vector3(0,.311,.007))
	if kind==CHIEF: _cape = _joint(_body, Vector3(0,.269,-.11))
	_arms = get_bone_count()
	for s in [-1,1]:
		_joint(_body, Vector3(s*.173,.24,0))
	_legs = get_bone_count()
	# Each pair starts at the left hip. A horse has two pairs.
	for i in (4 if mounted else 2):
		var side := -1 if i%2==0 else 1
		var hip := Vector3(side*.136,.697,.39 if i<2 else -.39) if mounted else Vector3(side*.079,.39,0)
		var thigh := _joint(_pivot, hip)
		var shin := _joint(thigh, Vector3(0,-.332 if mounted else -.187,0))
		if not mounted: _joint(shin, Vector3(0,-.173,0))
	reset_bone_poses()
	assert(get_bone_count()<=MAX_JOINTS)
	for i in get_bone_count():
		_inverse_bind.append(get_bone_global_rest(i).affine_inverse())
	_rows.resize(3*MAX_JOINTS)
	_material.shader = preload("res://pawns.gdshader")
	_upload_pose()
	if not _meshes.has(kind): _meshes[kind] = _sculpt()
	var figure := MeshInstance3D.new()
	figure.mesh = _meshes[kind]
	figure.skeleton = NodePath("")
	figure.material_override = _material
	# Culling sees only the rest pose. Allow for the rider tipping sideways.
	figure.extra_cull_margin = 1.5
	add_child(figure)

func _upload_pose() -> void:
	for i in get_bone_count():
		var t := get_bone_global_pose(i) * _inverse_bind[i]
		_rows[3*i] = Vector4(t.basis.x.x,t.basis.y.x,t.basis.z.x,t.origin.x)
		_rows[3*i+1] = Vector4(t.basis.x.y,t.basis.y.y,t.basis.z.y,t.origin.y)
		_rows[3*i+2] = Vector4(t.basis.x.z,t.basis.y.z,t.basis.z.z,t.origin.z)
	_material.set_shader_parameter("rows",_rows)

func _joint(parent: int, offset: Vector3) -> int:
	var index := add_bone("joint%d"%get_bone_count())
	set_bone_parent(index,parent)
	set_bone_rest(index,Transform3D(Basis.IDENTITY,offset))
	return index

# Place each rigid part in the rest pose and store its joint in the unused UV.
func _bind(g: Geometry, bones: PackedVector2Array, joint: int):
	var offset := get_bone_global_rest(joint).origin
	for i in range(bones.size(),g.points.size()):
		g.points[i] += offset
		bones.append(Vector2(joint,0))

func _sculpt() -> ArrayMesh:
	var g := Geometry.new()
	var bones := PackedVector2Array()
	var coat: Color = COATS[_kind]
	_tunic(g,coat)
	_bind(g,bones,_body)
	_headdress(g)
	_bind(g,bones,_head)
	if _kind==CHIEF:
		g.part(0,-.301,0,.68,.602,.115,RED,.54,8)
		g.part(0,-.584,0,.68,.04,.119,GOLD,.985,8)
		_bind(g,bones,_cape)
	for i in 2:
		var side := i*2-1
		var elbow := Vector3(.031*side,-.146,.024)
		var hand := Vector3(.024*side,-.269,.107)
		if _kind==RIDER:
			hand = Vector3(-.06*side,-.121,.32)
			g.link(BOOT,hand,Vector3(0,-.203,.552),.013,.013,5)
		g.link(coat,Vector3.ZERO,elbow,.068,.054)
		g.link(coat,elbow,hand,.055,.044)
		g.link(RED,elbow.lerp(hand,.72),hand,.053,.052)
		_oval(g,SKIN,hand+(hand-elbow).normalized()*.038,Vector3(.048,.051,.05))
		_bind(g,bones,_arms+i)
	if _kind==RIDER:
		_mount(g,bones)
	else:
		for i in 2:
			var j := _legs+i*3
			g.part(0,-.085,0,.116,.22,.128,IVORY,1.08,7)
			_bind(g,bones,j)
			g.part(0,-.086,0,.095,.193,.109,BOOT,1.34,7)
			g.part(0,-.025,0,.137,.037,.155,INK,1,7)
			_bind(g,bones,j+1)
			g.part(0,0,.028,.101,.064,.173,INK)
			_bind(g,bones,j+2)
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = g.points
	arrays[Mesh.ARRAY_NORMAL] = g.normals
	arrays[Mesh.ARRAY_COLOR] = g.colors
	arrays[Mesh.ARRAY_INDEX] = g.indices
	arrays[Mesh.ARRAY_TEX_UV] = bones
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES,arrays)
	return mesh

func _oval(g: Geometry, color: Color, center: Vector3, radius: Vector3):
	# Stretch a regular dodecahedron, four pentagons for each principal axis.
	const PHI := (1.0+sqrt(5.0))*.5
	const AXES := [Vector3.RIGHT,Vector3.UP,Vector3.BACK]
	var size := radius/sqrt(3.0)
	for axis in 3:
		for i in [-1,1]:
			for j in [-1,1]:
				var x: Vector3 = AXES[axis]*size
				var y: Vector3 = AXES[(axis+1)%3]*size*i
				var z: Vector3 = AXES[(axis+2)%3]*size*j
				var face := PackedVector3Array([center-x+y+z,center+y/PHI+z*PHI,center+x+y+z,
						center+x/PHI+y*PHI,center-x/PHI+y*PHI])
				var normal := (face[1]-face[0]).cross(face[2]-face[0]).normalized()
				g.lid(face,normal*i*j,color,i==j)

func _tunic(g: Geometry, coat: Color):
	var riding := _kind==RIDER
	g.part(0,.142,0,.243,.284,.17,coat,1.43,8)
	g.part(0,-.013,0,.364,.154,.288,coat,.78,8)
	if _kind==CHIEF: g.part(0,-.086,0,.368,.019,.294,GOLD,.97,8)
	g.part(0,.298,0,.23,.047,.2,RED,.88,8)
	g.part(0,.061,0,.316,.043,.251,RED if riding else IVORY,1,8)
	g.part(0,.061,.129,.065,.044,.019,GOLD)
	for s in [-1,1]:
		_oval(g,RED if _kind==0 else GOLD,Vector3(s*.152,.278,0),Vector3(.077,.037,.087))
		if riding or _kind==CHIEF:
			for i in 4:
				g.link(GOLD,Vector3(0,.112+i*.04,.112+i*.006),Vector3(s*(.083+i*.01),.132+i*.04,.094+i*.005),.009,.009,4)
		else:
			var crosspiece := Vector3(0,.175,.119)
			g.link(IVORY,Vector3(s*.126,.293,.089),crosspiece,.021,.021,4)
			g.link(IVORY,crosspiece,Vector3(-s*.089,.075,.104),.021,.021,4)
	if _kind in [0,GUARD]:
		g.part(0,.167,-.147,.282,.224,.112,LEATHER)
		g.link(Color("d4b992"),Vector3(-.173,.306,-.153),Vector3(.173,.306,-.153),.064,.064,8)
		for s in [-1,1]: g.part(s*.095,.221,-.173,.032,.279,.104,BOOT)
	elif _kind==RUNNER:
		g.part(0,.301,0,.249,.058,.215,IVORY,.93,8)
		g.link(IVORY,Vector3(0,.28,-.08),Vector3(-.088,.18,-.34),.043,.022,4)

func _headdress(g: Geometry):
	# The entire front is a single unmarked surface. All ornament is above the brim.
	g.part(0,.084,.013,.19,.168,.184,SKIN,1.17,10)
	_oval(g,HAIR,Vector3(0,.091,-.05),Vector3(.107,.103,.08))
	for side in [-1,1]:
		_oval(g,SKIN,Vector3(side*.103,.069,.004),Vector3(.019,.032,.023))
	if _kind==GUARD: g.part(0,.01,.04,.13,.099,.12,HAIR,1.5,9)
	if _kind==RUNNER:
		g.part(0,.18,0,.27,.112,.268,RED,.93,9,-.15)
		g.part(0,.262,-.043,.235,.093,.237,RED,.52,8,-.25)
		return
	var cap := IVORY if _kind==CHIEF else INK
	g.part(0,.157,.085,.21,.019,.157,cap,1,10,.12)
	g.part(0,.236,0,.245,.178,.232,cap,1.2,10)
	g.part(0,.305,0,.299,.03,.287,GOLD if _kind==CHIEF else RED,1,10)
	g.part(0,.326,0,.292,.012,.28,RED if _kind==RIDER else cap,1,10)
	g.part(0,.233,.127,.054,.054,.018,GOLD,1,4,.15,PI/4)
	if _kind in [GUARD,CHIEF]:
		var plume := IVORY if _kind==CHIEF else RED
		g.link(plume,Vector3(0,.32,.094),Vector3(0,.428,.03),.029,.05)
		_oval(g,plume,Vector3(0,.441,.017),Vector3(.063,.067,.073))
	else:
		_oval(g,RED,Vector3(0,.344,.085),Vector3(.042,.044,.042))

func _mount(g: Geometry, bones: PackedVector2Array):
	var coat := Color("984727")
	var lower := Color("452628")
	_oval(g,coat,Vector3(0,.02,0),Vector3(.277,.296,.711))
	_oval(g,coat,Vector3(0,.018,-.376),Vector3(.279,.316,.329))
	_oval(g,coat,Vector3(0,0,.371),Vector3(.256,.309,.32))
	g.part(0,.01,0,.598,.082,.582,LEATHER,.97,10,PI/2)
	_oval(g,RED,Vector3(0,.231,-.059),Vector3(.299,.107,.391))
	_oval(g,BOOT,Vector3(0,.281,-.045),Vector3(.244,.094,.324))
	for s in [-1,1]:
		g.part(s*.25,.135,-.061,.046,.316,.422,RED,1,4,0,s*.188)
		g.part(s*.279,-.009,-.061,.047,.042,.422,GOLD,1,4,0,s*.188)
		g.link(LEATHER,Vector3(s*.185,.269,.347),Vector3(s*.199,-.07,.536),.026,.026)
		g.link(LEATHER,Vector3(s*.199,-.07,.536),Vector3(0,-.076,.646),.027,.027)
	_oval(g,GOLD,Vector3(0,-.076,.65),Vector3(.061,.063,.029))
	g.link(LEATHER,Vector3(-.216,.304,-.325),Vector3(.216,.304,-.325),.086,.086)
	_bind(g,bones,_horse)
	# Keep the sides of the horse's head clear as well as its face.
	g.link(coat,Vector3(0,-.068,0),Vector3(0,.474,.235),.223,.127,10)
	g.link(HAIR,Vector3(0,.081,-.171),Vector3(0,.534,.159),.083,.059)
	var poll := Vector3(0,.539,.227)
	var tip := Vector3(0,.269,.641)
	var jaw := poll.lerp(tip,.3)
	g.link(coat,poll,jaw,.112,.143,8)
	g.link(coat,jaw,tip,.143,.089,8)
	g.link(HAIR,Vector3(0,.606,.217),Vector3(0,.582,.416),.059,.024)
	for s in [-1,1]:
		g.link(coat,Vector3(s*.075,.558,.295),Vector3(s*.102,.726,.321),.057,.008,5)
	_bind(g,bones,_neck)
	g.link(HAIR,Vector3.ZERO,Vector3(0,-.142,-.225),.043,.089)
	g.link(HAIR,Vector3(0,-.142,-.225),Vector3(0,-.336,-.521),.089,.049)
	g.link(HAIR,Vector3(0,-.336,-.521),Vector3(0,-.329,-.71),.054,.003)
	_bind(g,bones,_tail)
	for i in 4:
		var j := _legs+i*2
		var front := i<2
		_oval(g,coat,Vector3(0,-.082,0),Vector3(.136,.201 if front else .226,.129 if front else .169))
		g.link(coat,Vector3(0,-.128,0),Vector3(0,-.334,0),.097,.051)
		_oval(g,lower,Vector3(0,-.332,0),Vector3(.061,.066,.059))
		_bind(g,bones,j)
		g.link(lower,Vector3.ZERO,Vector3(0,-.243,0),.051,.034)
		g.link(IVORY,Vector3(0,-.221,0),Vector3(0,-.309,.019),.039,.044)
		g.part(0,-.321,.032,.128,.067,.098,BOOT,1.3,7,-.15)
		_bind(g,bones,j+1)
	for s in [-1,1]:
		g.link(INK,Vector3(s*.094,0,.017),Vector3(s*.261,-.183,.147),.089,.069)
		g.link(RED,Vector3(s*.152,.017,.024),Vector3(s*.306,-.179,.166),.013,.013)
		g.link(BOOT,Vector3(s*.261,-.172,.147),Vector3(s*.306,-.402,.051),.069,.046)
		g.part(s*.306,-.409,.093,.103,.066,.162,INK)
		g.part(s*.306,-.447,.122,.123,.019,.036,GOLD)
	_bind(g,bones,_body)

# Distance drives the gait. Holding both path and battle time freezes the pose.
func march(path: float, id: int, hp := 0.0, time := 0.0):
	if hp < _hp: _hit_time = time
	_hp = hp
	var hit := maxf(0.0, 1.0 - (time-_hit_time)/.18)
	_side = 1.0 if id%2 else -1.0
	set_bone_pose_rotation(_pivot,Quaternion(Vector3.BACK, _side*.087*hit))
	var phase := path * TAU / (2.39 if _kind==RIDER else .782*scale.y) + id*2.4
	var wave := sin(phase)
	if _kind==RIDER:
		_gallop(phase,wave,hit)
		_upload_pose()
		return
	var height := .39-.048*wave*wave
	set_bone_pose_position(_body,Vector3(0,height,0))
	set_bone_pose_rotation(_body,Quaternion.from_euler(Vector3(.115-.35*hit,wave*.12,wave*.042)))
	set_bone_pose_rotation(_head,Quaternion(Vector3.UP,sin(phase*.5)*.11))
	if _kind==CHIEF: set_bone_pose_rotation(_cape,Quaternion(Vector3.RIGHT,.49+.12*sin(phase-.61)))
	for i in 2:
		var s := i*2-1
		set_bone_pose_rotation(_arms+i,Quaternion(Vector3.RIGHT,s*wave*.68-.3*hit))
		var j := _legs+i*3
		var swing := maxf(0,s*cos(phase))
		var z := s*(.138*wave+.04*wave*wave*wave)
		set_bone_pose_position(j,Vector3(s*.079,height,0))
		var ankle := _stride(j,.187,.173,height-.032-.095*swing,z,1)
		set_bone_pose_rotation(j+2,Quaternion(Vector3.RIGHT,.27*swing-ankle))
	_upload_pose()

# Keep the contact shadow flat as the figure rolls and settles into the ground.
func fall(age: float) -> void:
	var roll := smoothstep(0,.45,age)
	var height := roll * (.239 if _kind==RIDER else .142) - maxf(0,age/.68-.65)
	set_bone_pose_rotation(_pivot,Quaternion(Vector3.BACK,_side*roll*PI*.5))
	set_bone_pose_position(_pivot,Vector3.UP*height)
	if _kind==RIDER:
		set_bone_pose_rotation(_neck,Quaternion(Vector3.RIGHT,.57*roll))
		set_bone_pose_rotation(_body,Quaternion(Vector3.RIGHT,.74*roll))
	else:
		for i in 2:
			set_bone_pose_rotation(_arms+i,Quaternion(Vector3.RIGHT,1.4*roll))
	_upload_pose()

func _gallop(phase: float, wave: float, hit: float):
	var bounce := .041*wave
	set_bone_pose_position(_horse,Vector3(0,.72+bounce,0))
	set_bone_pose_rotation(_neck,Quaternion(Vector3.RIGHT,.106*wave-.26*hit))
	set_bone_pose_rotation(_tail,Quaternion.from_euler(Vector3(-.35+.19*wave,.36*cos(phase*.5),0)))
	set_bone_pose_position(_body,Vector3(0,.328+.031*cos(phase),-.044))
	set_bone_pose_rotation(_body,Quaternion.from_euler(Vector3(.16-.127*wave-.35*hit,.063*cos(phase),0)))
	set_bone_pose_rotation(_head,Quaternion(Vector3.RIGHT,.046*wave))
	for i in 2:
		set_bone_pose_rotation(_arms+i,Quaternion(Vector3.RIGHT,.11*wave-.17*hit))
	for i in 4:
		var j := _legs+i*2
		var hip := get_bone_rest(j).origin
		hip.y = .697+bounce
		set_bone_pose_position(j,hip)
		# Each pair lands slightly out of phase, hind legs first.
		var t := phase+TAU*((.48 if i<2 else 0.0)+(.127 if i%2==0 else 0.0))
		var lift := .224*maxf(0,-sin(t))
		var reach := .381*cos(t)+(.026 if i<2 else -.023)
		_stride(j,.332,.321,hip.y-.039-lift,reach,1 if i<2 else -1)

# Solve a two-link leg to bring the foot to (down, forward) relative to the hip.
# The rear pair folds in the opposite direction. Return the pitch of the shin.
func _stride(j: int, a: float, b: float, down: float, forward: float, bend: int) -> float:
	var knee := bend*acos(clampf((down*down+forward*forward-a*a-b*b)/(2*a*b),-1,1))
	var hip := -atan2(forward,down)-atan2(b*sin(knee),a+b*cos(knee))
	set_bone_pose_rotation(j,Quaternion(Vector3.RIGHT,hip))
	set_bone_pose_rotation(j+1,Quaternion(Vector3.RIGHT,knee))
	return hip+knee
