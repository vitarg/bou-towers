extends RefCounted

## Fixed-step campaign simulation. Coordinates are map (x, z) in world units.
const Maps = preload("res://maps.gd")
const STEP := 1.0 / 60.0
const STAGE_COUNT := 6
const VILLAGE_HP := [20, 18, 16, 14, 12, 10]
const SLOW := 0
const FAR := 1
const AREA := 2
const HERO := 3
const HERO_RADIUS := 4.0
const COST := [[80, 100, 120], [100, 120, 140], [120, 140, 160]]
const RANGE := [[4.7, 5.1, 5.5], [6.4, 6.9, 7.4], [4.9, 5.3, 5.7]]
const POWER := [[11, 18, 27], [42, 75, 110], [29, 49, 74]]
const PERIOD := [[30, 25, 21], [88, 75, 62], [104, 93, 82]] # ticks
# Unit kinds in preview and spawn tables: walker, runner, heavy, mounted, boss.
const SPEED := [1.65, 2.85, 1.23, 2.38, 1.1]
const HEALTH := [72, 53, 162, 119, 1900]
const LEAK := [1, 1, 2, 2, 8]
const SLOW_TICKS := 96 # 1.6 seconds
const COOLDOWN := [24.0, 16.0]
const BOOST_TIME := 6.0
const LEYLA := 1
const IDRIS := 2
const HERO_UNLOCKS := [1, 2, 3]
const POST_TIME := 6.0
const MIST_TIME := 5.0
const MIST_RADIUS := 3.2
const CHIME_TIME := 6.0
const CHIME_RADIUS := 4.5
const BEACON_TIME := 5.0
const BEACON_RADIUS := 3.0

# Each group gives kind, route index, first second, count, interval in seconds.
const SUMMER := [
	[[0,0,0,6,2.1], [0,0,15,7,1.55], [0,0,29,6,1.8]],
	[[0,0,0,9,1.3], [1,0,13,7,1.3], [0,0,24,7,1.3], [1,0,33,5,1.1]],
	[[2,0,0,4,3.2], [0,0,3,7,1.4], [1,0,16,8,1.2], [2,0,25,5,2.5], [0,0,29,8,1.3]],
	[[3,0,0,6,2], [0,0,12,10,1.2], [2,0,14,5,2.6], [1,0,25,7,1.3], [3,0,33,6,1.9]],
	[[2,0,0,7,2], [1,0,2,9,1], [3,0,14,9,1.5], [0,0,21,10,1.1], [2,0,30,7,2.2], [1,0,33,8,1.2]],
	[[0,0,0,12,1], [2,0,0,7,2.2], [3,0,10,10,1.5], [1,0,16,14,1], [2,0,24,9,2], [0,0,30,12,1.1], [3,0,33,9,1.5]],
]

const AUTUMN := [
	[[0,0,0,8,1.8], [1,1,7,5,1.5], [0,1,15,7,1.8], [2,0,19,4,2.4], [3,1,30,6,1.9]],
	[[2,0,0,5,2.5], [1,1,3,7,1.3], [0,1,14,9,1.4], [3,0,16,6,1.8], [2,1,29,5,2.6], [1,0,30,7,1.5]],
	[[0,1,0,10,1.2], [3,0,1,7,1.7], [2,1,13,6,2.1], [1,0,13,11,1.25], [2,0,27,6,2.4], [3,1,28,8,1.8]],
	[[3,1,0,8,1.6], [2,0,0,7,2], [0,0,14,13,1.1], [0,1,14,13,1.1], [3,0,28,8,1.8], [1,1,27,12,1.3]],
	[[2,1,0,7,2.2], [2,0,0,8,2], [3,1,13,9,1.6], [0,0,16,11,1.1], [1,0,27,14,1.15], [2,1,26,8,2.3]],
	[[0,0,0,15,1], [3,1,0,9,1.6], [1,1,13,12,1.2], [2,0,9,12,2], [3,0,19,11,1.6], [2,1,26,9,2.2], [1,0,35,10,1.1]],
	[[2,0,0,11,2], [2,1,0,10,2], [1,0,5,12,1.15], [0,1,6,14,1], [3,0,18,14,1.7], [0,0,21,15,1.05], [3,1,22,14,1.6], [1,1,34,11,1]],
]

const WINTER := [
	[[2,0,0,5,2.4], [0,1,0,8,1.4], [1,0,12,8,1.4], [3,1,14,6,1.9], [0,0,27,9,1.4], [3,1,28,6,2.1]],
	[[3,1,0,8,1.5], [0,0,0,10,1.3], [2,0,13,7,2.1], [1,1,14,10,1.4], [3,0,27,8,1.7], [2,1,27,6,2.4]],
	[[2,1,0,7,2.1], [3,0,1,8,1.8], [3,1,13,10,1.5], [1,0,15,11,1.2], [0,1,26,14,1.1], [2,0,27,7,2.1]],
	[[0,0,0,13,1.1], [0,1,0,13,1.1], [2,0,13,8,1.9], [2,1,14,7,2.1], [3,0,22,11,1.7], [3,1,27,10,1.6]],
	[[2,1,0,8,2], [3,0,0,9,1.7], [1,1,6,13,1.1], [0,0,13,14,1.1], [3,1,19,14,1.6], [2,0,24,9,2.1], [0,1,29,13,1.05]],
	[[3,0,0,9,1.6], [2,1,0,8,2], [1,0,3,12,1.1], [2,0,13,12,1.95], [3,1,13,11,1.6], [1,1,21,14,1.1], [2,1,27,9,2], [3,0,27,11,1.6]],
	[[2,0,0,10,2], [2,1,0,10,2], [3,0,1,11,1.6], [3,1,1,11,1.6], [1,0,16,15,1.1], [1,1,17,14,1.1], [2,0,19,12,2], [2,1,20,12,2], [0,0,30,14,1], [0,1,30,14,1]],
	[[2,0,0,9,2.1], [2,1,0,9,2.1], [3,1,2,11,1.7], [1,0,4,15,1.1], [4,0,18,1,0], [0,1,19,13,1.1], [3,0,19,12,1.6], [2,1,26,10,2], [2,0,28,9,2.1], [3,1,31,9,1.7], [1,0,32,14,1.1]],
]

# Valley of Lights. Staggered flanks teach the junction, then converge in
# alternating bursts. A chief marches down each approach on the final wave.
const DUSK := [
	[[0,0,0,10,1.4], [1,1,7,9,1.2], [2,0,13,6,2.1], [3,1,20,7,1.6], [0,1,28,8,1.5], [1,0,33,8,1.1]],
	[[2,1,0,7,2.1], [0,0,2,11,1.2], [1,1,12,10,1.0], [3,0,15,8,1.6], [2,0,23,7,2.3], [3,1,29,8,1.75]],
	[[2,0,0,9,2.0], [3,1,0,9,1.6], [0,0,14,12,1.1], [1,1,17,12,1.0], [0,1,24,12,1.1], [3,0,31,9,1.5]],
	[[2,1,0,9,2.0], [2,0,1,9,2.0], [3,0,13,10,1.3], [1,1,15,14,1.1], [0,0,23,11,1.2], [0,1,23,11,1.2], [3,1,30,9,1.6]],
	[[3,0,0,10,1.3], [3,1,1,10,1.3], [0,1,6,12,1.1], [2,0,10,10,2.0], [1,0,17,15,.9], [2,1,20,10,2.0], [0,0,29,13,1.1], [1,1,30,14,1.0]],
	[[2,0,0,11,1.8], [0,1,0,14,1.1], [3,1,7,11,1.5], [1,0,14,15,1.0], [2,1,14,11,1.85], [3,0,19,12,1.4], [1,1,26,15,1.05], [0,0,30,13,1.0]],
	[[0,0,0,15,1], [0,1,0,15,1], [2,0,1,10,1.9], [2,1,1,10,1.9], [3,0,13,12,1.6], [3,1,13,12,1.6], [2,0,20,9,2.0], [2,1,20,9,2.0], [1,0,29,15,1], [1,1,29,15,1]],
	[[0,0,0,12,1.1], [2,1,0,8,2], [4,1,9,1,0], [3,0,10,10,1.6], [4,0,13,1,0], [2,0,14,11,1.9], [3,1,16,10,1.7], [2,1,19,10,1.9], [3,0,25,11,1.6], [1,1,27,17,1.0], [1,0,33,12,1]],
]

# Lake Kezenoy. Pressure switches shores each wave. On the last wave,
# the north chief has the longer route and starts well before the south chief.
const LAKE := [
	[[0,0,0,10,1.35], [1,1,7,8,1.5], [2,0,8,5,2.5], [3,0,18,6,2.1], [0,1,25,7,1.8], [1,0,33,9,1.25]],
	[[2,1,0,7,2.2], [3,0,1,7,2], [0,1,11,12,1.3], [1,1,18,12,1.1], [2,0,20,6,2.2], [3,1,30,9,1.6]],
	[[3,0,0,10,1.5], [2,0,3,9,2.0], [1,1,8,11,1.15], [0,0,14,14,1.1], [3,1,22,10,1.7], [2,0,23,9,2.0], [1,0,30,12,1]],
	[[0,1,0,13,1.1], [3,1,1,10,1.5], [2,0,6,9,2.1], [1,1,13,14,1], [0,0,19,12,1.2], [2,1,19,12,1.9], [3,1,28,12,1.45]],
	[[2,0,0,11,1.8], [0,0,0,15,1.1], [3,1,4,10,1.6], [1,0,10,16,1.1], [2,1,13,11,2], [3,0,19,14,1.4], [0,1,24,12,1.2], [1,0,30,14,1]],
	[[3,1,0,13,1.4], [2,1,0,12,1.9], [1,0,2,15,1.1], [0,1,10,16,1.05], [2,0,14,12,2], [3,1,18,14,1.5], [1,1,26,15,1.1], [0,0,29,14,1.05]],
	[[2,0,0,13,1.8], [3,0,0,13,1.35], [0,1,1,14,1.1], [1,0,5,16,1], [3,1,10,12,1.6], [0,0,14,15,1], [2,1,15,13,1.8], [2,0,20,12,1.8], [1,1,27,16,1], [3,0,28,12,1.3]],
	[[2,0,0,11,1.8], [3,1,0,14,1.4], [4,0,5,1,0], [0,1,6,15,1], [1,0,8,14,1.1], [2,1,13,12,1.9], [3,0,17,13,1.5], [0,0,20,15,1], [3,1,24,14,1.3], [4,1,32,1,0], [1,1,32,17,1], [2,1,33,10,1.8]],
]

# Golden Mills. Faster columns catch the other road's guards at the
# crossroads, then head down separate bends. The chiefs arrive together.
const MILLS := [
	[[0,0,0,8,1.7], [0,1,7,8,1.85], [2,0,10,5,2.4], [3,1,21,5,2.3], [1,0,28,8,1.55], [0,1,34,6,1.8]],
	[[2,1,0,6,2.3], [3,0,6,7,1.9], [0,1,11,10,1.45], [1,0,17,10,1.3], [2,0,22,6,2.4], [3,1,31,8,1.8]],
	[[3,0,0,8,1.9], [3,1,2,8,1.9], [2,0,7,7,2.2], [0,1,12,11,1.35], [1,0,20,11,1.2], [2,1,22,8,2.2], [0,0,31,10,1.35]],
	[[2,0,0,8,2], [2,1,3,8,2], [1,0,11,12,1.3], [1,1,15,12,1.3], [0,0,19,12,1.2], [3,1,22,10,1.6], [3,0,30,9,1.6]],
	[[0,1,0,14,1.1], [2,0,0,10,2], [3,1,7,12,1.5], [1,0,11,14,1.05], [2,1,16,11,1.9], [0,0,19,13,1.15], [3,0,27,12,1.4], [1,1,30,14,1]],
	[[2,0,0,11,1.9], [3,1,1,12,1.5], [0,1,2,14,1.05], [1,0,8,15,1.05], [2,1,13,12,2], [3,0,15,13,1.45], [0,0,23,14,1.1], [1,1,26,15,1.05], [3,1,31,9,1.5]],
	[[2,0,0,12,1.75], [2,1,1,12,1.75], [3,0,4,13,1.4], [3,1,5,13,1.4], [1,0,12,15,1], [1,1,13,15,1], [2,0,20,11,2], [2,1,21,11,2], [0,0,29,15,1.05], [0,1,30,15,1.05]],
	[[0,0,0,14,1.1], [2,1,0,10,1.85], [3,0,8,11,1.45], [1,1,10,14,1.1], [2,0,12,11,1.9], [3,1,17,12,1.5], [2,1,20,10,1.9], [0,0,23,14,1.05], [4,1,28,1,0], [4,0,30,1,0], [1,0,28,15,1.1], [3,1,29,11,1.45], [1,1,33,12,1.1]],
]

var map: Dictionary
var gold: int
var max_hp: int
var hp: int
var wave := 1
var wave_count: int
var state := "ready"
var paused := false
var time := 0.0
var kills := 0
var breaches := [0,0,0,0,0]
var enemies: Array[Dictionary] = []
var towers: Dictionary = {}
var events: Array[Dictionary] = []
var hero := Vector2.ZERO
var cooldowns := [0.0, 0.0]
var boost := 0.0
var on_trail := false
var hero_kind := 0
var posts := PackedVector2Array()
var post_anchor := Vector2.ZERO
var mist := Vector2.ZERO
var beacon := Vector2.ZERO

# Cooldowns are the only clocks for the support skills. Quantizing to the
# simulation step keeps the pulse cadence exact after a checkpoint reload.
var post_time: float:
	get: return _support_ticks(LEYLA, 0, POST_TIME) * STEP
var mist_time: float:
	get: return _support_ticks(LEYLA, 1, MIST_TIME) * STEP
var chime_time: float:
	get: return _support_ticks(IDRIS, 0, CHIME_TIME) * STEP
var beacon_time: float:
	get: return _support_ticks(IDRIS, 1, BEACON_TIME) * STEP

var _stage: int
var _waves: Array
var _lengths: Array[float] = []
var _spawn_queue: Array[Dictionary] = []
var _next_spawn := 0
var _wave_tick := 0
var _total_ticks := 0
var _hero_goal := Vector2.ZERO
var _hero_wait := 0

func _init(index: int, kind := 0) -> void:
	_stage = index
	map = Maps.get_map(index)
	gold = [260, 360, 480, 440, 460, 560][index]
	max_hp = VILLAGE_HP[index]
	hp = max_hp
	_waves = [SUMMER, AUTUMN, WINTER, DUSK, LAKE, MILLS][index]
	if _stage > 0:
		hero_kind = kind if kind in [LEYLA, IDRIS] else 0
		hero = [Vector2(9.8, 2.3), Vector2(-10.1, 2.0), Vector2(0, 1.45), Vector2(6.2, 1.9), Vector2(.25, .12)][index-1]
		_hero_goal = hero
	wave_count = _waves.size()
	for path: PackedVector2Array in map.paths:
		var length := 0.0
		for i in range(1, path.size()):
			length += path[i - 1].distance_to(path[i])
		_lengths.append(length)

static func hero_unlocked(kind: int, completed: int) -> bool:
	return kind >= 0 and kind < HERO_UNLOCKS.size() and completed >= HERO_UNLOCKS[kind]

static func cost(kind: int, level: int) -> int:
	return COST[kind][level - 1]

static func radius(kind: int, level: int) -> float:
	return RANGE[kind][level - 1]

func preview() -> Array:
	var counts := [0, 0, 0, 0, 0]
	for group in _waves[wave - 1]:
		counts[group[0]] += group[3]
	return counts

func wave_reward(number: int) -> int:
	return 100 + (12 + 2 * _stage) * number + 28 * _stage

func max_health(kind: int) -> int:
	var growth: float = [0.12, 0.11, 0.08, 0.13, 0.14, 0.11][_stage]
	var scale := 1.0 + _stage * 0.08 + (wave - 1) * growth
	return roundi(HEALTH[kind] * scale)

func remaining() -> int:
	return _spawn_queue.size() - _next_spawn + enemies.size()

# Split opponents by entrance. During battle this includes both approaching
# groups and live units, but never a unit that has already left the map.
func route_counts() -> Array:
	var result := []
	for path in map.paths:
		result.append([0, 0, 0, 0, 0])
	if state == "ready":
		for group in _waves[wave - 1]:
			result[group[1]][group[0]] += group[3]
	else:
		for i in range(_next_spawn, _spawn_queue.size()):
			var entry = _spawn_queue[i]
			result[entry.route][entry.kind] += 1
		for e in enemies:
			result[e.route][e.kind] += 1
	return result

static func _departure_tick(group: Array, member: int) -> int:
	return roundi((group[2]+member*group[4])*60.0)

# A row represents the first member still due from a scheduled group.
# Several groups can have the same kind or start on the same simulation tick.
func upcoming(route: int) -> Array:
	var result := []
	if not _playing(): return result
	var now := _wave_tick if state=="active" else 0
	for group in _waves[wave-1]:
		if group[1]!=route: continue
		for i in group[3]:
			var delta := _departure_tick(group,i)-now
			if delta>=0:
				result.append({"kind":group[0],"tick":delta,"count":group[3]-i})
				break
	result.sort_custom(func(a,b): return a.tick<b.tick)
	return result

func _playing() -> bool:
	return state == "ready" or state == "active"

func build(pad: int, kind: int) -> bool:
	if not _playing() or pad < 0 or pad >= map.pads.size() or towers.has(pad):
		return false
	if kind < 0 or kind >= COST.size():
		return false
	var price := cost(kind, 1)
	if price > gold:
		return false
	gold -= price
	towers[pad] = {"kind": kind, "level": 1, "spent": price, "wait": 0}
	return true

func upgrade(pad: int) -> bool:
	if not _playing() or not towers.has(pad):
		return false
	var tower: Dictionary = towers[pad]
	if tower.level >= 3:
		return false
	var price := cost(tower.kind, tower.level + 1)
	if gold < price:
		return false
	gold -= price
	tower.spent += price
	tower.level += 1
	return true

func refund(pad: int) -> int:
	if not towers.has(pad):
		return 0
	var amount: int = towers[pad].spent
	return amount if state == "ready" and wave == 1 else floori(amount * 0.75)

func sell(pad: int) -> bool:
	if not _playing() or not towers.has(pad):
		return false
	gold += refund(pad)
	towers.erase(pad)
	return true

func advice() -> String:
	if _stage==1 and wave==5:
		for tower in towers.values():
			if tower.kind==AREA: return ""
		return "junction"
	if wave==wave_count and _stage in [3,4,5]: return "twoChiefs"
	return ""

func greatest_threat() -> int:
	# Weighted by village damage. The heavier unit gets priority in a tie.
	var worst := -1
	var damage := 0
	for kind in breaches.size():
		var total: int = LEAK[kind] * breaches[kind]
		if total > 0 and total >= damage:
			worst = kind
			damage = total
	return worst

func start_wave() -> bool:
	if state != "ready" or paused:
		return false
	state = "active"
	breaches.fill(0)
	_spawn_queue.clear()
	_next_spawn = 0
	_wave_tick = 0
	for group in _waves[wave - 1]:
		for i in group[3]:
			_spawn_queue.append({
				"kind": group[0], "route": group[1],
				"tick": _departure_tick(group,i),
			})
	_spawn_queue.sort_custom(func(a, b): return a.tick < b.tick)
	return true

func _spawn(entry: Dictionary) -> void:
	var path: PackedVector2Array = map.paths[entry.route]
	var health := max_health(entry.kind)
	if entry.kind == 4:
		events.append({"type": "boss", "pos": path[0]})
	enemies.append({
		"id": wave * 1000 + _next_spawn, "kind": entry.kind,
		"route": entry.route, "segment": 1, "remaining": _lengths[entry.route],
		"pos": path[0], "dir": path[0].direction_to(path[1]),
		"hp": health, "max_hp": health, "slow": 0.0, "pace": 1.0,
		"slow_until": Vector3i.ZERO,
	})

func _advance(enemy: Dictionary, mist_active := false) -> bool:
	var path: PackedVector2Array = map.paths[enemy.route]
	var distance: float = SPEED[enemy.kind] * STEP
	var pace := 1.0
	if enemy.slow > 0.0:
		pace = enemy.pace
		enemy.slow = _decay(enemy.slow)
		if enemy.slow == 0.0:
			# The current step still gets the old effect.
			_select_slow(enemy, _wave_tick + 1)
	if mist_active and mist.distance_squared_to(enemy.pos) <= MIST_RADIUS * MIST_RADIUS:
		# Only the strongest effect applies. Roadblocks leave tower slow timers intact.
		pace = minf(pace, 0.8 if enemy.kind == 4 else 0.5)
	distance *= pace
	enemy.remaining -= distance
	var segment: int = enemy.segment
	var pos: Vector2 = enemy.pos
	while segment < path.size():
		var endpoint := path[segment]
		var left := pos.distance_to(endpoint)
		if left > distance:
			var dir: Vector2 = enemy.dir
			enemy.pos = pos + dir * distance
			return false
		distance -= left
		pos = endpoint
		segment += 1
		enemy.segment = segment
		if segment < path.size():
			enemy.dir = endpoint.direction_to(path[segment])
	enemy.pos = pos
	return true

# Stagger the two files on the road for the figures, markers and effects.
# Range checks and movement still use the centreline, including on bridges.
func figure_pos(enemy: Dictionary) -> Vector2:
	var side := 1.0 if enemy.id%2 else -1.0
	var offset := .19 if enemy.kind==3 else .31
	return enemy.pos + enemy.dir.orthogonal() * side * signf(map.village.x) * offset

# Check the flag's range separately for each member of a group.
func _damage(power: int, pos: Vector2) -> int:
	if hero_kind == IDRIS and beacon_time > 0.0 and beacon.distance_squared_to(pos) <= BEACON_RADIUS * BEACON_RADIUS:
		return roundi(power * 1.2)
	return power

# Prioritize the shortest distance left to the village across both paths.
func _pulse(origin: Vector2, kind: int, level: int) -> bool:
	var reach := HERO_RADIUS if kind == HERO else radius(kind, level)
	var radius_sq := reach * reach
	var target: Dictionary = {}
	for enemy in enemies:
		if origin.distance_squared_to(enemy.pos) <= radius_sq and enemy.hp > 0:
			if target.is_empty() or enemy.remaining < target.remaining:
				target = enemy
	if target.is_empty():
		return false
	events.append({"type": "pulse", "kind": kind, "from": origin, "to": figure_pos(target), "id": target.id})
	var power: int = 18 if kind == HERO else POWER[kind][level - 1]
	if kind == AREA:
		var center: Vector2 = target.pos
		var splash := 1.5 + level * 0.3
		for enemy in enemies:
			if center.distance_squared_to(enemy.pos) <= splash * splash:
				enemy.hp -= _damage(power, enemy.pos)
	else:
		target.hp -= _damage(power, target.pos)
		if kind == SLOW:
			var until: Vector3i = target.slow_until
			until[level - 1] = _wave_tick + SLOW_TICKS
			target.slow_until = until
			_select_slow(target, _wave_tick)
	return true

# Each tier refreshes only its own expiry. Recheck on a hit or expiry, so
# a weaker hit neither cancels nor extends the stronger effect.
static func _select_slow(enemy: Dictionary, tick: int) -> void:
	var until: Vector3i = enemy.slow_until
	for i in range(2, -1, -1):
		if until[i] > tick:
			enemy.slow = (until[i] - tick) * STEP
			enemy.pace = 0.8 if enemy.kind == 4 else 0.7 - 0.08 * (i + 1)
			return
	enemy.pace = 1.0
	enemy.slow_until = Vector3i.ZERO

func _tower_actions() -> void:
	# Towers in earshot of the bell share the 2, 1, 2, 1 cadence.
	var ticks := _support_ticks(IDRIS, 0, CHIME_TIME)
	var extra := ticks > 0 and ticks % 2 == 0
	for pad in towers:
		var tower: Dictionary = towers[pad]
		if tower.wait > 0:
			var fast := extra and hero.distance_squared_to(map.pads[pad]) <= CHIME_RADIUS * CHIME_RADIUS
			tower.wait = maxi(0, tower.wait - (2 if fast else 1))
		if tower.wait == 0 and _pulse(map.pads[pad], tower.kind, tower.level):
			tower.wait = PERIOD[tower.kind][tower.level - 1]

func move_hero(pos: Vector2) -> bool:
	if _stage == 0 or not _playing() or not pos.is_finite():
		return false
	_hero_goal = pos.clamp(Vector2(-16, -8), Vector2(16, 8))
	on_trail = false
	return true

func _support_ticks(kind: int, skill: int, duration: float) -> int:
	if hero_kind != kind: return 0
	return maxi(0, roundi((duration + cooldowns[skill] - COOLDOWN[skill]) / STEP))

func post_guards(center: Vector2) -> void:
	post_anchor = center
	# Near the edge turn one post inwards, keeping both distinct and on-map.
	var inward := Vector2(0, -1.6 if center.y > 0 else 1.6)
	var left := Vector2.LEFT * 1.6 if center.x >= -14.4 else inward
	var right := Vector2.RIGHT * 1.6 if center.x <= 14.4 else inward
	posts = PackedVector2Array([center + left, center + right])

func use_skill(i: int, pos: Vector2) -> bool:
	if _stage == 0 or state != "active" or paused:
		return false
	if i < 0 or i >= cooldowns.size() or cooldowns[i] > 0.0:
		return false
	if i == 0:
		if hero_kind == LEYLA: post_guards(hero)
		elif hero_kind == 0: boost = BOOST_TIME
		# Chime starts when its cooldown is set below.
	elif hero_kind == 0:
		if not move_hero(pos):
			return false
		on_trail = true
	else:
		if not pos.is_finite() or absf(pos.x) > 16 or absf(pos.y) > 8:
			return false
		if hero_kind == LEYLA: mist = pos
		else: beacon = pos
	cooldowns[i] = COOLDOWN[i]
	return true

# Timers follow battle time, so pauses and time spent shopping between waves
# cannot shorten cooldowns. Clamp the final step to avoid floating-point residue.
static func _decay(seconds: float) -> float:
	return 0.0 if seconds <= STEP + 1.0e-8 else seconds - STEP

func _hero_action() -> void:
	if not posts.is_empty():
		var ticks := _support_ticks(LEYLA, 0, POST_TIME)
		if ticks % 60 == 0:
			for post in posts:
				_pulse(post,HERO,1)
		if ticks <= 1:
			posts.clear()
			post_anchor = Vector2.ZERO
	_hero_wait = maxi(_hero_wait - (2 if boost > 0.0 else 1), 0)
	if _hero_wait == 0 and _pulse(hero, HERO, 1):
		_hero_wait = 32
	# Towers and the hero must both benefit on the flag's final tick.
	for i in cooldowns.size():
		cooldowns[i] = _decay(cooldowns[i])
	boost = _decay(boost)

func tick() -> void:
	if paused or not _playing():
		return
	if _stage > 0:
		var speed := 10.4 if state == "active" and boost > 0.0 else 5.2
		if on_trail: speed = 15.6
		hero = hero.move_toward(_hero_goal, speed * STEP)
		if hero == _hero_goal: on_trail = false
	if state != "active":
		return
	while _next_spawn < _spawn_queue.size() and _spawn_queue[_next_spawn].tick <= _wave_tick:
		_spawn(_spawn_queue[_next_spawn])
		_next_spawn += 1
	_wave_tick += 1
	_total_ticks += 1
	time = _total_ticks * STEP
	_tower_actions()
	var mist_active := hero_kind == LEYLA and mist_time > 0.0
	if _stage > 0:
		_hero_action()
	for i in range(enemies.size() - 1, -1, -1):
		var enemy := enemies[i]
		if enemy.hp <= 0:
			enemies.remove_at(i)
			kills += 1
			events.append({"type": "kill", "pos": figure_pos(enemy), "id": enemy.id})
		elif _advance(enemy,mist_active):
			enemies.remove_at(i)
			breaches[enemy.kind] += 1
			hp = maxi(0, hp - LEAK[enemy.kind])
			events.append({"type": "leak", "pos": enemy.pos})
			if hp == 0:
				state = "lost"
				return
	if enemies.is_empty() and _next_spawn == _spawn_queue.size():
		on_trail = false
		gold += wave_reward(wave)
		if wave == wave_count:
			state = "won"
		else:
			wave += 1
			state = "ready"
