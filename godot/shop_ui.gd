extends "res://hero_ui.gd"

const TOWER = [preload("res://icons/tower0.png"), preload("res://icons/tower1.png"), preload("res://icons/tower2.png")]
const TINT = [Color("245453"),Color("692f2d"),Color("714921")]

# Hover previews also work with touch: hold to inspect, release to cancel.
var preview_kind = -1
var held_kind = -1
var hold_time = 0.0
const HOLD_TIME = 0.35

func clear_preview():
	if preview_kind>=0: queue_redraw()
	held_kind = -1
	preview_kind = -1
	hold_time = 0.0

func hover(key):
	if held_kind>=0: return
	var kind = int(key[-1]) if key.begins_with("build") else -1
	if kind!=preview_kind:
		preview_kind = kind
		queue_redraw()

func begin_preview(key):
	clear_preview()
	if key.begins_with("build"): held_kind = int(key[-1])

func hold_preview(delta):
	if held_kind<0 or hold_time>=HOLD_TIME: return
	hold_time += delta
	if hold_time>=HOLD_TIME:
		preview_kind = held_kind
		queue_redraw()

func coverage(pad, radius, next):
	var points = PackedVector2Array()
	for j in 96:
		var spot = game.b.map.pads[pad]+Vector2.from_angle(j*TAU/96)*radius
		points.append(game.world.project(spot))
	var color = MINT if next else GOLD
	if next:
		for j in range(0,96,2):
			draw_line(points[j],points[j+1],INK,5,true)
			draw_line(points[j],points[j+1],color,3,true)
	else:
		draw_colored_polygon(points,Color(GOLD,.13))
		points.append(points[0])
		draw_polyline(points,INK,4,true)
		draw_polyline(points,GOLD,2.4,true)

func numbers(b,kind,level):
	var i = level-1
	var stats = [str(b.POWER[kind][i]),"%.1f"%b.radius(kind,level),"%.2f"%(b.PERIOD[kind][i]*b.STEP)]
	if game.language!=1:
		for j in stats.size(): stats[j] = stats[j].replace(".",",")
	return stats

func specs(b,center,kind,level,placed):
	var compare = placed and level<3
	var x = 186 if center.x>size.x*.5 else size.x-186
	var pos = Vector2(x,clampf(center.y,249,size.y-238))
	var w = 298
	panel(Rect2(pos-Vector2(w*.5,110),Vector2(w,220)),false,INK,12)
	draw_texture_rect(TOWER[kind],Rect2(pos-Vector2(133,99),Vector2(66,66)),false)
	label(pos+Vector2(27,-84),t("tower%d"%kind),24,CREAM,167,true)
	label(pos+Vector2(27,-52),t("role%d"%kind),18,GOLD,178)
	draw_line(pos+Vector2(-126,-24),pos+Vector2(126,-24),BRASS,1.3,true)
	var stats = numbers(b,kind,level)
	var after = numbers(b,kind,level+1) if compare else []
	for j in 3:
		var y = pos.y+3+38*j
		label(Vector2(x-126,y),t(["power","reach","interval"][j]),19,FADE,118,false,0)
		if compare:
			label(Vector2(x+21,y),stats[j],19,CREAM,49)
			shape(Vector2(x+58,y),[-5,-7,4,0,-5,7],GOLD)
			label(Vector2(x+99,y),after[j],21,MINT,57)
		else:
			label(Vector2(x+86,y),stats[j],22,CREAM,82)

# Keep the second tap over the pad harmless, even where the radial menu
# has to move away from a screen edge. Geometry is shared with hit testing.
const BUILD_POS = [Vector2(-106,-65),Vector2(106,-65),Vector2(0,112)]
const EDIT_POS = [Vector2(-112,0),Vector2(112,0)]
const BUILD_BOX = Rect2(-80,-82,160,170)
const EDIT_BOX = Rect2(-76,-45,152,90)

static func shop_center(view: Vector2, pad: Vector2, tap: Vector2, placed: bool) -> Vector2:
	var center := pad.clamp(Vector2(210,245),view-Vector2(210,311))
	if not tap.is_finite() or absf(tap.x-pad.x)>110: tap = pad
	var area := (EDIT_BOX if placed else BUILD_BOX).grow(18)
	for offset in (EDIT_POS if placed else BUILD_POS):
		if area.has_point(tap-center-offset) or area.has_point(pad-center-offset):
			# Slide the whole menu to the nearer free side of the pad.
			var left := minf(pad.x,tap.x)-212
			var right := maxf(pad.x,tap.x)+212
			if left>=210 and (right>view.x-210 or center.x-left<right-center.x):
				center.x = left
			else:
				center.x = right
			break
	return center

func shop(b,pad):
	var world = game.world
	var p = world.project(b.map.pads[pad])
	var placed = b.towers.has(pad)
	var center = shop_center(size,p,game.selection_point,placed)
	if placed:
		var tower = b.towers[pad]
		coverage(pad,b.radius(tower.kind,tower.level),false)
		if tower.level<3: coverage(pad,b.radius(tower.kind,tower.level+1),true)
		specs(b,center,tower.kind,tower.level,true)
	elif preview_kind>=0:
		coverage(pad,b.radius(preview_kind,1),false)
		specs(b,center,preview_kind,1,false)
	elif game.toast=="":
		var tip = Vector2(size.x/2,size.y-63)
		panel(Rect2(tip-Vector2(161,39),Vector2(322,78)))
		label(tip-Vector2(0,15),t("inspect"),19,GOLD,285,true)
		label(tip+Vector2(0,13),t("hold"),18,CREAM,288)
	var radius = 44*world.marker_scale()
	draw_circle(p,radius,Color("ffdf7738"))
	draw_arc(p,radius,0,TAU,64,GOLD,3,true)
	if hold_time>=HOLD_TIME:
		draw_texture_rect(TOWER[preview_kind],Rect2(p-Vector2(45,55),Vector2(90,90)),false)
		return
	if p!=center: draw_line(p,center,GOLD,2,true)
	var r = 112 if placed else 122
	draw_circle(center,r,Color("0d202191"),true,-1,true)
	draw_arc(center,r,0,TAU,96,GOLD,1.5,true)
	if not placed:
		for k in 3:
			var pt = center+BUILD_POS[k]
			var cost = b.cost(k,1)
			var plate = Rect2(pt-Vector2(80,51),Vector2(160,139))
			panel(plate,false,SLATE.lerp(TINT[k],.38))
			if k==preview_kind:
				var border = rim(plate,10)
				border.append(border[0])
				draw_polyline(border,MINT,3,true)
			draw_texture_rect(TOWER[k],Rect2(pt-Vector2(48,85),Vector2(96,96)),false)
			label(pt+Vector2(0,22),t("tower%d"%k),21,CREAM,149,true)
			label(pt+Vector2(0,45),t("role%d"%k),18,FADE,153)
			coin(pt+Vector2(-23,68),9)
			label(pt+Vector2(10,67),cost,19,GOLD if b.gold>=cost else Color("ff9782"),65)
			hits["build%d"%k]=Rect2(pt+BUILD_BOX.position,BUILD_BOX.size)
	else:
		var data = b.towers[pad]
		var can = data.level<3
		var upgrade = b.cost(data.kind,data.level+1) if can else 0
		panel(Rect2(center-Vector2(102,131),Vector2(204,56)))
		label(center-Vector2(0,103),"%s  ·  %d"%[t("tower%d"%data.kind),data.level],22,CREAM,182,true)
		for j in 2:
			var pt = center+EDIT_POS[j]
			panel(Rect2(pt+EDIT_BOX.position,EDIT_BOX.size))
			label(pt-Vector2(0,17),t("sell" if j else ("upgrade" if can else "maxed")),20,CREAM,134,true)
			if not j and not can: continue
			coin(pt+Vector2(-26,17),10)
			label(pt+Vector2(10,16),"+%d"%b.refund(pad) if j else str(upgrade),21,GOLD if j or b.gold>=upgrade else Color("ff9782"),83)
			hits["sell" if j else "upgrade"] = Rect2(pt+EDIT_BOX.position,EDIT_BOX.size)
	circle(center,27,SLATE)
	for sign_x in [-1,1]:
		var d=Vector2(sign_x*10,10)
		draw_line(center-d,center+d,CREAM,3,true)
	hits.close = Rect2(center-Vector2(32,32),Vector2(64,64))
