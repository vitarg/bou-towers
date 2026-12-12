extends SceneTree

# godot --headless --path godot --script res://tests/battle_test.gd
const Battle = preload("res://battle.gd")

# Buy in order before each wave. A subsequent visit to a pad upgrades its tower.
const GORGE_A := [[2,0],[5,1],[0,0],[2],[5],[1,2],[5],[2]]
const GORGE_B := [[0,1],[7,2],[4,1],[1,1],[7],[4],[6,1],[0]]

var _failed := false

func _initialize() -> void:
	_shop_and_pause()
	_defeat(0)
	_play(0, GORGE_A)
	_play(0, GORGE_B)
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

func _finish_wave(b: Battle) -> void:
	var limit := b.time + 120.0
	while b.state == "active" and b.time < limit:
		b.tick()
		b.events.clear()
	_check(b.state != "active", "Wave timeout")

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

func _play(index: int, plan: Array) -> void:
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
		_finish_wave(b)
	print("Level %d, pads %s, %s in %.1f s, HP %d/%d, kills %d" % [
		index + 1, b.towers.keys(), b.state, b.time, b.hp, b.max_hp, b.kills])
	_check(purchase == plan.size(), "All planned purchases made")
	_check(last_wave == b.wave_count and b.state == "won" and b.hp > 0
			and b.enemies.is_empty(), "Victory after surviving last wave")
	_check(bosses == (1 if index == 2 else 0), "Boss appears once on the final map")
	_check(b.time >= 300.0 and b.time <= 600.0, "Level duration at normal speed")
	_check(not b.start_wave() and not b.sell(0), "Victory is final")
