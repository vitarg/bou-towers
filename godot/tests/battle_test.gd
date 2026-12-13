extends SceneTree

# godot --headless --path godot --script res://tests/battle_test.gd
const Battle = preload("res://battle.gd")

# Buy in order before each wave. A subsequent visit to a pad upgrades its tower.
const GORGE_A := [[2,0],[5,1],[0,0],[2],[5],[1,2],[5],[2]]
const GORGE_B := [[0,1],[7,2],[4,1],[1,1],[7],[4],[6,1],[0]]

const FOREST := [[8,0],[5,1],[7,2],[8],[5],[7],[5],[7],[8],[2,1],[2]]
const PASS := [[4,1],[10,2],[5,1],[4],[10],[5],[4],[10],[5],[2,1],[2],[2],[8,1],[8],[8],[7,1]]

var _failed := false

func _initialize() -> void:
	var probe := Battle.new(1)
	probe.wave = 5
	_check(probe.advice()=="junction","Forest advice without Rockfall")
	probe.build(4,Battle.AREA)
	_check(probe.advice()=="","Hide redundant tip")
	probe.breaches=[4,0,3,0,0]
	_check(probe.greatest_threat()==2,"Rank by damage")
	probe.start_wave()
	_check(probe.greatest_threat()==-1,"Clear breaches at wave start")
	_shop_and_pause()
	_defeat(0)
	_play(0, GORGE_A)
	_play(0, GORGE_B)
	_hero_skills()
	_play(1, FOREST, Vector2(7, 3))
	_defeat(2)
	_play(2, PASS, Vector2(-7.3, 3.8))
	if not _failed:
		print("Battle checks passed")
	quit(1 if _failed else 0)

func _check(ok: bool, message: String) -> void:
	if not ok:
		_failed = true
		push_error(message)

func _shop_and_pause() -> void:
	var b := Battle.new(0)
	var initial := b.gold
	_check(not b.build(-1, 0) and not b.build(0, 3), "Invalid purchases rejected")
	_check(b.build(2, 0) and b.upgrade(2), "Build and upgrade")
	var spent := Battle.cost(0, 1) + Battle.cost(0, 2)
	_check(b.refund(2) == spent and b.sell(2) and b.gold == initial, "Full initial refund")
	_check(b.start_wave() and not b.start_wave(), "No double start")
	b.tick()
	var position: Vector2 = b.enemies[0].pos
	var frozen := b.time
	b.paused = true
	_check(b.build(0, 0) and not b.build(0, 1) and b.upgrade(0), "Shop during pause")
	_check(b.gold == initial - spent, "Deduct each purchase once")
	_check(not b.upgrade(0) and b.gold == initial - spent, "Insufficient coins")
	for i in 120:
		b.tick()
	_check(b.time == frozen and b.enemies[0].pos == position, "Pause freezes simulation")
	var partial := floori(spent * 0.75)
	_check(b.refund(0) == partial, "Partial refund during wave")
	b.paused = false
	_finish_wave(b)
	_check(b.state == "ready" and b.wave == 2 and b.gold > initial - spent, "Wave reward")
	var gold := b.gold
	_check(b.refund(0) == partial and b.sell(0) and not b.sell(0), "Sell once between waves")
	_check(b.gold == gold + partial, "Partial refund includes upgrade")
	b.tick()
	_check(b.state == "ready" and b.gold == gold + partial, "No automatic start or double reward")

func _finish_wave(b: Battle, assist := false) -> void:
	var limit := b.time + 120.0
	var final_wave := b.wave == b.wave_count
	var expected := 0
	var expected_bosses: int = b.preview()[4]
	for count in b.preview():
		expected += count
	var before := b.kills
	var routes := b.route_counts()
	var totals := b.preview()
	for kind in totals.size():
		var count := 0
		for row in routes: count += row[kind]
		_check(totals[kind] == count, "Forecast totals by route")
	var initial_gold := b.gold
	var award := b.wave_reward(b.wave)
	var leaks := 0
	var bosses := {}
	while b.state == "active" and b.time < limit:
		if assist and b.cooldowns[0] == 0.0:
			b.use_skill(0, b.hero)
		b.tick()
		for event in b.events:
			if event.type == "leak":
				leaks += 1
		if b.state=="active" and b._wave_tick % 120 == 1:
			var count := 0
			for row in b.route_counts():
				for number in row: count += number
			_check(count == expected - (b.kills - before) - leaks, "Live forecast includes reinforcements")
			_check(count == b.remaining(), "Correct remaining count")
			for unit in b.enemies:
				_check(unit.max_hp==b.max_health(unit.kind),"Correct unit health")
		if final_wave:
			for enemy in b.enemies:
				if enemy.kind == 4:
					bosses[enemy.id] = true
		b.events.clear()
	_check(b.state != "active", "Wave timeout")
	if b.state != "lost":
		_check(b.gold-initial_gold==award, "Forecast reward paid once")
		_check(b.kills - before + leaks == expected, "Wave preview matches actual count")
		_check(bosses.size() == expected_bosses,
				"Boss reached play only on the last wave of the campaign")

func _hero_skills() -> void:
	var first := Battle.new(0)
	first.start_wave()
	_check(not first.move_hero(Vector2.ZERO) and not first.use_skill(0, Vector2.ZERO)
			and not first.use_skill(1, Vector2.ZERO), "Hero locked on first map")
	var b := Battle.new(1)
	var initial := b.gold
	_check(b.build(0, 0) and b.upgrade(0) and b.upgrade(0) and not b.upgrade(0), "Level cap")
	_check(b.sell(0) and b.gold == initial, "Both upgrades refunded")
	var unboosted := Battle.new(1)
	var start := b.hero
	var goal := start + Vector2.LEFT * 3.0
	_check(b.move_hero(goal) and unboosted.move_hero(goal), "Choose destination")
	b.start_wave()
	unboosted.start_wave()
	_check(b.use_skill(0, start) and b.cooldowns[1] == 0.0, "Boost only")
	b.tick()
	unboosted.tick()
	_check(b.hero.distance_to(start) > 1.9 * unboosted.hero.distance_to(start),
			"Boost doubles movement speed")
	var trail: Vector2 = b.map.paths[0][0]
	var departure := b.hero
	var remaining: float = b.cooldowns[0]
	_check(b.use_skill(1, trail) and b.hero == departure and b.cooldowns[0] == remaining,
			"Trail starts at the current position and preserves the boost")
	_check(unboosted.use_skill(1, trail) and unboosted.cooldowns[0] == 0.0,
			"Trail without boost")
	_check(not b.use_skill(0, trail) and not b.use_skill(1, goal), "Independent lockouts")
	b.paused = true
	for i in 60:
		b.tick()
	_check(b.hero == departure and b.cooldowns[0] == remaining and b.cooldowns[1] == Battle.COOLDOWN[1],
			"Pause freezes travel and cooldowns")
	b.paused = false
	for i in 150:
		b.tick()
		unboosted.tick()
		if i == 0:
			_check(b.hero.is_equal_approx(departure.move_toward(trail,15.6 * Battle.STEP)),
					"Trail moves one step toward the chosen spot")
	_check(b.kills == 1 and unboosted.kills == 0, "Boost accelerates automatic actions")
	_check(b.hero == trail and unboosted.hero == trail and not b.on_trail, "Arrive and stop running")
	for i in 810:
		b.tick()
	_check(b.boost == 0.0 and b.cooldowns[0] > 0.0 and b.use_skill(1, goal),
			"Trail recovers independently")
	_check(b.move_hero(start) and not b.on_trail, "A new order cancels the run")
	for i in 480:
		b.tick()
	_check(b.cooldowns[1] > 0.0 and b.use_skill(0, goal), "Boost recovers independently")

func _defeat(index: int) -> void:
	var b := Battle.new(index)
	var fresh := Battle.new(index)
	var before := b.gold
	while b.state == "ready":
		before = b.gold
		if not b.start_wave():
			break
		_finish_wave(b)
	_check(b.state == "lost" and b.hp == 0 and b.gold == before, "No reward for defeat")
	_check(not b.build(0, 0) and not b.start_wave(), "Defeat is final")
	b = Battle.new(index)
	_check(b.state == "ready" and b.wave == 1 and b.time == 0 and b.gold == fresh.gold
			and b.hp == fresh.hp and b.towers.is_empty() and b.enemies.is_empty(), "Restart")

func _play(index: int, plan: Array, goal := Vector2.ZERO) -> void:
	var b := Battle.new(index)
	var purchase := 0
	var last_wave := 0
	var bosses := 0
	while b.state == "ready":
		last_wave = b.wave
		bosses += b.preview()[4]
		while purchase < plan.size():
			var item: Array = plan[purchase]
			var ok := b.build(item[0], item[1]) if item.size() == 2 else b.upgrade(item[0])
			if not ok:
				break
			purchase += 1
		if not b.start_wave():
			break
		if index > 0:
			b.move_hero(goal)
		_finish_wave(b, index > 0)
	print("Level %d, pads %s, %s in %.1f s, HP %d/%d, kills %d" % [
		index + 1, b.towers.keys(), b.state, b.time, b.hp, b.max_hp, b.kills])
	_check(purchase == plan.size(), "All planned purchases made")
	_check(last_wave == b.wave_count and b.state == "won" and b.hp > 0
			and b.enemies.is_empty(), "Victory after surviving last wave")
	_check(bosses == (1 if index == 2 else 0), "Boss appears once on the final map")
	_check(b.time >= 300.0 and b.time <= 600.0, "Level duration at normal speed")
	_check(not b.start_wave() and not b.sell(plan[0][0]), "Victory is final")
