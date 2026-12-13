extends SceneTree

const Battle = preload("res://battle.gd")
const HERO_GOAL := Vector2.ZERO
# Support the crossing with long-range towers and a second line near the bend.
const PLAN := [
	[13,1],[4,2],[7,1],[13],[7], [4],[13],[7],[4],
	[3,2],[12,1],[5,2], [3],[12],[5], [3],[12],[5],
	[6,1],[6],[6],[9,2],
]
# Instead, start with five towers and slow both roads without hero orders.
const BENDS := [
	[13,1],[4,0],[7,2],[9,1],[3,1], [4],[7],[13],[9],[3],
	[4],[7],[13],[9],[3], [12,1],[5,0],[6,1],
	[12],[5],[6], [12],[5],[6],
]

var failed := false

func _initialize() -> void:
	_layout()
	_undefended()
	_play(PLAN, true)
	_play(BENDS, false)
	if not failed:
		print("Golden Mills checks passed")
	quit(1 if failed else 0)

func _check(ok: bool, message: String) -> void:
	if not ok:
		failed = true
		push_error(message)

func _layout() -> void:
	var b := Battle.new(5)
	var north: PackedVector2Array = b.map.paths[0]
	var south: PackedVector2Array = b.map.paths[1]
	var mill := Rect2(-14.9, -2.6, 5.5, 5.2)
	_check(north[0].y < -4 and south[0].y > 4, "One approach per bridge")
	_check(north[-1].distance_to(b.map.village) < 3, "Road leads to the village gate")
	var shared := 0
	while shared < mini(north.size(), south.size()) and north[-shared-1] == south[-shared-1]:
		shared += 1
	var length := 0.0
	for j in range(1, shared):
		length += north[-j].distance_to(north[-j-1])
	_check(length > 5 and length < 11, "Short shared bend")
	for side in 2:
		var path: PackedVector2Array = b.map.paths[side]
		var cross := path.find(Vector2.ZERO)
		_check(cross > 0 and cross < path.size()-shared-1, "Cross before the merge")
		_check(path[cross-1].y * path[cross+1].y < 0, "Stay on course through the crossroads")
		for p in path:
			_check(not mill.grow(.9).has_point(p), "Keep the mill clear")
			if p.x < -10:
				_check(absf(p.y - path[0].y) < .25, "Cross the river on a straight bridge")
	var pads: PackedVector2Array = b.map.pads
	for i in pads.size():
		_check(not mill.grow(1.2).has_point(pads[i]), "No pad inside the mill")
		for j in i:
			_check(pads[i].distance_to(pads[j]) > 2.4, "Overlapping pads")
		for path: PackedVector2Array in b.map.paths:
			for j in range(1, path.size()):
				var nearest := Geometry2D.get_closest_point_to_segment(pads[i], path[j-1], path[j])
				_check(pads[i].distance_to(nearest) > 1.9, "Pad %d blocks the road" % i)

func _undefended() -> void:
	var b := Battle.new(5)
	var initial := b.gold
	var crossed := [false, false]
	_check(b.start_wave(), "Start unguarded wave")
	for tick in 90 * 60:
		if b.state != "active": break
		b.tick()
		if not crossed[0] or not crossed[1]:
			for unit in b.enemies:
				if unit.pos.x > 2.0 and unit.pos.x < 4.0:
					crossed[unit.route] = unit.pos.y > 1.0 if unit.route == 0 else unit.pos.y < -1.0
		b.events.clear()
	_check(crossed[0] and crossed[1], "Units continue on opposite sides")
	_check(b.state == "lost" and b.hp == 0 and b.gold == initial, "Loss without building")

func _play(plan: Array, assist: bool) -> void:
	var b := Battle.new(5)
	var n := 0
	for wave in range(1, b.wave_count + 1):
		while n < plan.size():
			var item: Array = plan[n]
			var ok := b.build(item[0],item[1]) if item.size() == 2 else b.upgrade(item[0])
			if not ok: break
			n += 1
		var forecast := b.route_counts()
		var count := 0
		for side in forecast:
			for number in side: count += number
			_check(side[4] == (1 if wave == b.wave_count else 0), "One final chief per road")
		_check((b.advice() == "twoChiefs") == (wave == b.wave_count), "Chief warning")
		var before := b.kills
		var leaks := 0
		var chiefs := 0
		if not b.start_wave():
			_check(false, "Start wave %d" % wave)
			return
		if assist and wave == 1:
			_check(b.use_skill(1, HERO_GOAL), "Jump to the crossroads")
		# Like the HUD replay, check boost once per simulated second.
		var elapsed := 0.0
		for second in 120:
			if assist and b.cooldowns[0] == 0.0:
				_check(b.use_skill(0,b.hero), "Boost when ready")
			elapsed += 1.0
			while elapsed >= Battle.STEP and b.state == "active":
				b.tick()
				elapsed -= Battle.STEP
				for event in b.events:
					if event.type == "leak": leaks += 1
					if event.type == "boss": chiefs += 1
				b.events.clear()
			if b.state != "active": break
		_check(chiefs == (2 if wave == b.wave_count else 0), "Both chiefs arrive")
		_check(b.kills - before + leaks == count and b.remaining() == 0, "Wave forecast")
		if b.state != "ready": break
	print("Mills · boost=%s · %.1f s · HP %d/%d · wave %d · purchases %d · kills %d" % [
		assist, b.time, b.hp, b.max_hp, b.wave, n, b.kills])
	_check(n == plan.size(), "Full purchase plan")
	_check(b.state == "won" and b.wave == b.wave_count and b.hp > 0, "Survive both roads")
	_check(b.time >= 300 and b.time <= 600, "Length at 1x")
