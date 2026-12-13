extends RefCounted

# A tactical view is read-only. Keep the underlying battle's camera so the
# player can inspect one road and return directly to the chosen tower.
var index := 0
var zoom := 1.0
var focus := Vector2.ZERO

func open(world, route: int):
	zoom = world.zoom
	focus = world.focus
	index = route
	world.zoom = 1.0
	world.focus = Vector2.ZERO
	world.adjust_camera()

func close(world):
	world.zoom = zoom
	world.focus = focus
	world.adjust_camera()

func draw(ui, b):
	var c = ui.size.x/2
	var world = ui.game.world
	var paths = b.map.paths
	ui.draw_rect(Rect2(Vector2.ZERO,ui.size),Color("06161b72"))
	for j in paths.size():
		if j!=index: path_line(ui,world,paths[j],false)
	path_line(ui,world,paths[index],true)
	ui.panel(Rect2(24,18,236,72))
	ui.label(Vector2(142,54),"%s  %d / %d"%[ui.t("wave"),b.wave,b.wave_count],23,ui.CREAM,208,true)
	var incoming = b.route_counts()
	for j in paths.size():
		var p = Vector2(c+258*(j-(paths.size()-1)*.5),54)
		var total = incoming[j].reduce(func(x,y): return x+y,0)
		ui.button("route%d"%j,p,Vector2(244,72),"%s  ·  %d"%[ui.entrance(j),total],j==index)
	ui.button("routes",Vector2(ui.size.x-122,54),Vector2(196,72),ui.t("close"))
	var entries = b.upcoming(index)
	var y = ui.size.y-71
	ui.button("report",Vector2(142,y),Vector2(236,98),ui.t("army"))
	var width = ui.size.x-300
	var panel = Rect2(276,y-49,width,98)
	ui.panel(panel,false,ui.INK)
	if entries.is_empty():
		ui.label(panel.get_center(),ui.t("allHere"),24,ui.GOLD,width-60)
		return
	var cx = 373
	ui.label(Vector2(cx,y-17),ui.t("departure"),20,ui.CREAM,164)
	ui.label(Vector2(cx,y+15),ui.t("fromNow" if b.state=="active" else "fromStart"),18,ui.FADE,164)
	var step = minf(160,(width-196)/entries.size())
	for i in entries.size():
		var entry = entries[i]
		var p = Vector2(464+step*(i+.5),y)
		ui.divider(p-Vector2(step/2,0),62)
		ui.draw_texture_rect(ui.UNITS[entry.kind],Rect2(p-Vector2(46,45),Vector2(57,57)),false)
		ui.label(p+Vector2(21,-15),"×%d"%entry.count,21,ui.CREAM,55)
		var stamp = "%.1f"%(entry.tick*b.STEP)
		stamp = stamp.trim_suffix(".0")
		if ui.game.language!=1: stamp = stamp.replace(".",",")
		ui.label(p+Vector2(0,23),stamp,21,ui.GOLD,step-10)

func path_line(ui, world, road, hot):
	var path := PackedVector2Array()
	for spot in road: path.append(world.project(spot,.05))
	ui.draw_polyline(path,ui.INK,14 if hot else 7,true)
	ui.draw_polyline(path,ui.GOLD if hot else ui.FADE,8 if hot else 3,true)
	if not hot: return
	var length = 0.0
	for i in range(1,path.size()):
		length += path[i-1].distance_to(path[i])
		if length<88: continue
		length -= 88
		var forward = path[i-1].direction_to(path[i])
		var side = forward.orthogonal()
		var p = path[i]
		var arrow = PackedVector2Array([p-forward*11+side*11,p+forward*4,p-forward*11-side*11])
		ui.draw_polyline(arrow,ui.INK,10,true)
		ui.draw_polyline(arrow,ui.CREAM,5,true)
	for p in [path[0],path[-1]]:
		ui.draw_circle(p,16,ui.INK)
		ui.gem(p,12,ui.GOLD)
		ui.gem(p,6,ui.INK)
