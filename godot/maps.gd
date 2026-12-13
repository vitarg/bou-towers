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
		3:
			# The two flanks meet on the southern bend, then head north together.
			village = Vector2(.76, -4.5)
			var tail = route([0,3.8, .15,2.25, -.25,.05, 0,-1.95])
			var west = route([
				-16,-4.7, -11.85,-4.65, -8.65,-4.25, -5.8,-5.15, -3.88,-4.45,
				-4.09,-1.4, -5.5,.15, -8.8,.26, -9.55,2.75, -7.9,4.76,
				-5.0,4.24, -2.95,5.25, -1.35,5.1
			])
			var east = route([
				16,-4.7, 13.25,-4.12, 13.20,-1.15, 11.55,1.64, 9.16,1.15,
				9.18,-2.62, 7.84,-4.85, 5.57,-4.62, 4.73,-1.63,
				5.99,2.04, 5.4,4.7, 2.95,5.6, 1.15,4.94
			])
			for branch in [west,east]:
				branch.append_array(tail)
				paths.append(branch)
			spots = [
				-9.15,-2.0, -6.11,-2.64, -6.66,2.3, -3.48,2.39,
				-2.24,-.33, 2.35,-.18, 2.91,2.72, 7.02,-2.19,
				8.45,3.69, 11.17,-1.82, 13.8,2.22, 0.1,6.65
			]
		4:
			# Lake Kezenoy. North and south shore roads meet at the east pass.
			var tail = route([
				5.2,1.75, 7.45,2.38, 9.18,4.85, 12.35,4.8, 13.34,2.05,
				11.5,.20, 11.4,-1.95
			])
			var north = route([
				-16,-5.2, -14.3,-4.95, -12.9,-3.6, -10.8,-4.35, -8,-5.55,
				-4.65,-5.15, -.95,-4.05, .45,-1.70, 2.6,-1.75, 3.3,-4.6,
				6.6,-4.75, 7.45,-2.5, 6.6,-.65, 5.05,.15
			])
			var south = route([
				-16,4.7, -13.1,3.8, -11,3.85, -8.1,5.45, -5.3,4.6, -3.3,2.1,
				-1.42,1.55, .1,2.3, .3,4.9, 2.45,5.6, 3.8,4.3, 4.0,2.93
			])
			for branch in [north, south]:
				branch.append_array(tail)
				paths.append(branch)
			spots = [
				-14.65,-.10, -1.65,-.58, .28,-5.70, 4.92,-2.67, -10.98,6.35,
				-4.36,6.52, -2.13,4.43, 2.05,.81, 5.99,4.83, 8.52,.40, 10.83,2.43,
				14.23,-.47
			]
		5:
			# Golden Mills. At the crossroads the routes cross without merging.
			# They only join for the last bend under the village.
			var tail = route([12.1,3.95, 13.65,3.59, 14.64,2.45, 14.7,.98, 14.19,.02, 12.65,-.87, 11.59,-1.63, 11.31,-2.36])
			var north = route([
				-16,-4.8, -12.6,-4.8, -9.3,-4.8, -7.3,-2.6, -5.65,-2.35,
				-4.15,-4.95, -2.7,-5.35, -1.75,-2.35, 0,0, 2.15,2.5,
				3.1,5.25, 5.4,5.25, 6.64,2.94, 8.2,3.35, 9.5,5.1, 10.75,4.72, 11.54,4.12
			])
			var south = route([
				-16,4.8, -12.6,4.8, -9.3,4.8, -7.5,2.25, -5.6,2.35,
				-4.1,5, -2.5,5.5, -1.75,2.35, 0,0, 2.15,-2.5,
				3.1,-5.3, 5.75,-5.0, 6.6,-2.5, 7.3,-1.45, 9.25,-1.2, 9.7,1.1, 10.22,2.69, 11.13,3.7
			])
			for branch in [north, south]:
				branch.append_array(tail)
				paths.append(branch)
			spots = [
				-8.08,.05, -6.47,-5.38, -6.5,5.05, -5.31,-.1,
				-2.7,0, .13,-4.24, .21,4.37, 2.96,0,
				4.39,-2.43, 4.37,2.23, 8.68,-3.91, 7.58,6.34,
				7.35,.72, 12.59,1.42
			]
		_:
			village=Vector2(-12.15,-4.35)
			var tail=route([-8.5,3.45,-10.65,2.8,-11.8,.85,-11.55,-1.95])
			for branch in [
				route([15.95,-4.85,11.8,-4.45,8.75,-4.8,7.3,-2.8,7.05,-.1,5.6,1.1,3.5,.4,2.6,-1.05,2.3,-4.15,.1,-5.35,-2.4,-4.4,-3.1,-1.7,-3.95,1.8,-6.2,3.2]),
				route([15.95,4.9,12.7,4.7,10.6,2.15,8.95,2.55,7.15,5.25,4.5,5.8,1.55,3.35,.3,.85,-1.7,.45,-2.8,3.75,-4.85,5.85,-7,5])]:
				branch.append_array(tail)
				paths.append(branch)
			spots=[10.4,-1.85,4.85,-2.15,0,-2.75,-5.6,-3.95,-6.3,.25,-9,-.6,12.85,1.2,8.9,.35,5.55,3.42,1.1,5.95,-.6,4.0,-9.6,5.75]
	var pads=PackedVector2Array()
	for i in range(0,spots.size(),2):
		pads.append(Vector2(spots[i],spots[i+1]))
	return {"paths":paths,"pads":pads,"village":village}
