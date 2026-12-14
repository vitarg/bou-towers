extends SceneTree

const Battle = preload("res://battle.gd")
const World = preload("res://world.gd")
var failed := false

func _initialize():
	run.call_deferred()

func check(ok: bool, message: String):
	if not ok:
		failed = true
		push_error(message)

func check_shot(kind: int):
	var b := Battle.new(0)
	var world := World.new()
	root.add_child(world)
	world.setup(0,b)
	b.build(0,kind)
	world.update_pad(0,false)
	b.start_wave()
	for tick in 600:
		b.tick()
		if not b.events.is_empty(): break
	if b.events.is_empty():
		check(false,"First wave reaches the tower")
		world.free()
		return
	var event := b.events[0]
	world.impact(event)
	var path: Vector2 = event.to-event.from
	var frames := 0
	for frame in 30:
		b.tick()
		world.sync()
		world._process(Battle.STEP)
		if world.fx._shots.is_empty(): break
		var shot = world.fx._shots.front()
		var pos: Vector3 = shot.body.global_transform*shot.body.get_aabb().get_center()
		var progress := (Vector2(pos.x,pos.z)-Vector2(event.from)).dot(path)/path.length_squared()
		if progress>.2 and progress<.85 and pos.y>.78 and shot.body.is_visible_in_tree() and world.camera.is_position_in_frustum(pos):
			frames += 1
		var aim := Vector2(shot.target.x,shot.target.z)
		check(aim.is_equal_approx(b.figure_pos(b.enemies[0])),"Follow the moving target")
	check(frames>=3,"Show the shot between tower %d and the road"%kind)
	check(world.fx._shots.is_empty(),"Remove the shot after impact")
	world.free()

func check_restart():
	var previous_mesh: Mesh
	var shader: Shader
	for level in [World.Terrain.SPRING, World.Terrain.HARVEST]:
		var first := World.new()
		root.add_child(first)
		first.setup(level,Battle.new(level))
		first._process(0.5)
		var fresh := World.new()
		root.add_child(fresh)
		fresh.setup(level,Battle.new(level))
		for layer in ["Ground","Valley","GroundShadows"]:
			var old_node := first.terrain.get_node(layer) as MeshInstance3D
			var new_node := fresh.terrain.get_node(layer) as MeshInstance3D
			check(old_node!=new_node and old_node.mesh==new_node.mesh,"Reuse only the mesh of "+layer)
		var ground: Mesh = fresh.terrain.get_node("Ground").mesh
		check(ground!=previous_mesh,"Changing levels replaces the landscape")
		previous_mesh = ground
		var weather: ShaderMaterial = fresh.atmosphere._material
		check(weather!=first.atmosphere._material,"Each world has its own animation clock")
		check(weather.shader==first.atmosphere._material.shader and (not shader or shader==weather.shader),
			"Share the atmosphere shader across restarts and levels")
		shader = weather.shader
		if level==World.Terrain.SPRING:
			check(first.terrain._bank(-8,0)==fresh.terrain._bank(-8,0),"Preserve the lake shore on restart")
			check(first.ferry!=fresh.ferry,"Create a new ferry")
		else:
			check(first.terrain.wheel.rotation.z!=0 and fresh.terrain.wheel.rotation.z==0,"Reset the wheel")
		first.free()
		fresh.free()

func run():
	check_restart()
	for kind in 3: check_shot(kind)
	var b := Battle.new(0)
	var world := World.new()
	root.add_child(world)
	world.setup(0,b)
	for kind in 3:
		b.gold = 1000
		check(b.build(kind,kind),"Build tower")
		for level in range(1,4):
			if level>1: check(b.upgrade(kind),"Upgrade tower")
			world.update_pad(kind,false)
			var model: Node3D = world.towers[kind]
			var key = "res://towers/%s-%d.glb"%[world.kit.TOWER_NAMES[kind],level]
			var custom = ResourceLoader.exists(key)
			check((model is MeshInstance3D)!=custom,"Load correct model "+key)
			var reference = world.kit.reference_tower(kind,level)
			var height = world.fx._heights[b.map.pads[kind]]-model.position.y
			check(height>=2.2 and height<=5.8,"Roof height "+key)
			var point: Vector2 = b.map.pads[kind]
			check(world.crews.has(point)!=custom,"Only built-in towers get a crew")
			if not custom:
				check(absf(height-reference.get_aabb().end.y)<0.001,"Use mesh bounds")
				var crew = world.crews[point]
				check(crew.get_parent()==model,"Replace the crew on upgrade")
				check(crew._gallery.has_node("Guard1"),"Place a defender on every gallery")
				check(crew._gallery.has_node("Guard2")==(level>1),"Add a partner on upgrade")
				var event := {"type":"pulse","kind":kind,"from":point,"to":point+Vector2.DOWN*2}
				world.impact(event)
				var first: Vector3 = world.fx._shots.back().origin
				crew.animate(world._clock+.15)
				var action = crew._player.current_animation
				check(action in ["Action","Alternate"],"Play the original Three.js animation")
				check(crew._gallery.global_basis.z.is_equal_approx(Vector3.BACK),"Turn towards the road")
				var body: Node3D = crew._gallery.get_node("Guard1").find_child("*-defender",true,false)
				var pose := body.transform
				crew.animate(world._clock+.15)
				check(body.transform.is_equal_approx(pose),"Hold the pose on pause")
				crew.animate(world._clock+.6)
				check(crew._player.current_animation=="Idle" and not body.transform.is_equal_approx(pose),
					"Return to the idle pose")
				world._process(.6)
				world.impact(event)
				if kind==Battle.SLOW and level>1:
					check(first.x>point.x and world.fx._shots.back().origin.x<point.x,"Fire from alternating guards")
				check((crew._player.current_animation!=action)==(kind==0 and level>1),
					"Alternate the pair on the upgraded Outpost")
			else:
				print("Imported ",key," · height ",height)
			reference.free()
		check(b.sell(kind),"Sell tower")
		world.update_pad(kind,false)
		check(not world.fx._heights.has(b.map.pads[kind]),"Clean up after selling")
		check(not world.crews.has(b.map.pads[kind]),"Remove crew after selling")
	for kind in 5:
		b._spawn({"kind":kind,"route":0})
		var enemy = b.enemies.back()
		world.sync()
		var pawn: Skeleton3D = world.figures[enemy.id]
		var offset := Vector2(pawn.position.x,pawn.position.z)-Vector2(enemy.pos)
		check(offset.length()>.18 and absf(offset.dot(enemy.dir))<.001,"Stagger figures across the road")
		var leg := pawn.get_bone_count()-2
		var pose := pawn.get_bone_pose(leg)
		world.sync()
		check(pawn.get_bone_pose(leg)==pose,"Stationary pose")
		b._advance(enemy)
		world.sync()
		check(not pawn.get_bone_pose(leg).is_equal_approx(pose),"Moving legs %d"%kind)
		world.impact({"type":"kill","pos":b.figure_pos(enemy),"id":enemy.id})
		b.enemies.clear()
		world.sync()
		world._process(.34)
		check(world.figures.is_empty() and not pawn.is_queued_for_deletion(),"Allow the fall to finish")
		world._process(.35)
		check(pawn.is_queued_for_deletion(),"Remove the fallen pawn")
	world.free()
	if not failed: print("Tower and unit model checks passed")
	quit(1 if failed else 0)
