extends "res://painter.gd"

const TOWER = [preload("res://icons/tower0.png"), preload("res://icons/tower1.png"), preload("res://icons/tower2.png")]
const UNITS = [preload("res://icons/unit0.png"), preload("res://icons/unit1.png"), preload("res://icons/unit2.png"), preload("res://icons/unit3.png"), preload("res://icons/unit4.png")]
const TINT = [Color("245453"),Color("692f2d"),Color("714921")]
var game

func t(key):
	return game.t(key)

func _draw():
	hits.clear()
	barriers.clear()
	if not game or not game.b: return
	if game.portrait():
		draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
		panel(Rect2(size/2-Vector2(510,95),Vector2(1020,190)))
		label(size/2,t("rotate"),52,GOLD,934,true)
		return
	var b = game.b
	if game.campaign:
		map_select()
		return
	markers(b)
	if game.level>0: hero_marker(b)
	header(b)
	wave_bar(b)
	if game.level>0 and game.selected<0 and not b.paused: skills(b)
	if game.aiming: notice(t("move") if game.toast == "" else t(game.toast))
	if game.selected >= 0:
		shop(b,game.selected)
	if game.toast != "" and not game.aiming:
		var extra = "   +%d"%game.reward if game.toast=="cleared" else ""
		notice(t(game.toast)+extra)
	if b.state in ["won","lost"]: outcome(b)
	if game.dialog == "help": help()
	if game.dialog == "report": report(b)

func header(b):
	panel(Rect2(24,18,350,72))
	banner(Vector2(68,51))
	label(Vector2(112,38),t("challenge").to_upper() if game.level==3 else t("level").to_upper()+" %d"%(game.level+1),14,GOLD,112,false,0)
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
	panel(Rect2(x-160,18,254,64))
	draw_sound(Vector2(x-128,50))
	divider(Vector2(x-96,50))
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
	var active = b.state=="active"
	var rect = Rect2(24,top,410,78)
	panel(rect)
	hits.report = rect
	label(Vector2(111,top+29),"%s %d %s %d"%[t("wave").to_upper(),b.wave,t("of").to_upper(),b.wave_count],18,GOLD,148)
	var w = 132.0/b.wave_count
	for j in b.wave_count:
		draw_rect(Rect2(45+w*j,top+50,w-3,6),GOLD if j < b.wave else Color("556164"))
	divider(Vector2(194,top+39),40)
	var counts = b.preview()
	var total = counts.reduce(func(x, y): return x+y,0)
	if active:
		label(Vector2(282,top+23),t("remaining"),16,FADE,142)
		label(Vector2(282,top+49),"%d / %d"%[b.remaining(),total],23,CREAM,140)
		draw_arc(Vector2(387,top+39),22,-PI/2,-PI/2+TAU*(1-float(b.remaining())/total),48,GOLD,3,true)
	else:
		var step = minf(54,158.0/(5-counts.count(0)))
		var x = 280-(4-counts.count(0))*step*.5
		for k in 5:
			if counts[k]==0: continue
			draw_texture_rect(UNITS[k],Rect2(x-18,top+5,37,37),false)
			label(Vector2(x,top+55),str(counts[k]),18,CREAM,31)
			x += step
	var center = Vector2(387,top+39)
	draw_circle(center,17,INK,true,-1,true)
	draw_arc(center,17,0,TAU,32,BRASS,1.5,true)
	label(center,"i",21,GOLD,24,true)
	if b.paused and game.selected<0:
		button("menu",Vector2(size.x/2-38,size.y-63),Vector2(189,77),t("menu"))
		button("again",Vector2(size.x/2+167,size.y-63),Vector2(189,77),t("again"))
		button("pause",size-Vector2(156,63),Vector2(266,77),t("resume"),true)
		hits.unpause = Rect2(size.x-86,18,62,64)
	elif b.state=="ready" and not b.paused:
		var start_zone = Rect2(size-Vector2(288,102),Vector2(264,78))
		panel(start_zone,true)
		play_mark(start_zone.get_center()-Vector2(101,0),DARK)
		label(start_zone.get_center()+Vector2(13,0),t("start"),26,DARK,204,true)
		hits.start = start_zone

func entrance(j):
	if game.level==3: return t("west" if j==0 else "east")
	return t("pass" if j==0 else "ford")

func markers(b):
	var world = game.world
	if not b.paused and game.selected == -1 and b.state == "ready" and world.zoom<1.2:
		var incoming = b.route_counts()
		var positions = [world.project(b.map.village,3.8)]
		for path in b.map.paths: positions.append(world.project(path[0].lerp(path[1],0.5),1.6))
		for j in positions.size():
			var p = positions[j]
			if game.level==3 and j==0: p += Vector2(-176,42)
			if p.y<76 or p.y>size.y-95 or p.x < -10 or p.x>size.x+10: continue
			p.x = clampf(p.x,95,size.x-95)
			var w = 96 if j == 0 else 158
			panel(Rect2(p-Vector2(w/2,20),Vector2(w,40)),false,Color("214645") if j==0 else Color("783529"),7)
			var caption = t("village") if not j else entrance(j-1)
			if j:
				var count = incoming[j-1].reduce(func(x, y): return x+y,0)
				caption += " · %d"%count
			label(p,caption,18,CREAM,w-16)
			shape(p,[-6,21,6,21,0,27],BRASS)
	for e in b.enemies:
		if e.hp == e.max_hp and e.kind<4: continue
		var point = world.project(e.pos,2.4 if e.kind>2 else 1.65)
		if e.kind==4:
			panel(Rect2(point-Vector2(56,35),Vector2(112,29)),false,Color("773428"),6)
			label(point-Vector2(0,21),t("unit4"),16,CREAM,100)
		var width = 68 if e.kind==4 else 29
		draw_rect(Rect2(point-Vector2(width/2+1,3),Vector2(width+2,7)),INK)
		draw_rect(Rect2(point-Vector2(width/2,2),Vector2(width*float(e.hp)/e.max_hp,5)),Color("70dcdb") if e.slow>0 else Color("ee6543"))

func shop(b,pad):
	var world = game.world
	var p = world.project(b.map.pads[pad])
	var center = p.clamp(Vector2(210,245),size-Vector2(210,311))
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
			label(pt+Vector2(0,45),t("role%d"%k),18,FADE,153)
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
	panel(Rect2(size.x/2-216,91,432,46),false,INK,7)
	label(Vector2(size.x/2,114),s,21,GOLD,407)

func outcome(b):
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	panel(Rect2(p-Vector2(275,168),Vector2(550,336)))
	banner(p-Vector2(0,147))
	var win = b.state=="won"
	var next = win and game.level+1 < game.LEVELS
	var heading = ["victory","victory","final","valleyWin"][game.level] if win else "lost"
	label(p-Vector2(0,66),t(heading),38,CREAM,490,true)
	label(p-Vector2(0,12),t("map%d"%game.level),24,GOLD,490)
	var summary = "%s %d / %d" % [t("wave"),b.wave,b.wave_count]
	if win:
		summary = t("unlocked")+" · "+t("hero") if game.level==0 else t("saved")
		if game.level==2: summary = t("extra")
		if game.save_error: summary = t("nosave")
	label(p+Vector2(0,34),summary,20,CREAM,492)
	button("menu",p+Vector2(-120,105),Vector2(216,67),t("menu"))
	var key = "next" if next else "again"
	if not win and game.saves.has(game.level):
		key = "retry"
		button("again",p+Vector2(0,217),Vector2(252,59),t("again"))
	button(key,p+Vector2(120,105),Vector2(216,67),t("challenge" if next and game.level==2 else key),true)

func help():
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	var rows = 7 if game.level>0 else 4
	var h = 118 + 25 * rows
	panel(Rect2(p-Vector2(491,h),Vector2(982,h*2)))
	label(p+Vector2(0,49-h),t("defend"),34,CREAM,790,true)
	rule(p+Vector2(0,91-h),218)
	for i in rows:
		var tint = CREAM if i < 4 else GOLD
		label(p+Vector2(0,126-h+i*50),t("infoHint" if i==3 else "tutorial%d"%(i+1 if i<3 else i)),24,tint,923)
	button("help",p+Vector2(0,h-59),Vector2(220,65),t("close"),true)

func hero_marker(b):
	# A heraldic standard remains legible over both trees and snow.
	var p = game.world.project(b.hero,0.2)
	var mark = Color("7df4ab") if b.boost<=0 else GOLD
	if not game.target.is_equal_approx(b.hero):
		var dest = game.world.project(game.target)
		draw_dashed_line(p,dest,mark,3,7,true,true)
		draw_arc(dest,13,0,TAU,32,INK,5,true)
		draw_arc(dest,13,0,TAU,32,mark,3,true)
	draw_circle(p,19,Color("082f2db3"))
	draw_arc(p,18,0,TAU,48,mark,3,true)
	draw_line(p,p-Vector2(0,58),INK,6,true)
	draw_line(p,p-Vector2(0,58),GOLD,3,true)
	shape(p,[0,-55,35,-55,27,-42,35,-29,0,-29],GOLD)
	shape(p,[2,-53,31,-53,24,-42,31,-31,2,-31],Color("08705c"))
	gem(p+Vector2(13,-42),7,mark)
	gem(p+Vector2(13,-42),3,SLATE)
	gem(p-Vector2(0,59),5)

func skills(b):
	var c = Vector2(size.x/2+47,size.y-63)
	for j in 2:
		var p = c+Vector2(-93+186*j,0)
		var key = "boost" if j==0 else "jump"
		var ready = b.state=="active" and b.cooldowns[j]<=0 and not b.paused
		var rect = Rect2(p-Vector2(88,39),Vector2(176,78))
		var lit = (j==1 and game.aiming) or (j==0 and b.boost>0)
		panel(rect,false,Color("106656") if lit else SLATE)
		label(p-Vector2(0,17),t(key),18,CREAM if ready or lit else FADE,158)
		if b.cooldowns[j]>0:
			label(p+Vector2(0,11),ceili(b.cooldowns[j]),18,GOLD,100)
			var part = 1.0-b.cooldowns[j]/b.COOLDOWN[j]
			draw_rect(Rect2(rect.position+Vector2(12,65),Vector2(152*part,4)),GOLD)
		elif j==0:
			for i in [-1,0,1]:
				shape(p+Vector2(i*12,13),[-6,-10,0,-10,7,0,0,10,-6,10,1,0],GOLD if ready else FADE)
		else:
			var color = GOLD if ready else FADE
			shape(p+Vector2(0,13),[-20,10,-5,-12,1,-4,7,-10,21,10],color)
			shape(p+Vector2(0,13),[-12,10,-4,0,0,6,6,-3,14,10],SLATE)
		hits[key]=rect

func miniature(p,i):
	var colors = [
		[Color("84c8ce"),Color("60757b"),Color("7eae42"),Color("205447")],
		[Color("feb669"),Color("965846"),Color("dc722a"),Color("76392c")],
		[Color("9fb9dc"),Color("617799"),Color("d4e5f3"),Color("365276")],
		[Color("504267"),Color("623957"),Color("1e5352"),Color("081f32")]][i]
	cut(Rect2(p,Vector2(111,72)),6,colors[0],BRASS,1)
	draw_circle(p+Vector2(83,18),10,Color("ffeaaf"),true,-1,true)
	shape(p,[0,45,20,20,33,32,54,9,91,43,103,30,111,39,111,61,0,61],colors[1])
	shape(p,[40,24,54,9,69,23,56,19,50,24,49,20],CREAM)
	shape(p,[0,42,18,37,48,53,92,42,111,49,111,66,106,72,5,72,0,66],colors[2])
	for j in [16,28,92]:
		var h = 22 if j==28 else 32
		shape(p+Vector2(j,61),[-9,0,-5,-10,-8,-10,0,-h,8,-10,5,-10,9,0],colors[3])
	shape(p,[56,59,60,35,72,35,76,59],Color("ffe0ac"))
	shape(p,[57,35,66,25,75,35],RED)
	shape(p,[63,59,63,51,66,48,69,51,69,59],colors[3])
	if i==3:
		draw_circle(p+Vector2(87,15),8,colors[0],true,-1,true)
		for j in 6:
			var pt = p+Vector2(14+16*j,51+sin(j*1.6)*7)
			draw_circle(pt,7,Color("f38e2e60"),true,-1,true)
			gem(pt,3,GOLD)

func map_select():
	var c = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("03192193"))
	panel(Rect2(c-Vector2(373,306),Vector2(746,612)),false,INK,18)
	banner(c-Vector2(0,302))
	label(c-Vector2(0,222),t("game"),46,CREAM,656,true)
	rule(c-Vector2(217,178),171)
	rule(c+Vector2(217,-178),171)
	label(c-Vector2(0,178),t("choose"),21,GOLD,250)
	for i in game.LEVELS:
		var p = c+Vector2(0,-111+i*98)
		var locked = game.completed<i
		var current = game.level==i if game.b.paused else game.completed==i
		var rect = Rect2(p-Vector2(338,46),Vector2(676,92))
		panel(rect,current,SLATE,10)
		miniature(p-Vector2(321,36),i)
		var color = DARK if current else (FADE if locked else CREAM)
		label(p+Vector2(-190,-15),t("map%d"%i),25,color,291 if i==3 else 423,true,0)
		if i==3:
			label(p+Vector2(158,-15),t("challenge").to_upper(),14,DARK if current else GOLD,131)
		var caption = t("desc%d"%i)
		var resume = game.saves.has(i) or (game.b.paused and current)
		if resume:
			var number = game.b.wave if game.b.paused and current else game.saves[i].wave
			caption = "%s  ·  %s %d"%[t("resume"),t("wave"),number]
		label(p+Vector2(-190,18),caption,20,DARK if current else (GOLD if resume else FADE),418,false,0)
		var edge = p+Vector2(282,0)
		if locked:
			draw_arc(edge-Vector2(0,4),9,PI,TAU,32,FADE,4,true)
			cut(Rect2(edge-Vector2(14,5),Vector2(28,22)),4,FADE,INK,1)
			gem(edge+Vector2(0,5),4,SLATE)
		elif current or resume: play_mark(edge,DARK if current else GOLD)
		else:
			draw_polyline(PackedVector2Array([edge+Vector2(-13,0),edge+Vector2(-4,10),edge+Vector2(14,-12)]),GOLD,5,true)
		if not locked: hits["map%d"%i] = rect
	button("language",c+Vector2(209,263),Vector2(216,56),t("language"))
	draw_sound(c+Vector2(-279,263))
	label(c+Vector2(-193,263),t("sound"),19,CREAM,110)
	hits.sound = Rect2(c+Vector2(-316,234),Vector2(177,58))
	label(c+Vector2(-14,264),"%s   %d / %d"%[t("victoryCount"),game.completed,game.LEVELS],18,FADE,201)

func draw_sound(p):
	hits.sound = Rect2(p-Vector2(32,32),Vector2(64,64))
	shape(p,[-15,-5,-9,-5,-1,-12,-1,12,-9,5,-15,5],CREAM)
	if game.muted:
		for d in [-5,5]: draw_line(p+Vector2(4,d),p+Vector2(14,-d),Color("ff8970"),3,true)
	else:
		for r in [9,15]: draw_arc(p,r,-.72,.72,12,CREAM,2.4,true)

func report(b):
	hits.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("06161bc6"))
	var c = size/2
	var routes = b.route_counts()
	var kinds = b.preview()
	var rows = 5-kinds.count(0)
	var height = 265+64*rows
	var y = c.y-height/2
	panel(Rect2(c.x-413,y,826,height),false,SLATE,16)
	label(Vector2(c.x,y+46),t("army") if b.state=="ready" else t("remaining"),33,CREAM,600,true)
	rule(Vector2(c.x-210,y+93),196)
	rule(Vector2(c.x+210,y+93),196)
	label(Vector2(c.x,y+93),"%s %d / %d"%[t("wave"),b.wave,b.wave_count],20,GOLD,210)
	var left = c.x-375
	var entrance_x = [c.x-37] if routes.size()==1 else [c.x-100,c.x+20]
	label(Vector2(left+10,y+140),t("enemy"),18,FADE,180,false,0)
	for j in routes.size():
		label(Vector2(entrance_x[j],y+140),entrance(j),18,FADE,114)
	label(Vector2(c.x+160,y+140),t("health"),18,FADE,120)
	label(Vector2(c.x+302,y+140),t("loss"),18,FADE,145)
	var row = 0
	for k in 5:
		if kinds[k]==0: continue
		var line = y+196+row*64
		cut(Rect2(left,line-30,750,60),6,INK if row%2==0 else Color("14242d"),INK,0)
		draw_texture_rect(UNITS[k],Rect2(left+4,line-28,56,56),false)
		label(Vector2(left+69,line),t("unit%d"%k),21,GOLD if k==4 else CREAM,145,false,0)
		for j in routes.size():
			var count = routes[j][k]
			label(Vector2(entrance_x[j],line),str(count) if count else "–",22,GOLD if count else FADE,100)
		label(Vector2(c.x+160,line),str(b.max_health(k)),21,CREAM,90)
		label(Vector2(c.x+302,line),str(b.LEAK[k]),21,Color("ffb29c"),90)
		row+=1
	var footer = y+height-54
	label(Vector2(left+11,footer),t("reward"),22,CREAM,144,false,0)
	coin(Vector2(left+176,footer),12)
	label(Vector2(left+237,footer),"+%d"%b.wave_reward(b.wave),23,GOLD,90)
	button("report",Vector2(c.x+251,footer),Vector2(254,63),t("close"),true)
