extends SceneTree

const Battle = preload("res://battle.gd")
const Checkpoint = preload("res://checkpoint.gd")
const Profile = preload("res://profile.gd")
const Plans = preload("res://tests/battle_test.gd")
var failed := false

func _initialize() -> void:
	_chime()
	_beacon()
	_final_tick()
	_unlocks()
	_checkpoint()
	_forest()
	if not failed:
		print("Idris checks passed")
	quit(1 if failed else 0)

func check(ok: bool, label: String) -> void:
	if not ok:
		failed = true
		push_error(label)

func _chime() -> void:
	var b := Battle.new(1, Battle.IDRIS)
	var edge: Vector2 = b.map.pads[8] + Vector2(4.5, 0)
	b.move_hero(edge)
	for i in 60: b.tick()
	check(b.hero == edge and not b.use_skill(0, edge), "No signals during preparation")
	check(b.build(8, Battle.FAR) and b.build(0, Battle.FAR), "Two distant towers")
	for t in b.towers.values(): t.wait = 88
	b.start_wave()
	check(b.use_skill(0, edge) and b.chime_time == 6 and b.boost == 0, "Start chime")
	check(not b.use_skill(0, edge) and b.cooldowns == [24.0, 0.0], "Independent cooldowns")
	for wait in [86, 85, 83, 82]:
		b.tick()
		check(b.towers[8].wait == wait, "Alternate 2 and 1 steps on the boundary")
	check(b.towers[0].wait == 84, "Unchanged cadence outside chime")
	b.move_hero(edge + Vector2.RIGHT)
	b.tick()
	check(b.towers[8].wait == 81, "Tower falls out of earshot as Idris moves")
	b.move_hero(edge)
	b.tick()
	b.tick()
	check(b.towers[8].wait == 78, "Movement does not restart the cadence")
	for i in 351: b.tick()
	b.towers[8].wait = 10
	for wait in [8, 7, 6]:
		b.tick()
		check(b.towers[8].wait == wait, "Chime ends after 360 steps")
	check(b.chime_time == 0.0 and b.cooldowns[0] > 0.0, "Chime expiry before cooldown")

func _beacon() -> void:
	var b := Battle.new(1, Battle.IDRIS)
	b.start_wave()
	for point in [Vector2(NAN, 1), Vector2(0, 8.1), Vector2(-16.1, 0)]:
		check(not b.use_skill(1, point), "Reject invalid flag position")
	var center := Vector2(-5, 1)
	var goal := Vector2(6, 3)
	b.move_hero(goal)
	check(b.use_skill(1, center) and b.beacon == center and b.beacon_time == 5, "Plant flag")
	check(b._hero_goal == goal and b.mist_time == 0 and b.posts.is_empty(), "Keep hero course")
	check(not b.use_skill(1, goal) and b.cooldowns == [0.0, 16.0], "No repeated signal")
	b.use_skill(0, b.hero)
	b.paused = true
	for i in 100: b.tick()
	check(b.chime_time == 6 and b.beacon_time == 5, "Pause freezes both effects")
	b.paused = false
	# Two adjacent units, only one inside. Invert priority to exercise both
	# directions of area spillover and all single-target sources.
	for i in 2:
		b._spawn({"kind":4, "route":0})
		b.enemies[i].pos = center + Vector2(3.0 + i * 0.1, 0)
		b.enemies[i].remaining = 10 + i
	var inside := b.enemies[0]
	var outside := b.enemies[1]
	for sample in [[Battle.SLOW,13], [Battle.FAR,50], [Battle.HERO,22]]:
		var before: int = inside.hp
		check(b._pulse(center, sample[0], 1) and before - inside.hp == sample[1], "Round boosted damage")
	for i in 2:
		outside.remaining = 11 - 2*i
		var hp := [inside.hp, outside.hp]
		check(b._pulse(center, Battle.AREA, 1), "Rockfall hit")
		check(hp[0] - inside.hp == 35 and hp[1] - outside.hp == 29, "Check each unit in the group")

func _final_tick() -> void:
	var b := Battle.new(1, Battle.IDRIS)
	b.start_wave()
	b.use_skill(1, Vector2(-8, -4))
	for i in 299: b.tick()
	var e := b.enemies[0]
	b.hero = e.pos
	b.move_hero(e.pos)
	b.tick()
	check(b.beacon_time == 0.0 and e.max_hp - e.hp == 22, "Hero benefits on tick 300")
	b._hero_wait = 0
	b.tick()
	check(e.max_hp - e.hp == 22 + 18, "No bonus on tick 301")

func _unlocks() -> void:
	for kind in 3:
		check(not Battle.hero_unlocked(kind, kind) and Battle.hero_unlocked(kind, kind+1), "Unlock thresholds")
	check(Battle.new(0, Battle.IDRIS).hero_kind == 0, "No hero in the gorge")
	for stage in range(1, Battle.STAGE_COUNT):
		check(Battle.new(stage, Battle.IDRIS).hero_kind == Battle.IDRIS, "Enable Idris on hero maps")
	for kind in [0, Battle.LEYLA, Battle.IDRIS]:
		var b := Battle.new(1, kind)
		var data := Checkpoint.capture(b, 1, b.hero)
		check(Checkpoint.restore(data, 2).is_empty() == (kind == Battle.IDRIS), "Guard locked checkpoints")
		data.version = 2
		data.checksum = Checkpoint._checksum(data)
		var old := Checkpoint.restore(data, 3)
		check(old.is_empty() == (kind == Battle.IDRIS), "Only legacy heroes in version 2")
		if not old.is_empty(): check(old.battle.hero_kind == kind, "Keep legacy hero")

func _checkpoint() -> void:
	var b := Battle.new(1, Battle.IDRIS)
	b.build(8, 0)
	b.build(5, 1)
	b.build(7, 2)
	b.move_hero(Vector2(7, 3))
	b.start_wave()
	for tick in 7200:
		if b.remaining() == 1 and b.cooldowns[0] == 0:
			b.use_skill(0, b.hero)
			b.use_skill(1, Vector2(5.1, 3.15))
		b.tick()
		b.events.clear()
		if b.state != "active": break
	check(b.wave == 2 and b.chime_time > 0 and b.beacon_time > 0, "Finish with both effects live")
	b.move_hero(Vector2(-4, 1))
	for i in 23: b.tick()
	var path := "user://idris-%d.cfg" % OS.get_process_id()
	var writer := Profile.new()
	writer.settings.hero = Battle.IDRIS
	check(writer.commit(path, 2) and Profile.read(path).hero == 0, "Locked profile choice")
	writer.settings.hero = Battle.IDRIS
	writer.slots[1] = Checkpoint.capture(b, 1, b._hero_goal)
	check(writer.commit(path, 3), "Save Idris and checkpoint")
	var prefs := Profile.read(path)
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	check(prefs.hero == Battle.IDRIS, "Load profile choice")
	var loaded := Checkpoint.restore(prefs.saves.get(1), prefs.completed)
	check(not loaded.is_empty(), "Read checkpoint from disk")
	if loaded.is_empty(): return
	var other: Battle = loaded.battle
	check(other.hero_kind == Battle.IDRIS and other.beacon == b.beacon and other.mist == Vector2.ZERO,
		"Keep flag separate from roadblock")
	check(other.cooldowns == b.cooldowns and b.chime_time == other.chime_time, "Exact chime phase")
	b.start_wave()
	other.start_wave()
	for tick in 7200:
		b.tick()
		other.tick()
		if b.events != other.events or b.hero != other.hero or b.state != other.state or b.towers != other.towers:
			check(false, "Divergence at tick %d" % tick)
			return
		b.events.clear()
		other.events.clear()
		if b.state != "active": break
	check(b.state != "active" and b.hp == other.hp and b.time == other.time, "Same next wave")

func _forest() -> void:
	var b := Battle.new(1, Battle.IDRIS)
	var n := 0
	b.move_hero(Vector2(7, 3))
	for wave in b.wave_count:
		while n < Plans.FOREST.size():
			var item: Array = Plans.FOREST[n]
			var ok := b.build(item[0], item[1]) if item.size() == 2 else b.upgrade(item[0])
			if not ok: break
			n += 1
		if not b.start_wave(): break
		for i in 7200:
			if b.cooldowns[0] == 0: b.use_skill(0, b.hero)
			if b.cooldowns[1] == 0: b.use_skill(1, Vector2(5.1, 3.15))
			b.tick()
			b.events.clear()
			if b.state != "active": break
	print("Idris · %s · HP %d/%d · %.1f s" % [b.state, b.hp, b.max_hp, b.time])
	check(b.state == "won" and b.hp > 0 and n == Plans.FOREST.size(), "Complete forest with Idris")
