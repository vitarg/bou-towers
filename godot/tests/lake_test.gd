extends SceneTree

const Battle = preload("res://battle.gd")
const HERO_GOAL := Vector2(5.2, 1.75)
# Secure the shared road, then extend the reach up both shores.
const PLAN := [
	[9,1],[10,2],[7,1],[8,2], [9],[10],[7],[8], [9],[10],[7],[8],
	[3,1],[3],[3], [11,1],[11],[11], [1,0],[1],
]
# Slow the approaches to the pass. No long-range towers or hero commands.
const SHORES := [
	[9,2],[10,0],[7,2],[9], [10],[7],[9],[10],[7],
	[1,0],[6,2],[3,0], [1],[6],[3], [1],[6],[3], [8,0],[8],[8],
]

var failed := false

func _initialize() -> void:
	_layout()
	_undefended()
	_play(PLAN, true)
	_play(SHORES, false)
	if not failed:
		print("Lake Kezenoy checks passed")
	quit(1 if failed else 0)

func _check(ok: bool, message: String) -> void:
	if not ok:
		failed = true
		push_error(message)

func _layout() -> void:
	var b := Battle.new(4)
	var north: PackedVector2Array = b.map.paths[0]
	var south: PackedVector2Array = b.map.paths[1]
	_check(north[0].y < -4 and south[0].y > 4, "Entrances on opposite shores")
	_check(north[-1].distance_to(b.map.village) < 3, "Road leads to the village gate")
	var shared := 0
	while shared < mini(north.size(), south.size()) and north[-shared-1] == south[-shared-1]:
		shared += 1
	_check(shared >= 2 and north[-shared] == HERO_GOAL, "Shared road begins at the pass")
	var length := 0.0
	for j in range(1, shared):
		length += north[-j].distance_to(north[-j-1])
	_check(length > 15.0, "Room for a defense on the shared road")
	var pads: PackedVector2Array = b.map.pads
	for i in pads.size():
		for j in i:
			_check(pads[i].distance_to(pads[j]) > 2.4, "Overlapping pads")
		for path: PackedVector2Array in b.map.paths:
			for j in range(1, path.size()):
				var nearest := Geometry2D.get_closest_point_to_segment(pads[i], path[j-1], path[j])
				_check(pads[i].distance_to(nearest) > 1.9, "Pad %d blocks the road" % i)

func _undefended() -> void:
	var b := Battle.new(4)
	var initial := b.gold
	_check(b.start_wave(), "Start unguarded wave")
	for tick in 90 * 60:
		if b.state != "active": break
		b.tick()
		b.events.clear()
	_check(b.state == "lost" and b.hp == 0 and b.gold == initial, "Loss without building")

func _play(plan: Array, assist: bool) -> void:
	var b := Battle.new(4)
	var n := 0
	var chiefs := {}
	for wave in range(1, b.wave_count + 1):
		while n < plan.size():
			var item: Array = plan[n]
			var ok := b.build(item[0],item[1]) if item.size() == 2 else b.upgrade(item[0])
			if not ok: break
			n += 1
		var forecast := b.route_counts()
		var count := [0,0]
		for side in 2:
			for number in forecast[side]: count[side] += number
			_check(forecast[side][4] == (1 if wave == b.wave_count else 0), "One final chief per shore")
		var lead := (wave - 1) % 2
		_check(count[lead] > count[1-lead] and count[1-lead] > 0, "Alternate pressure on wave %d" % wave)
		_check((b.advice() == "twoChiefs") == (wave == b.wave_count), "Chief warning")
		var before := b.kills
		var leaks := 0
		if not b.start_wave():
			_check(false, "Wave %d did not start" % wave)
			return
		if assist:
			_check(b.move_hero(HERO_GOAL), "Move to the pass")
		for tick in 120 * 60:
			if assist and tick % 60 == 0 and b.cooldowns[0] == 0.0:
				_check(b.use_skill(0,b.hero), "Boost when ready")
			b.tick()
			if wave == b.wave_count and chiefs.size() < 2:
				for unit in b.enemies:
					if unit.kind == 4 and not chiefs.has(unit.route):
						chiefs[unit.route] = tick
			for event in b.events:
				if event.type == "leak": leaks += 1
			b.events.clear()
			if b.state != "active": break
		_check(b.kills - before + leaks == count[0] + count[1] and b.remaining() == 0, "Wave forecast")
		if b.state != "ready": break
	print("Lake · boost=%s · %.1f s · HP %d/%d · wave %d · purchases %d · kills %d" % [
		assist, b.time, b.hp, b.max_hp, b.wave, n, b.kills])
	_check(n == plan.size(), "Full purchase plan")
	_check(b.state == "won" and b.wave == b.wave_count and b.hp > 0, "Survive both shores")
	_check(chiefs.size() == 2 and chiefs[1] - chiefs[0] >= 20 * 60, "Staggered chiefs")
	_check(b.time >= 300 and b.time <= 600, "Length at 1x")
