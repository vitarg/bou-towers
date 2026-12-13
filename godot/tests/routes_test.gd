extends SceneTree

const Battle = preload("res://battle.gd")
var failed := false
var samples := 0

func check(ok: bool, message: String):
	if not ok:
		failed = true
		push_error(message)

func sample(b, route: int):
	var rows = b.upcoming(route)
	var due := [0,0,0,0,0]
	var schedule := {}
	for i in range(b._next_spawn,b._spawn_queue.size()):
		var entry = b._spawn_queue[i]
		if entry.route != route: continue
		due[entry.kind] += 1
		schedule[Vector2i(entry.kind,entry.tick-b._wave_tick)] = true
	var last := -1
	check(rows.size()<=7,"Schedule fits at minimum width")
	for row in rows:
		check(row.tick>=0 and row.tick>=last,"Chronological departures")
		check(schedule.has(Vector2i(row.kind,row.tick)),"First departure matches queue")
		due[row.kind] -= row.count
		last = row.tick
	check(due==[0,0,0,0,0],"Show every unspawned unit once")
	samples += 1

func _initialize():
	var waves := 0
	for index in Battle.STAGE_COUNT:
		var b = Battle.new(index)
		for w in b.wave_count:
			var before := []
			for j in b.map.paths.size(): before.append(b.upcoming(j))
			check(b.start_wave(),"Start wave")
			for j in b.map.paths.size():
				check(b.upcoming(j)==before[j],"Preparation matches battle")
				sample(b,j)
			while b.state=="active":
				# Isolate deployment from movement, purchases and combat.
				b.enemies.clear()
				b.tick()
				b.events.clear()
				if b.state=="active" and (b._wave_tick%113==1 or b._next_spawn==b._spawn_queue.size()):
					for j in b.map.paths.size(): sample(b,j)
			waves += 1
		check(b.state=="won" and b.upcoming(0).is_empty(),"No schedule after victory")
	print("Departure schedule · %d waves · %d route samples" % [waves,samples])
	quit(1 if failed else 0)
