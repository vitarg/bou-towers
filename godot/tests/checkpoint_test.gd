extends SceneTree

const Battle = preload("res://battle.gd")
const Checkpoint = preload("res://checkpoint.gd")
var failed := false

func _initialize():
	for index in Battle.STAGE_COUNT:
		_preparation(index)
	_continuation()
	_damage()
	if not failed: print("Checkpoint checks passed")
	quit(1 if failed else 0)

func check(ok: bool, label: String):
	if not ok:
		failed = true
		push_error(label)

func _roundtrip(b: Battle) -> Dictionary:
	var prefs := ConfigFile.new()
	prefs.set_value("game","checkpoint",Checkpoint.capture(b,b._stage,b._hero_goal))
	var read := ConfigFile.new()
	check(read.parse(prefs.encode_to_text()) == OK,"Read checkpoint from ConfigFile")
	return Checkpoint.restore(read.get_value("game","checkpoint",{}),b._stage)

func _preparation(index: int):
	var b := Battle.new(index)
	b.paused = true
	var pad: int = b.map.pads.size()-1
	check(b.build(pad,0) and b.upgrade(pad) and b.build(0,0),"Setup shop")
	if index > 0: b.move_hero(Vector2(15.123456, -4.789012))
	var result := _roundtrip(b)
	check(not result.is_empty(),"Initial wave snapshot %d"%index)
	if result.is_empty(): return
	var other: Battle = result.battle
	check(other.towers.keys()==[pad,0] and other.towers==b.towers,"Tower order and upgrades")
	check(other.gold==b.gold and other.refund(pad)==180,"Full initial refund")
	check(other.state=="ready" and not other.paused,"Resume to playable preparation")
	check(other._hero_goal==result.target and result.target==b._hero_goal,"Queued hero order")
	other.sell(pad)
	check(b.towers.has(pad),"No live references between sessions")
	check(Checkpoint.capture(b,index+1,b._hero_goal).is_empty(),"Reject mismatched map")
	for state in ["active","won","lost"]:
		b.state=state
		check(Checkpoint.capture(b,index,b._hero_goal).is_empty(),"Reject "+state)

func _continuation():
	var b := Battle.new(1)
	check(b.build(8,0) and b.build(5,1) and b.build(7,2),"Forest setup")
	b.move_hero(Vector2(7,3))
	b.start_wave()
	while b.state=="active" and b.time<120:
		if b.cooldowns[0]==0.0: b.use_skill(0,b.hero)
		if b.cooldowns[1]==0.0: b.use_skill(1,b.hero)
		b.tick()
		b.events.clear()
	check(b.wave==2 and b.hp>0 and b.cooldowns[1]>0.0,"Finish wave with active cooldown")
	check(b.upgrade(8) and b.sell(5),"Upgrade and sell after wave")
	b.move_hero(Vector2(-4.123456,2.345678))
	for step in 13: b.tick()
	var result := _roundtrip(b)
	check(not result.is_empty(),"Resume between waves")
	if result.is_empty(): return
	var other: Battle = result.battle
	check(b.hero==other.hero and b._hero_goal==other._hero_goal,"Mid-stride hero")
	check(b.cooldowns==other.cooldowns and b.boost==other.boost and b._hero_wait==other._hero_wait,
		"Exact timers")
	check(b.time==other.time and b.kills==other.kills and b.hp==other.hp,"Score and time")
	check(b.gold==other.gold and b.towers==other.towers and other.refund(8)==135,"Partial refund")
	check(b.start_wave() and other.start_wave(),"Start next wave")
	for tick in 7200:
		b.tick()
		other.tick()
		if b.events!=other.events or b.hero!=other.hero or b.state!=other.state:
			check(false,"Divergence at tick %d"%tick)
			return
		b.events.clear()
		other.events.clear()
		if b.state!="active": break
	check(b.state!="active" and b.hp==other.hp and b.gold==other.gold and b.time==other.time,
		"Identical outcome")

func _damage():
	var b := Battle.new(1)
	b.build(0,1)
	var valid := Checkpoint.capture(b,1,b.hero)
	for data in [null,12,"save",[],{},{"version":1}]:
		check(Checkpoint.restore(data,2).is_empty(),"Malformed data")
	check(Checkpoint.restore(valid,0).is_empty(),"Locked level")
	for field in valid:
		var data := valid.duplicate(true)
		data[field]=null
		check(Checkpoint.restore(data,2).is_empty(),"Wrong type "+field)
	var corrupt := valid.duplicate(true)
	corrupt.checksum="bad"
	check(Checkpoint.restore(corrupt,2).is_empty(),"Damaged checksum")
	for change in [{"version":-1},{"index":-1},{"index":999},{"wave":0},{"wave":999},
			{"hp":0},{"hp":99},{"kills":1},{"ticks":-1},{"hero_wait":99},
			{"gold":-1},{"gold":999999},{"towers":[[0,1,1,0],[0,2,1,0]]},
			{"towers":[[0,1,4,0]]},{"towers":[[-1,1,1,0]]},{"towers":[[1,9,1,0]]},
			{"towers":[[1,0,1,999]]},{"towers":[["1",0,1,0]]},
			{"motion":PackedByteArray()},{"motion":PackedFloat64Array([NAN,0,0,0,0,0,0]).to_byte_array()},
			{"motion":PackedFloat64Array([0,0,17,0,0,0,0]).to_byte_array()}]:
		var data := valid.duplicate(true)
		data.merge(change,true)
		data.checksum=Checkpoint._checksum(data)
		check(Checkpoint.restore(data,999).is_empty(),"Invalid "+str(change.keys()))
