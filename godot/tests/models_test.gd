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
			check(height>=2.2 and height<=4.1,"Roof height "+key)
			if not custom:
				check(absf(height-reference.get_aabb().end.y)<0.001,"Use mesh bounds")
			else:
				print("Imported ",key," · height ",height)
			reference.free()
		check(b.sell(kind),"Sell tower")
		world.update_pad(kind,false)
		check(not world.fx._heights.has(b.map.pads[kind]),"Clean up after selling")
	world.free()
	if not failed: print("Tower model checks passed")
	quit(1 if failed else 0)
