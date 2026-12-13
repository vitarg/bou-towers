extends SceneTree

const Battle = preload("res://battle.gd")
const Checkpoint = preload("res://checkpoint.gd")
const Plans = preload("res://tests/battle_test.gd")
var failed := false

func _initialize() -> void:
	_skills()
	_mist()
	_compatibility()
	_checkpoint()
	_forest()
	if not failed: print("Leyla checks passed")
	quit(1 if failed else 0)

func check(ok: bool, label: String) -> void:
	if not ok:
		failed = true
		push_error(label)

func _skills() -> void:
	var b := Battle.new(1,Battle.LEYLA)
	var start := Vector2(-14,-5)
	var goal := Vector2(6,0)
	b.move_hero(start)
	for i in 380: b.tick()
	check(b.hero == start and not b.use_skill(0,start),"Preparation only moves the hero")
	b.start_wave()
	b.move_hero(goal)
	check(b.use_skill(0,start) and b.posts.size()==2 and b.post_time==6,"Two sentries")
	var fixed := b.posts.duplicate()
	check(not b.use_skill(1,Vector2(NAN,0)) and not b.use_skill(1,Vector2(17,0)),
		"Invalid roadblock position")
	check(b.cooldowns[1]==0 and b.use_skill(1,start) and b.mist_time==5,"Independent roadblock")
	check(not b.use_skill(0,start) and not b.use_skill(1,start),"No duplicate orders")
	b.tick()
	var origins := []
	for event in b.events:
		if event.type=="pulse": origins.append(event.from)
	check(origins.has(fixed[0]) and origins.has(fixed[1]),"Both sentries act")
	check(b.hero!=start and b._hero_goal==goal and b.boost==0,"Continue existing move")
	b.paused = true
	var times := [b.post_time,b.mist_time]
	for i in 60: b.tick()
	check([b.post_time,b.mist_time]==times,"Pause freezes both effects")
	b.paused = false
	for i in 299: b.tick()
	check(b.mist_time==0 and b.post_time==1 and b.posts==fixed,"Stationary post positions")
	for i in 60: b.tick()
	check(b.post_time==0 and b.posts.is_empty(),"Posts expire after six seconds")
	for i in 600: b.tick()
	check(b.use_skill(1,start) and not b.use_skill(0,start),"Roadblock recovers first")
	for i in 480: b.tick()
	check(b.use_skill(0,start),"Watch recovers after 24 seconds")

func _mist() -> void:
	var b := Battle.new(1,Battle.LEYLA)
	var entry: Vector2 = b.map.paths[0][0]
	b.start_wave()
	b.use_skill(1,entry)
	b.tick()
	var e := b.enemies[0]
	check(is_equal_approx(e.pos.distance_to(entry),Battle.STEP*Battle.SPEED[0]*.5),
		"Roadblock halves ordinary speed")
	for sample in [[0,.46,.46],[4,1.0,.8],[0,1.0,1.0]]:
		e.kind = sample[0]
		e.pace = sample[1]
		e.slow = 1.0 if e.pace<1 else 0.0
		if sample[2]==1.0: b.mist = Vector2.ZERO
		var distance: float = e.remaining
		b.tick()
		check(is_equal_approx(distance-e.remaining,Battle.STEP*Battle.SPEED[e.kind]*sample[2]),
			"Respect stronger slowing, chiefs and enemies outside the roadblock")

func _compatibility() -> void:
	check(Battle.new(0,Battle.LEYLA).hero_kind==0,"No hero in the gorge")
	var b := Battle.new(1,Battle.LEYLA)
	var data := Checkpoint.capture(b,1,b.hero)
	check(Checkpoint.restore(data,1).is_empty(),"Require forest completion for Leyla")
	check(not Checkpoint.restore(data,2).is_empty(),"Leyla unlocked")
	var legacy := Checkpoint.capture(Battle.new(1),1,b.hero)
	legacy.version = 1
	legacy.motion = legacy.motion.slice(0,7*8)
	legacy.checksum = Checkpoint._checksum(legacy)
	var old := Checkpoint.restore(legacy,1)
	check(not old.is_empty() and old.battle.hero_kind==0,"Legacy seven-field motion")
	for pair in [[7,2.0],[8,17.0],[10,INF],[4,2.0]]:
		var bad := data.duplicate(true)
		var values: PackedFloat64Array = bad.motion.to_float64_array()
		values[pair[0]]=pair[1]
		bad.motion=values.to_byte_array()
		bad.checksum=Checkpoint._checksum(bad)
		check(Checkpoint.restore(bad,2).is_empty(),"Reject invalid support state")

func _checkpoint() -> void:
	var b := Battle.new(1,Battle.LEYLA)
	b.build(8,0)
	b.build(5,1)
	b.build(7,2)
	b.move_hero(Vector2(7,3))
	b.start_wave()
	for tick in 7200:
		if b.remaining()==1 and b.cooldowns[0]==0:
			b.use_skill(0,b.hero)
			b.use_skill(1,Vector2(5.1,3.15))
		b.tick()
		b.events.clear()
		if b.state!="active": break
	check(b.wave==2 and b.post_time>0 and b.mist_time>0,"Finish wave with both skills live")
	b.move_hero(Vector2(-4,1))
	for i in 35: b.tick()
	var data := ConfigFile.new()
	data.set_value("game","checkpoint",Checkpoint.capture(b,1,b._hero_goal))
	var read := ConfigFile.new()
	check(read.parse(data.encode_to_text())==OK,"Checkpoint text")
	var loaded := Checkpoint.restore(read.get_value("game","checkpoint"),2)
	check(not loaded.is_empty(),"Restore support hero")
	if loaded.is_empty(): return
	var other: Battle = loaded.battle
	check(other.posts==b.posts and other.mist==b.mist and other.cooldowns==b.cooldowns,
		"Persist guard and roadblock positions and exact cooldowns while hero moves")
	b.start_wave()
	other.start_wave()
	for tick in 7200:
		b.tick()
		other.tick()
		if b.events!=other.events or b.hero!=other.hero or b.state!=other.state or b.posts!=other.posts:
			check(false,"Divergence at tick %d"%tick)
			return
		b.events.clear()
		other.events.clear()
		if b.state!="active": break
	check(b.state!="active" and b.hp==other.hp and b.time==other.time,"Identical outcome")

func _forest() -> void:
	var b := Battle.new(1,Battle.LEYLA)
	var n := 0
	b.move_hero(Vector2(7,3))
	for wave in b.wave_count:
		while n<Plans.FOREST.size():
			var item: Array = Plans.FOREST[n]
			var ok := b.build(item[0],item[1]) if item.size()==2 else b.upgrade(item[0])
			if not ok: break
			n += 1
		if not b.start_wave(): break
		for i in 7200:
			if b.cooldowns[0]==0: b.use_skill(0,b.hero)
			if b.cooldowns[1]==0: b.use_skill(1,Vector2(5.1,3.15))
			b.tick()
			b.events.clear()
			if b.state!="active": break
	print("Leyla · %s · HP %d/%d · %.1f s"%[b.state,b.hp,b.max_hp,b.time])
	check(b.state=="won" and b.hp>0 and n==Plans.FOREST.size(),"Complete forest with Leyla")
