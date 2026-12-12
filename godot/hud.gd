extends "res://painter.gd"

const TOWER = [preload("res://icons/tower0.png"), preload("res://icons/tower1.png"), preload("res://icons/tower2.png")]
const UNITS = [preload("res://icons/unit0.png"), preload("res://icons/unit1.png"), preload("res://icons/unit2.png"), preload("res://icons/unit3.png"), preload("res://icons/unit4.png")]
const TINT = [Color("245453"),Color("692f2d"),Color("714921")]
var game

func t(key):
	return game.t(key)

func _draw():
	hits.clear()
	if not game or not game.b: return
	var b = game.b
	markers(b)
	header(b)
	wave_bar(b)
	if game.selected >= 0:
		shop(b,game.selected)
	if game.toast != "": notice(t(game.toast))
	if b.state in ["won","lost"]: outcome(b)
	if game.help_open: help()

func header(b):
	panel(Rect2(24,18,350,72))
	banner(Vector2(68,51))
	label(Vector2(112,38),t("level").to_upper()+" %d"%(game.level+1),14,GOLD,112,false,0)
	rule(Vector2(276,38),128)
	label(Vector2(112,65),t("map%d"%game.level),24,CREAM,248,true,0)
	var cx = size.x/2
	panel(Rect2(cx-145,18,290,64))
	heart(Vector2(cx-110,50))
	label(Vector2(cx-56,50),"%d/%d"%[b.hp,b.max_hp],24,CREAM,82)
	divider(Vector2(cx,50))
	coin(Vector2(cx+38,50),13)
	label(Vector2(cx+88,50),b.gold,25,CREAM,76)
	var x = size.x-118
	panel(Rect2(x-96,18,190,64))
	divider(Vector2(x+32,50))
	divider(Vector2(x-32,50))
	label(Vector2(x-64,50),"?",28,GOLD,50,true)
	hits.help = Rect2(x-96,18,64,64)
	label(Vector2(x,50),"%d×"%game.speed,23,CREAM,56)
	hits.speed = Rect2(x-32,18,64,64)
	if b.paused: play_mark(Vector2(x+62,50),GOLD)
	else:
		for dx in [53,65]: draw_rect(Rect2(x+dx,39,6,22),CREAM)
	hits.pause = Rect2(x+32,18,62,64)

func wave_bar(b):
	var top = size.y-102
	var kinds = b.preview()
	var many = kinds.count(0)<4
	var width = 170+(5-kinds.count(0))*61 if many else 362
	panel(Rect2(24,top,width,78))
	label(Vector2(105,top+29),"%s %d %s %d"%[t("wave").to_upper(),b.wave,t("of").to_upper(),b.wave_count],17,GOLD,138)
	var w = 119.0/b.wave_count
	for j in b.wave_count:
		draw_rect(Rect2(46+w*j,top+50,w-3,6),GOLD if j < b.wave else Color("556164"))
	divider(Vector2(181,top+39),40)
	var x = 186
	for k in 5:
		if kinds[k]==0: continue
		if many:
			draw_texture_rect(UNITS[k],Rect2(x+10,top+5,37,37),false)
			label(Vector2(x+28,top+55),"×%d"%kinds[k],18,CREAM,52)
		else:
			draw_texture_rect(UNITS[k],Rect2(x+4,top+12,51,51),false)
			label(Vector2(x+117,top+39),"%s × %d"%[t("unit%d"%k),kinds[k]],20,CREAM,126)
		x+=61
	if b.paused:
		button("pause",size-Vector2(156,63),Vector2(266,77),t("resume"),true)
		hits.unpause = Rect2(size.x-86,18,62,64)
	elif b.state=="ready":
		var rect = Rect2(size-Vector2(288,102),Vector2(264,78))
		panel(rect,true)
		play_mark(rect.get_center()-Vector2(101,0),DARK)
		label(rect.get_center()+Vector2(13,0),t("start"),26,DARK,204,true)
		hits.start = rect

func markers(b):
	var world = game.world
	if game.selected == -1 and b.state == "ready" and b.wave == 1:
		var positions = [world.project(b.map.village,3.8)]
		for path in b.map.paths: positions.append(world.project(path[0].lerp(path[1],0.5),1.6))
		for j in positions.size():
			var p = positions[j]
			if p.y<90 or p.y>size.y-95 or p.x < -10 or p.x>size.x+10: continue
			p.x = clampf(p.x,95,size.x-95)
			var w = 96 if j == 0 else 134
			panel(Rect2(p-Vector2(w/2,20),Vector2(w,40)),false,Color("214645") if j==0 else Color("783529"),7)
			label(p,t(["village","pass","ford"][j]),17,CREAM,w-16)
			shape(p,[-6,21,6,21,0,27],BRASS)
	for e in b.enemies:
		if e.hp == e.max_hp and e.kind<4: continue
		var point = world.project(e.pos,2.4 if e.kind>2 else 1.65)
		var width = 68 if e.kind==4 else 29
		draw_rect(Rect2(point-Vector2(width/2+1,3),Vector2(width+2,7)),INK)
		draw_rect(Rect2(point-Vector2(width/2,2),Vector2(width*float(e.hp)/e.max_hp,5)),Color("70dcdb") if e.slow>0 else Color("ee6543"))

func shop(b,pad):
	var world = game.world
	var p = world.project(b.map.pads[pad])
	var center = p.clamp(Vector2(210,235),size-Vector2(210,275))
	var placed = b.towers.has(pad)
	if placed:
		var tower = b.towers[pad]
		var points = PackedVector2Array()
		for j in 64:
			var spot = b.map.pads[pad] + Vector2.from_angle(j*TAU/64)*b.radius(tower.kind,tower.level)
			points.append(world.project(spot))
		draw_colored_polygon(points,Color("ffe2a721"))
		points.append(points[0])
		draw_polyline(points,GOLD,1.5,true)
	draw_circle(p,44*world.zoom,Color("ffdf7738"))
	draw_arc(p,44*world.zoom,0,TAU,64,GOLD,3,true)
	if p!=center: draw_line(p,center,GOLD,2,true)
	var r = 112 if placed else 122
	draw_circle(center,r,Color("0a1823a6"),true,-1,true)
	for j in [r,r-5]: draw_arc(center,j,0,TAU,96,GOLD,1.7,true)
	if not placed:
		var offsets = [Vector2(-106,-65),Vector2(106,-65),Vector2(0,112)]
		for k in 3:
			var pt = center+offsets[k]
			var cost = b.cost(k,1)
			circle(pt-Vector2(0,27),54,TINT[k])
			draw_texture_rect(TOWER[k],Rect2(pt-Vector2(49,83),Vector2(98,98)),false)
			panel(Rect2(pt-Vector2(83,-4),Vector2(166,84)),false,SLATE,7)
			label(pt+Vector2(0,22),t("tower%d"%k),21,CREAM,149,true)
			label(pt+Vector2(0,45),t("role%d"%k),15,FADE,149)
			coin(pt+Vector2(-23,68),9)
			label(pt+Vector2(10,67),cost,19,GOLD if b.gold>=cost else Color("ff9782"),65)
			hits["build%d"%k]=Rect2(pt-Vector2(80,82),Vector2(160,170))
	else:
		var data = b.towers[pad]
		var can = data.level<3
		var upgrade = b.cost(data.kind,data.level+1) if can else 0
		panel(Rect2(center-Vector2(102,131),Vector2(204,56)))
		label(center-Vector2(0,103),"%s  ·  %d"%[t("tower%d"%data.kind),data.level],22,CREAM,182,true)
		for j in 2:
			var pt = center+Vector2(-112+224*j,0)
			panel(Rect2(pt-Vector2(76,45),Vector2(152,90)))
			label(pt-Vector2(0,17),t("sell" if j else ("upgrade" if can else "maxed")),20,CREAM,134,true)
			if not j and not can: continue
			coin(pt+Vector2(-26,17),10)
			label(pt+Vector2(10,16),"+%d"%b.refund(pad) if j else str(upgrade),21,GOLD if j or b.gold>=upgrade else Color("ff9782"),83)
			hits["sell" if j else "upgrade"] = Rect2(pt-Vector2(76,45),Vector2(152,90))
	circle(center,27,SLATE)
	for sign_x in [-1,1]:
		var d=Vector2(sign_x*10,10)
		draw_line(center-d,center+d,CREAM,3,true)
	hits.close = Rect2(center-Vector2(32,32),Vector2(64,64))

func notice(s):
	panel(Rect2(size.x/2-194,91,388,46),false,INK,7)
	label(Vector2(size.x/2,114),s,20,GOLD,362)

func outcome(b):
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	panel(Rect2(p-Vector2(275,168),Vector2(550,336)))
	banner(p-Vector2(0,147))
	label(p-Vector2(0,58),t("victory" if b.state=="won" else "lost"),40,CREAM,490,true)
	label(p,t("map%d"%game.level),25,GOLD,490)
	button("again",p+Vector2(0,95),Vector2(225,67),t("again"),true)

func help():
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	panel(Rect2(p-Vector2(460,210),Vector2(920,420)))
	label(p-Vector2(0,155),t("defend"),34,CREAM,750,true)
	rule(p-Vector2(0,113),218)
	for i in 3: label(p+Vector2(0,-70+i*56),t("tutorial%d"%(i+1)),23,CREAM,841)
	button("help",p+Vector2(0,146),Vector2(220,65),t("close"),true)
