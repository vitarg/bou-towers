extends SceneTree

const Battle = preload("res://battle.gd")

func demo():
	var b = Battle.new(0)
	b.wave_count = 1
	b.hp = 5
	b.max_hp = 5
	return b

func run_wave(with_towers:bool):
	var b = demo()
	if with_towers:
		for i in [0, 2, 5]:
			b.build(i, 0)
	b.start_wave()
	for _i in 60 * 120:
		b.tick()
		if b.state != "active":
			break
	print(b.state, " in ", b.time, " with hp ", b.hp)
	return b.state

func _init():
	var win = run_wave(true)
	var loss = run_wave(false)
	var b = demo()
	if win != "won" or loss != "lost" or b.gold != 260 or b.hp != 5 or not b.towers.is_empty():
		quit(1)
	else:
		quit()
