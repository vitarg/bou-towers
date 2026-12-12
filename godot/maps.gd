extends RefCounted

# Horizontal coordinates (x, z) shared by the road mesh, simulation and camera.
# The shared tail is sampled once, so both branches meet exactly.
static func route(coords: Array) -> PackedVector2Array:
	var pts := PackedVector2Array()
	for i in range(0, coords.size(), 2):
		pts.append(Vector2(coords[i], coords[i+1]))
	var result := PackedVector2Array()
	for i in pts.size()-1:
		var n := ceili(pts[i].distance_to(pts[i+1]) * 3.0)
		for j in n:
			result.append(pts[i].cubic_interpolate(pts[i+1], pts[maxi(0, i-1)], pts[mini(i+2, pts.size()-1)], float(j)/n))
	result.append(pts[-1])
	return result

static func get_map(index:int) -> Dictionary:
	var paths := []
	var spots := []
	var village := Vector2(12, -4.5)
	match index:
		0:
			paths.append(route([-15.9,-4.8, -11.8,-4.4, -8.7,-4.65, -6,-3.45, -5.9,0.3, -6.1,3.8, -3.2,5.25, 0.1,4.1, 0.8,0.5, 0.7,-3.15, 2.45,-4.7, 5.85,-4.5, 7.1,-2.3, 6.95,1.35, 8.5,3.15, 11.1,2.1, 11.3,-1.95]))
			spots=[-8.3,-1.65, -3.5,-3.6, -2.65,1.75, -8.25,3.65, 3.8,4.2, 4,-1.3, 8,-5.35, 9.1,0.1]
		1:
			var tail=route([2.6,0.65, 4.7,2.75, 6.8,4.15, 9.85,3.65, 11.45,1.35, 11.1,-1.95])
			for branch in [
				route([-16,-5.3,-11,-4.8,-8.7,-3.3,-7.95,-.8,-5.6,-.1,-3.45,-1.4,-3.2,-4.05,-.65,-5.25,1.4,-3.9,1.7,-.8]),
				route([-15.95,4.7,-11,5.1,-7.7,3.6,-5.65,3.9,-3.2,5.6,-.95,5.35,.45,3.6,1.35,1.6])]:
				branch.append_array(tail)
				paths.append(branch)
			spots=[-10.45,-1, -5.6,-3.55, -.95,-2.5, -8.3,1.35, -3.8,2.25, -.9,.6, 3.95,-2.1, 3.3,4.65, 7.2,1.25, 9,-1.15, 9,6.1]
		_:
			village=Vector2(-12.15,-4.35)
			var tail=route([-8.5,3.45,-10.65,2.8,-11.8,.85,-11.55,-1.95])
			for branch in [
				route([15.95,-4.85,11.8,-4.45,8.75,-4.8,7.3,-2.8,7.05,-.1,5.6,1.1,3.5,.4,2.6,-1.05,2.3,-4.15,.1,-5.35,-2.4,-4.4,-3.1,-1.7,-3.95,1.8,-6.2,3.2]),
				route([15.95,4.9,12.7,4.7,10.6,2.15,8.95,2.55,7.15,5.25,4.5,5.8,1.55,3.35,.3,.85,-1.7,.45,-2.8,3.75,-4.85,5.85,-7,5])]:
				branch.append_array(tail)
				paths.append(branch)
			spots=[10.2,-1.5,4.85,-2.15,0,-2.75,-5.6,-3.95,-6.3,.25,-9,-.6,12.85,1.2,8.35,.25,5.55,3.42,1.45,5.8,-1.15,2.85,-9.6,5.75]
	var pads=PackedVector2Array()
	for i in range(0,spots.size(),2):
		pads.append(Vector2(spots[i],spots[i+1]))
	return {"paths":paths,"pads":pads,"village":village}
