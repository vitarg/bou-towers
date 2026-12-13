extends SceneTree

## Offline difficulty probe. No orders from the winning playthroughs are used.
## Run from the project directory, e.g.
## godot --headless -s tools/balance.gd -- 0 2 0 4 cheap,spread,upgrade,flex idle
## Arguments: first sample, sample count, first map (0-based), number of maps,
## comma-separated plans or "all", comma-separated hero modes or "all".
## Defaults: 0 1 0 (all maps) all idle. Each JSON row describes one full game. The "map"
## field is 1-based. "bank" is gold after shopping, "hp" is HP after each wave.
## Sample 0 uses exact coverage. Later samples perturb pad ranking and rotate the
## starting tower. The results are sensitivity checks, not human win rates.

const Battle = preload("res://battle.gd")
const PLANS := {
	"cheap": [0], "spread": [0, 1, 2], "upgrade": [0, 1, 2],
	"frost_falcon": [0, 1], "falcon_thunder": [1, 2], "frost_thunder": [0, 2],
	"falcon": [1], "thunder": [2],
	"flex": [0, 1, 2], "bursts": [1, 2], "strong": [0, 1],
}
const MODES := ["idle", "position", "boost", "leyla", "idris"]


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	var first := int(args[0]) if args.size() > 0 else 0
	var count := int(args[1]) if args.size() > 1 else 1
	var start := int(args[2]) if args.size() > 2 else 0
	var size := int(args[3]) if args.size() > 3 else Battle.STAGE_COUNT - start
	var plans := PLANS.keys()
	var modes := ["idle"]
	if args.size() > 4 and args[4] != "all":
		plans = Array(args[4].split(","))
	if args.size() > 5:
		modes = MODES if args[5] == "all" else Array(args[5].split(","))
	if (args.size() > 6 or first < 0 or count <= 0 or start < 0 or size <= 0
			or start + size > Battle.STAGE_COUNT
			or plans.any(func(k): return k not in PLANS)
			or modes.any(func(k): return k not in MODES)):
		push_error("Expected: first count map_index map_count [plans|all] [modes|all]")
		quit(2)
		return

	var cases := 0
	for sample in range(first, first + count):
		for level in range(start, start + size):
			var ranking := rank_pads(Battle.Maps.get_map(level), sample)
			for plan in plans:
				for mode in modes:
					if level == 0 and mode != "idle":
						continue
					if not run(level, plan, mode, sample, ranking):
						quit(1)
						return
					cases += 1
	if cases == 0:
		push_error("Map 1 has no hero. Include idle or choose a map with a hero.")
	quit(0 if cases else 2)


func rank_pads(map: Dictionary, sample: int) -> Array:
	var rng := RandomNumberGenerator.new()
	rng.seed = 17359 + sample
	var scores := []
	var ranked := []
	for i in map.pads.size():
		var coverage := 0.0
		# A common bend on both routes gets credit for both directions.
		for road in map.paths:
			for j in range(1, road.size()):
				if map.pads[i].distance_to(road[j]) <= 5.0:
					coverage += road[j].distance_to(road[j - 1])
		scores.append(coverage * (1.0 if sample == 0 else rng.randf_range(0.68, 1.32)))
		ranked.append(i)
	ranked.sort_custom(func(i, j): return scores[i] > scores[j])
	return ranked


func buy(b, plan: String, cycle: Array, ranked: Array) -> void:
	# Spread players fill the board. Others improve each group of three first.
	# Flexible players try a cheaper build or upgrade when short of coins.
	var group := ranked.size() if plan in ["cheap", "spread"] else 3
	var flexible := plan in ["flex", "bursts", "strong"]
	for n in range(0, ranked.size(), group):
		var limit := mini(ranked.size(), n + group)
		for j in range(n, limit):
			if b.towers.has(ranked[j]):
				continue
			var kind = cycle[j % cycle.size()]
			if not b.build(ranked[j], kind):
				if not flexible or not b.build(ranked[j], cycle.min()):
					return
		for tier in [2, 3]:
			for j in range(n, limit):
				if b.towers[ranked[j]].level < tier and not b.upgrade(ranked[j]) and not flexible:
					return


func junction(b) -> Vector2:
	var a = b.map.paths[0]
	var c = b.map.paths[1]
	var length := 0
	while length < mini(a.size(), c.size()) and a[-1 - length] == c[-1 - length]:
		length += 1
	return a[-maxi(1, length)]


func run(level: int, plan: String, mode: String, sample: int, ranked: Array) -> bool:
	var b := Battle.new(level, {"leyla":Battle.LEYLA, "idris":Battle.IDRIS}.get(mode,0))
	var cycle: Array = PLANS[plan].duplicate()
	for j in sample % cycle.size():
		cycle.push_back(cycle.pop_front())
	var first := []
	var hp := []
	var bank := []
	var casts := 0
	# All non-idle modes walk to the same point. Only skill usage differs.
	var goal := junction(b) if mode != "idle" else Vector2.ZERO
	if mode != "idle":
		b.move_hero(goal)
	for wave in b.wave_count:
		buy(b, plan, cycle, ranked)
		if wave == 0:
			first = b.towers.keys()
		bank.append(b.gold)
		if not b.start_wave():
			break
		for tick in 60 * 120:
			if mode in ["boost", "leyla", "idris"] and tick % 60 == 0:
				for enemy in b.enemies:
					if enemy.pos.distance_to(b.hero) <= 4:
						if b.use_skill(0, b.hero):
							casts += 1
						if mode in ["leyla","idris"] and b.use_skill(1, goal):
							casts += 1
						break
			b.tick()
			b.events.clear()
			if b.state != "active":
				break
		hp.append(b.hp)
		if b.state != "ready":
			break
	if b.state not in ["won", "lost"]:
		push_error("Unfinished wave %d on map %d, plan %s" % [b.wave, level + 1, plan])
		return false
	print(JSON.stringify({
		"map": level + 1, "sample": sample, "plan": plan, "mode": mode,
		"state": b.state, "wave": b.wave, "time": snappedf(b.time, 0.1),
		"opening": first, "cycle": cycle, "hp": hp, "bank": bank, "casts": casts,
	}))
	return true
