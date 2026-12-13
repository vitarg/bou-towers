extends SceneTree

const Battle = preload("res://battle.gd")
var failed := false

func _initialize() -> void:
	for order in [[0, 1], [1, 0]]:
		_simultaneous(order)
	_staggered(false, false)
	_staggered(false, true)
	_staggered(true, false)
	_staggered(true, true)
	if not failed:
		print("Outpost checks passed")
	quit(1 if failed else 0)

func _check(ok: bool, label: String) -> void:
	if not ok:
		failed = true
		push_error(label)

func _setup() -> Battle:
	# The first unit is in range of both west pads at 4.2 seconds.
	var b := Battle.new(3, Battle.LEYLA)
	_check(b.start_wave(), "Start in the valley")
	for i in 252:
		b.tick()
	b.events.clear()
	return b

func _build(b: Battle, pad: int, tier: int) -> void:
	_check(b.build(pad, Battle.SLOW), "Build Outpost")
	for i in range(1, tier):
		_check(b.upgrade(pad), "Upgrade Outpost")

func _step(b: Battle, e: Dictionary, pace: float) -> void:
	var before: float = e.remaining
	b.tick()
	var distance: float = Battle.SPEED[e.kind] * Battle.STEP * pace
	_check(is_equal_approx(before - e.remaining, distance), "Pace %.2f on tick %d" % [pace, b._wave_tick])

func _simultaneous(order: Array) -> void:
	var b := _setup()
	var e := b.enemies[0]
	var hp: int = e.hp
	b.paused = true
	for pad in order:
		_build(b, pad, 3 if pad == 0 else 1)
	b.paused = false
	_step(b, e, 0.46)
	_check(e.hp == hp - 27 - 11, "Both towers hit the same unit")
	for pad in order:
		_check(b.sell(pad), "Prevent further hits")
	for i in 95:
		_step(b, e, 0.46)
	_step(b, e, 1.0)

func _staggered(chief: bool, mist: bool) -> void:
	var b := _setup()
	var e := b.enemies[0]
	if chief:
		e.kind = 4
	if mist:
		_check(b.use_skill(1, e.pos), "Place a roadblock in Outpost range")
	# Individual hits on ticks 0, 12 and 24. Each lasts exactly 96 ticks.
	for tick in 121:
		if tick in [0, 12, 24]:
			_build(b, 0, 3 - int(tick / 12))
		var pace := 0.46 if tick < 96 else (0.54 if tick < 108 else 0.62)
		if chief: pace = 0.8
		if tick == 120: pace = 1.0
		if mist: pace = minf(pace, 0.8 if chief else 0.5)
		_step(b, e, pace)
		if tick in [0, 12, 24]:
			_check(b.sell(0), "Isolate one pulse per tier")
		if tick == 40:
			b.paused = true
			for i in 120: b.tick()
			b.paused = false
	_check(e.slow == 0.0, "Outpost slowdown expires independently of the roadblock")
