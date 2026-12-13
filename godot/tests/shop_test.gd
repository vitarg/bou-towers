extends SceneTree

const Shop = preload("res://shop_ui.gd")

func _initialize():
	# Sample the viewport, including both clamped axes. Allow off-center
	# taps on enlarged pads and the upper parts of standing towers.
	var count := 0
	for view in [Vector2(1280,720),Vector2(1558,720),Vector2(1280,960),Vector2(1920,1080)]:
		for placed in [true,false]:
			var area = Shop.EDIT_BOX if placed else Shop.BUILD_BOX
			var offsets = Shop.EDIT_POS if placed else Shop.BUILD_POS
			for x in range(0,int(view.x)+1,37):
				for y in range(0,int(view.y)+1,29):
					var pad := Vector2(x,y)
					for delta in [Vector2.ZERO,Vector2(45,0),Vector2(-45,-20),Vector2(0,-95),Vector2(0,45),Vector2(70,0)]:
						var tap = pad+delta
						if not Rect2(Vector2.ZERO,view).has_point(tap): continue
						var center := Shop.shop_center(view,pad,tap,placed)
						for offset in offsets:
							var box := Rect2(center+offset+area.position,area.size)
							var safe := box.grow(17)
							if safe.has_point(tap) or safe.has_point(pad) or not Rect2(Vector2.ZERO,view).encloses(box):
								push_error("Shop at %s, tap %s, view %s, button %s"%[pad,tap,view,box])
								quit(1)
								return
							count += 1
	print("Shop layout passed · ",count," button positions")
	quit()
