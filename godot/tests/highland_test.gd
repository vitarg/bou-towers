extends SceneTree

const Battle = preload("res://battle.gd")

# Build with [pad, kind], upgrade with [pad]. Spend as much as possible before
# each wave, saving up for the next order if the balance is too low.
const JUNCTION := [
	[3,1],[6,2],[4,0],[5,0],[11,2], [3],[6],[4],[5],[11],
	[3],[6],[4],[5],[11], [2,1],[8,1],[2]
]
const FLANKS := [
	[3,2],[6,2],[4,1],[5,1], [3],[6],[4],[5], [3],[6],[4],[5],
	[11,0],[11],[11], [2,1],[8,1],[2]
]

var failed := false

func _initialize() -> void:
	_layout()
	_undefended()
	_play(JUNCTION, false)
	_play(FLANKS, true)
	if not failed:
		print("Valley of Lights checks passed")
	quit(1 if failed else 0)

func _check(ok: bool, message: String) -> void:
	if not ok:
		failed = true
		push_error(message)

func _layout() -> void:
	var b := Battle.new(3)
	var west: PackedVector2Array = b.map.paths[0]
	var east: PackedVector2Array = b.map.paths[1]
	_check(west[0].x < -15 and east[0].x > 15, "Two opposite entrances")
	_check(west[-1].distance_to(b.map.village) < 3, "Road leads to the village gate")
	var shared := 0
	while shared < mini(west.size(),east.size()) and west[-1-shared] == east[-1-shared]:
		shared += 1
	_check(shared >= 2 and west[-shared].distance_to(west[-1]) >= 5, "Shared finish")
	var pads: PackedVector2Array = b.map.pads
	for i in pads.size():
		for j in i:
			_check(pads[i].distance_to(pads[j]) > 2.4, "Overlapping pads")
		for path: PackedVector2Array in b.map.paths:
			for j in range(1, path.size()):
				var nearest := Geometry2D.get_closest_point_to_segment(pads[i], path[j-1], path[j])
				_check(pads[i].distance_to(nearest) > 1.90, "Pad %d blocks the road"%i)

func _undefended() -> void:
	var b := Battle.new(3)
	var initial := b.gold
	_check(b.start_wave(),"Start unguarded wave")
	for tick in 90*60:
		if b.state != "active": break
		b.tick()
		b.events.clear()
	_check(b.state == "lost" and b.hp == 0 and b.gold == initial, "Loss without building")

func _play(plan: Array, assist: bool) -> void:
	var b := Battle.new(3)
	var purchase := 0
	var chiefs := {}
	for wave in range(1, b.wave_count+1):
		while purchase < plan.size():
			var item: Array = plan[purchase]
			var ok := b.build(item[0],item[1]) if item.size()==2 else b.upgrade(item[0])
			if not ok: break
			purchase += 1
		var composition := b.route_counts()
		var count := 0
		for route in composition:
			var group := 0
			for n in route: group += n
			_check(group > 0, "Both sides attack on each wave")
			_check(route[4] == (1 if wave == b.wave_count else 0),"Final chief per side")
			count += group
		var before := b.kills
		var leaks := 0
		if not b.start_wave():
			_check(false,"Wave %d did not start"%wave)
			return
		if assist and wave == 1:
			_check(b.use_skill(1, Vector2(0,3.8)),"Jump to the southern bend")
		for tick in 120*60:
			if b.state != "active": break
			if assist and b.cooldowns[0] <= 0.0:
				_check(b.use_skill(0,b.hero),"Boost after cooldown")
			b.tick()
			if (wave == b.wave_count):
				for enemy in b.enemies:
					if enemy.kind == 4:
						chiefs[enemy.id] = enemy.route
			for event in b.events:
				if event.type=="leak": leaks += 1
			b.events.clear()
		_check(b.kills-before+leaks == count and b.remaining() == 0, "Wave forecast")
		if b.state != "ready": break
	print("Valley · skills=%s · %.1f s · HP %d/%d · kills %d"%[
		assist,b.time,b.hp,b.max_hp,b.kills])
	_check(purchase == plan.size(), "Full purchase plan")
	_check(b.state=="won" and b.hp>0 and b.wave==b.wave_count,"Survive final wave")
	_check(chiefs.size()==2 and chiefs.values().has(0) and chiefs.values().has(1),"Two chiefs")
	_check(b.time>=300 and b.time<=600, "Length of challenge at 1x")
