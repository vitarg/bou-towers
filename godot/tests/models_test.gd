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

func run():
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
				world.impact({"type":"pulse","kind":kind,"from":point,"to":point+Vector2.RIGHT*2})
				crew.animate(world._clock+.15)
				check(crew._arms[0].rotation.x < -.9,"Raise the signal flag")
				crew.animate(world._clock+.6)
				check(absf(crew._arms[0].rotation.x) < .1,"Lower the signal flag")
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
