extends "res://shop_ui.gd"

var notice_text := ""
var notice_px := 0
var notice_rows := []
var notice_half_width := 0.0
var compact := false
var fps := 0
var fps_start := Time.get_ticks_msec()
var first_frame := Engine.get_frames_drawn()

const UNITS = [preload("res://icons/unit0.png"), preload("res://icons/unit1.png"), preload("res://icons/unit2.png"), preload("res://icons/unit3.png"), preload("res://icons/unit4.png")]

func _process(_delta):
	var now := Time.get_ticks_msec()
	var elapsed := now - fps_start
	if elapsed < 1000: return
	var frames := Engine.get_frames_drawn()
	var current := roundi(maxi(0,frames-first_frame) * 1000.0 / elapsed)
	fps_start = now
	first_frame = frames
	if current != fps:
		fps = current
		# Don't count the redraw caused by the counter on an idle screen.
		if OS.low_processor_usage_mode: first_frame += 1
		queue_redraw()

func _draw():
	draw_game()
	var box := Rect2(size.x-112,92,88,30)
	draw_colored_polygon(rim(box,6),Color("0d2021db"))
	label(box.get_center(),"%d FPS"%fps,18,CREAM,80)

func draw_game():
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
		if game.dialog=="transfer": game.transfer.draw(self)
		else: map_select()
		return
	if game.dialog=="routes":
		game.roads.draw(self,b)
		return
	compact = not DisplayServer.is_touchscreen_available() and get_window().size.y>=640
	if game.aiming and game.preview_point.is_finite(): aiming_guide(b,game.preview_point)
	markers(b)
	if game.level>0: hero_marker(b)
	header(b)
	wave_bar(b)
	if game.level>0 and game.selected<0 and not b.paused: skills(b)
	if game.aiming: notice(t(HEROES[b.hero_kind].aim) if game.toast == "" else t(game.toast))
	if game.selected >= 0:
		shop(b,game.selected)
	if game.toast=="" and game.level==0 and game.completed==0 and game.selected<0:
		first_steps(b)
	if game.toast != "" and not game.aiming:
		var extra = "   +%d"%game.reward if game.toast=="cleared" else ""
		notice(t(game.toast)+extra)
	if b.state in ["won","lost"]: outcome(b)
	if game.dialog == "help": help()
	if game.dialog == "keys": shortcuts(b)
	if game.dialog == "report": report(b)
	if game.dialog == "heroes": hero_select(b)
	if game.dialog == "restart": confirm_restart()

func header(b):
	var width = 283 if compact else 328
	var top = 22 if compact else 18
	var height = 58 if compact else 66
	var offset = 89 if compact else 98
	panel(Rect2(24,top,width,height))
	crest(Vector2(56 if compact else 61,51))
	var chapter = t("challenge") if game.level>=game.CHAPTERS else t("level")+" %d"%(game.level+1)
	label(Vector2(offset,38),chapter.to_upper(),13 if compact else 14,GOLD,188,false,0)
	label(Vector2(offset,60),t("map%d"%game.level),20 if compact else 23,CREAM,width-offset+10,true,0)
	var cx = size.x/2
	panel(Rect2(cx-195,top,390,height))
	hits.wave = Rect2(cx+65,18,130,66)
	heart(Vector2(cx-160,52))
	divider(Vector2(cx-65,51),36)
	coin(Vector2(cx-34,51),13)
	divider(Vector2(cx+65,51),36)
	var flag = Vector2(cx+96,51)
	draw_line(flag+Vector2(-10,-13),flag+Vector2(-10,14),GOLD,3,true)
	shape(flag,[-9,-10,-3,-12,7,-9,13,-10,11,-4,13,3,7,5,-3,2,-9,4],GOLD)
	var names = ["village","coins","wave"]
	var stats = [b.hp,b.gold,b.wave]
	for j in 3:
		var x = cx-134+127*j
		label(Vector2(x,38),t(names[j]).to_upper(),13,GOLD,77,false,0)
		var number_size = 22 if compact else 24
		label(Vector2(x,60),stats[j],number_size,Color("ffdb88") if j==1 else CREAM,77,false,0)
		if j!=1:
			var left = x+TEXT.get_string_size(str(stats[j]),0,-1,number_size).x+3
			label(Vector2(left,62),"/ %d"%(b.max_hp if j==0 else b.wave_count),16,FADE,44,false,0)
	var x = size.x-118
	panel(Rect2(x-160,21,254,58))
	draw_sound(Vector2(x-128,50))
	divider(Vector2(x-96,50))
	divider(Vector2(x+32,50))
	divider(Vector2(x-32,50))
	draw_arc(Vector2(x-64,50),13,0,TAU,32,CREAM,2,true)
	label(Vector2(x-64,49),"?",19,CREAM,22)
	hits.help = Rect2(x-96,18,64,64)
	for dx in [-22,-13]:
		shape(Vector2(x+dx,50),[0,-7,9,0,0,7],CREAM)
	label(Vector2(x+11,50),"%d×"%game.speed,18,CREAM,28)
	hits.speed = Rect2(x-32,18,64,64)
	if b.paused: play_mark(Vector2(x+62,50),GOLD)
	else:
		for dx in [57,69]:
			draw_line(Vector2(x+dx,40),Vector2(x+dx,60),CREAM,5,true)
	hits.pause = Rect2(x+32,18,62,64)

func wave_bar(b):
	var top = size.y-102
	var active = b.state=="active"
	var rect = Rect2(24,top,262,78)
	panel(rect)
	hits.report = rect
	divider(Vector2(222,top+39),40)
	var counts = b.preview()
	var total = counts.reduce(func(x, y): return x+y,0)
	var center = Vector2(253,top+39)
	if active:
		label(Vector2(123,top+23),t("remaining"),16,GOLD,176)
		label(Vector2(123,top+49),"%d / %d"%[b.remaining(),total],23,CREAM,176)
		draw_arc(center,22,-PI/2,-PI/2+TAU*(1-float(b.remaining())/total),48,GOLD,3,true)
	elif counts.count(0)==4:
		var kind = counts.find(total)
		draw_texture_rect(UNITS[kind],Rect2(37,top+11,56,56),false)
		label(Vector2(150,top+25),t("unit%d"%kind),18,FADE,121)
		label(Vector2(150,top+50),"× %d"%total,21,CREAM,121)
	else:
		var step = minf(54,158.0/(5-counts.count(0)))
		var x = 123-(4-counts.count(0))*step*.5
		for k in 5:
			if counts[k]==0: continue
			draw_texture_rect(UNITS[k],Rect2(x-18,top+5,37,37),false)
			label(Vector2(x,top+55),str(counts[k]),18,CREAM,31)
			x += step
	draw_circle(center,17,INK,true,-1,true)
	draw_arc(center,17,0,TAU,32,BRASS,1.5,true)
	label(center,"i",21,GOLD,24,true)
	if b.paused and game.selected<0:
		button("menu",Vector2(size.x/2-38,size.y-63),Vector2(189,77),t("menu"))
		button("restart" if game.saves.has(game.level) else "again",Vector2(size.x/2+167,size.y-63),Vector2(189,77),t("again"))
		button("pause",size-Vector2(156,63),Vector2(266,77),t("resume"),true)
		hits.unpause = Rect2(size.x-86,18,62,64)
	elif b.state=="ready" and not b.paused:
		var start_zone = Rect2(size-Vector2(288,102),Vector2(264,78))
		panel(start_zone,true)
		play_mark(start_zone.get_center()-Vector2(101,0),DARK)
		label(start_zone.get_center()+Vector2(13,0),t("start"),26,DARK,204,true)
		hits.start = start_zone

func entrance(j):
	if game.level in [4,5]: return t("north" if j==0 else "south")
	if game.level==3: return t("west" if j==0 else "east")
	return t("pass" if j==0 else "ford")

func markers(b):
	var world = game.world
	if not b.paused and game.selected == -1 and b.state == "ready" and world.zoom<1.2:
		var incoming = b.route_counts()
		# Keep the village flag and roof in view, even on the mirrored winter map.
		var village = world.project(b.map.village,5.1)
		village.x += (122 if b.map.village.x < 0 else -122) / get_window().content_scale_factor
		village.y = maxf(village.y,114)
		if game.level==3: village += Vector2(-30,60)
		var positions = [village]
		for path in b.map.paths: positions.append(world.project(path[0].lerp(path[1],0.5),2.1))
		for j in positions.size():
			var p = positions[j]
			if p.y<106 or p.y>size.y-95 or p.x < -10 or p.x>size.x+10: continue
			p.x = clampf(p.x,95,size.x-95)
			var w = 110 if j == 0 else 158
			panel(Rect2(p-Vector2(w/2,19),Vector2(w,38)),false,Color("20504a") if j==0 else Color("8b3e2c"),7)
			var caption = t("village") if not j else entrance(j-1)
			if j:
				hits["route%d"%(j-1)]=Rect2(p-Vector2(81,32),Vector2(162,64))
				var count = incoming[j-1].reduce(func(x, y): return x+y,0)
				caption += " · %d"%count
				label(p,caption,18,CREAM,w-16)
			else:
				var emblem = p-Vector2(31,0)
				shape(emblem,[-10,-7,0,-10,10,-7,8,4,0,11,-8,4],CREAM)
				shape(emblem,[-7,-5,0,-7,7,-5,6,3,0,8,-6,3],INK)
				gem(emblem,4)
				label(p+Vector2(12,0),caption,18,CREAM,66)
			shape(p,[-6,19,6,19,0,25],BRASS)
	for e in b.enemies:
		if e.hp == e.max_hp and e.kind<4: continue
		var point = world.project(b.figure_pos(e),2.4 if e.kind>2 else 1.65)
		if e.kind==4:
			panel(Rect2(point-Vector2(56,35),Vector2(112,29)),false,Color("773428"),6)
			label(point-Vector2(0,21),t("unit4"),16,CREAM,100)
		var width = 68 if e.kind==4 else 29
		draw_rect(Rect2(point-Vector2(width/2+1,3),Vector2(width+2,7)),INK)
		draw_rect(Rect2(point-Vector2(width/2,2),Vector2(width*float(e.hp)/e.max_hp,5)),Color("70dcdb") if e.slow>0 else Color("ee6543"))

# Advice follows actions. Starting early is allowed and the player can
# recover by building during the wave, including while paused.
static func opening_advice(b):
	if b.state not in ["ready","active"]: return ""
	if b.towers.is_empty():
		if b.gold<b.cost(0,1): return ""
		return "hint" if b.state=="ready" or b.paused else "buildLive"
	if b.wave!=1 or b.state!="ready": return ""
	if b.towers.size()==1 and b.gold>=b.cost(0,1): return "secondPad"
	return "" if b.paused else "beginNow"

func first_steps(b):
	var key = opening_advice(b)
	if key=="": return
	notice(t(key),not b.paused)
	if key=="beginNow" or game.world.zoom>1.2: return
	var index = 5 if b.towers.has(2) else 2
	var p = game.world.project(b.map.pads[index])
	var radius = 48*game.world.marker_scale()
	if p.y<235 or p.y>size.y-160: return
	for j in 4:
		var start = PI/2*j+0.12
		draw_arc(p,radius,start,start+1.33,30,INK,9,true)
		draw_arc(p,radius,start,start+1.33,30,GOLD,4,true)
	var point = p-Vector2(0,radius+16)
	shape(point,[-24,-17,0,-6,24,-17,24,-1,0,13,-24,-1],INK)
	shape(point,[-20,-12,0,-2,20,-12,20,-3,0,9,-20,-3],GOLD)

static func notice_lines(s: String) -> Array:
	# Two balanced lines keep long advice readable in a narrow landscape view.
	if TEXT.get_string_size(s,0,-1,23).x<=493: return [s]
	var lines = [s]
	var best = INF
	for i in s.length():
		if s[i]!=" ": continue
		var left = s.left(i)
		var right = s.substr(i+1)
		var width = maxf(TEXT.get_string_size(left,0,-1,23).x,TEXT.get_string_size(right,0,-1,23).x)
		if width<best:
			lines = [left,right]
			best = width
	return lines

func notice(s, opening=false):
	var px = 18 if compact else 21
	if s!=notice_text or notice_px!=px:
		notice_text = s
		notice_px = px
		notice_rows = notice_lines(s)
		notice_half_width = 100.0
		for line in notice_rows:
			notice_half_width = maxf(notice_half_width,TEXT.get_string_size(line,0,-1,px).x/2+19)
	var row_height = px+5
	var h = (42 if compact else 50)+(notice_rows.size()-1)*row_height
	var y = size.y-63-h/2 if opening else 96
	panel(Rect2(size.x/2-notice_half_width,y,notice_half_width*2,h),false,INK,8)
	for i in notice_rows.size():
		label(Vector2(size.x/2,y+(21 if compact else 25)+i*row_height),notice_rows[i],px,CREAM if opening else GOLD,notice_half_width*2-30)

func outcome(b):
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	panel(Rect2(p-Vector2(342,251),Vector2(684,430)),false,INK,16)
	banner(p-Vector2(0,231))
	var win = b.state=="won"
	var next = win and game.level+1 < game.LEVELS
	var heading = ["victory","victory","final","valleyWin","lakeWin","millWin"][game.level] if win else "lost"
	label(p-Vector2(0,150),t(heading),40,CREAM,618,true)
	var line = t("map%d"%game.level)
	if not win: line+="   ·   %s %d / %d"%[t("wave"),b.wave,b.wave_count]
	label(p-Vector2(0,104),line,23,GOLD,613)
	var stats = p-Vector2(0,31)
	panel(Rect2(stats-Vector2(304,46),Vector2(608,92)),false,SLATE,9)
	if win:
		var record = "newBest" if game.improved else "best"
		var captions = ["lives",record,"stopped","duration"]
		var values = ["%d / %d"%[b.hp,b.max_hp], str(game.profile.best.get(game.level,b.hp)),
			str(b.kills), "%d:%02d"%[int(b.time)/60,int(b.time)%60]]
		for j in 4:
			var pt = stats+Vector2(-225+150*j,0)
			if j: divider(pt-Vector2(75,0),48)
			label(pt-Vector2(0,17),t(captions[j]),17,MINT if j==1 else FADE,135)
			label(pt+Vector2(0,16),values[j],25,MINT if j==1 else CREAM,130)
		var summary = [t("unlocked")+" · "+t("hero"),t("unlocked")+" · "+t("leyla"),t("extra"),t("lakeOpen"),t("millOpen"),t("saved")][game.level]
		if not game.first_win: summary = t("saved")
		if game.save_error: summary = t("nosave")
		label(p+Vector2(0,48),summary,21,CREAM,619)
	else:
		var kind = b.greatest_threat()
		if kind>=0:
			draw_texture_rect(UNITS[kind],Rect2(stats-Vector2(263,36),Vector2(72,72)),false)
			label(stats-Vector2(174,19),t("threat"),18,FADE,250,false,0)
			label(stats-Vector2(174,-14),t("unit%d"%kind)+"  × %d"%b.breaches[kind],24,CREAM,254,true,0)
			divider(stats+Vector2(91,0),48)
			label(stats+Vector2(194,-17),t("stopped"),18,FADE,165)
			label(stats+Vector2(194,15),b.kills,25,CREAM,165)
			label(p+Vector2(0,48),t("tip%d"%kind),20,GOLD,624)
	button("menu",p+Vector2(-150,114),Vector2(280,70),t("menu"))
	var key = "next" if next else "again"
	if not win and game.saves.has(game.level):
		key = "retry"
		button("restart",p+Vector2(0,232),Vector2(252,59),t("again"))
	button(key,p+Vector2(150,114),Vector2(280,70),t("challenge" if next and game.level==2 else key),true)

func confirm_restart():
	hits.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("06161bc6"))
	var p = size/2
	panel(Rect2(p-Vector2(337,144),Vector2(674,288)),false,INK,16)
	label(p-Vector2(0,84),t("restartTitle"),32,CREAM,593,true)
	label(p-Vector2(0,21),t("restartNote"),20,FADE,602)
	button("restart",p+Vector2(-150,71),Vector2(265,70),t("cancel"),true)
	button("again",p+Vector2(150,71),Vector2(265,70),t("again"))

func help():
	hits.clear()
	var p = size/2
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	var rows = 8 if game.level>0 else 4
	var h = 118 + 25 * rows
	panel(Rect2(p-Vector2(491,h),Vector2(982,h*2)))
	label(p+Vector2(0,49-h),t("defend"),34,CREAM,790,true)
	rule(p+Vector2(0,91-h),218)
	for i in rows:
		var tint = CREAM if i < 4 else GOLD
		var key = "infoHint" if i==3 else "tutorial%d"%(i+1 if i<3 else i)
		if i>3 and game.b.hero_kind: key = HEROES[game.b.hero_kind].name+str(i)
		if i==7: key = "dragSkill"
		label(p+Vector2(0,126-h+i*50),t(key),24,tint,923)
	if OS.has_feature("pc") or OS.has_feature("web"):
		button("keys",p+Vector2(-134,h-59),Vector2(242,65),t("keys"))
		button("help",p+Vector2(134,h-59),Vector2(242,65),t("close"),true)
	else:
		button("help",p+Vector2(0,h-59),Vector2(220,65),t("close"),true)

func shortcuts(b):
	hits.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("08151bc0"))
	var c = size/2
	var left = [["Enter","start"], ["Space","pause"], ["Tab","army"], ["F","speed"],
		["M","sound"], ["R","overview"], ["H","help"]]
	var right = [["1","tower0"], ["2","tower1"], ["3","tower2"], ["U","upgrade"]]
	if game.level>0:
		var abilities = HEROES[b.hero_kind].skills
		right.append(["Q",abilities[0]])
		right.append(["W",abilities[1]])
	if OS.has_feature("pc"): right.append(["F11","fullscreen"])
	panel(Rect2(c-Vector2(491,299),Vector2(982,598)))
	label(c-Vector2(0,245),t("keys"),34,CREAM,790,true)
	rule(c-Vector2(0,203),218)
	for j in 2:
		var col = right if j else left
		for i in col.size():
			var p = c+Vector2(-389+j*450,-158+54*i)
			panel(Rect2(p-Vector2(54,21),Vector2(108,42)),false,INK,7)
			label(p,col[i][0],21,GOLD,95)
			label(p+Vector2(78,0),t(col[i][1]),22,CREAM,300,false,HORIZONTAL_ALIGNMENT_LEFT)
	button("help",c+Vector2(-134,239),Vector2(242,65),t("back"))
	button("keys",c+Vector2(134,239),Vector2(242,65),t("close"),true)

func miniature(p,i):
	var colors = [
		[Color("84c8ce"),Color("60757b"),Color("7eae42"),Color("205447")],
		[Color("feb669"),Color("965846"),Color("dc722a"),Color("76392c")],
		[Color("9fb9dc"),Color("617799"),Color("d4e5f3"),Color("365276")],
		[Color("504267"),Color("623957"),Color("1e5352"),Color("081f32")],
		[Color("87d3dd"),Color("516d8c"),Color("90bc5d"),Color("237460")],
		[Color("ffa870"),Color("665586"),Color("e1ac45"),Color("4a5650")]][i]
	cut(Rect2(p,Vector2(111,72)),6,colors[0],BRASS,1)
	draw_circle(p+Vector2(83,18),10,Color("ffeaaf"),true,-1,true)
	shape(p,[0,45,20,20,33,32,54,9,91,43,103,30,111,39,111,61,0,61],colors[1])
	shape(p,[40,24,54,9,69,23,56,19,50,24,49,20],CREAM)
	shape(p,[0,42,18,37,48,53,92,42,111,49,111,66,106,72,5,72,0,66],colors[2])
	if i==4:
		shape(p,[0,52,30,43,61,55,111,51,111,66,106,72,5,72,0,66],Color("2484a2"))
		for j in 4:
			var v = p+Vector2(12+j*23,62+sin(j*3.4)*6)
			draw_line(v,v+Vector2(14,0),Color("95e6df"),2)
	for j in [16,28,92]:
		var h = 22 if j==28 else 32
		shape(p+Vector2(j,61),[-9,0,-5,-10,-8,-10,0,-h,8,-10,5,-10,9,0],colors[3])
		if i==4:
			draw_circle(p+Vector2(j,45),9,Color("f3bbbf"),true,-1,true)
			draw_circle(p+Vector2(j-3,41),6,Color("ffdad4"),true,-1,true)
	shape(p,[56,59,60,35,72,35,76,59],Color("ffe0ac"))
	shape(p,[57,35,66,25,75,35],RED)
	shape(p,[63,59,63,51,66,48,69,51,69,59],colors[3])
	if i==5:
		shape(p,[0,55,33,51,59,61,97,56,111,59,111,66,106,72,5,72,0,66],Color("207883"))
		var hub = p+Vector2(49,51)
		draw_circle(hub,17,INK,true,-1,true)
		draw_arc(hub,14,0,TAU,32,GOLD,3,true)
		for j in 8:
			draw_line(hub,hub+Vector2.from_angle(j*PI/4)*15,BRASS,2.4,true)
		draw_circle(hub,4,CREAM,true,-1,true)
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
	label(c-Vector2(0,223),t("game"),44,CREAM,647,true)
	for j in 2:
		var selected = game.challenges==(j==1)
		var x = c.x-170+340*j
		var point = Vector2(x,c.y-145)
		var rect = Rect2(point-Vector2(165,32),Vector2(330,64))
		var amount = game.LEVELS-game.CHAPTERS if j else game.CHAPTERS
		var won = maxi(0,game.completed-game.CHAPTERS) if j else mini(game.CHAPTERS,game.completed)
		var key = "challenges" if j else "chapters"
		var ink = GOLD if selected else FADE
		cut(rect,9,Color("353638") if selected else SLATE,BRASS if selected else Color("374748"),1.8)
		label(point-Vector2(32,0),t(key),23,ink,205,true)
		label(point+Vector2(112,0),"%d / %d"%[won,amount],18,ink,74)
		hits[key]=rect
	var first = game.CHAPTERS if game.challenges else 0
	var last = game.LEVELS if game.challenges else game.CHAPTERS
	for i in range(first,last):
		var p = c+Vector2(0,-53+(i-first)*107)
		var locked = game.completed<i
		var current = game.level==i if game.b.paused else game.completed==i
		var rect = Rect2(p-Vector2(338,46),Vector2(676,92))
		panel(rect,current,SLATE,10)
		miniature(p-Vector2(321,36),i)
		var color = DARK if current else (FADE if locked else CREAM)
		label(p+Vector2(-190,-15),t("map%d"%i),25,color,421,true,0)
		var caption = t("desc%d"%i)
		if locked and game.challenges:
			caption = t(["challengeLock","lakeLock","millLock"][i-game.CHAPTERS])
		var live = game.paused_battle(i)
		var resume = game.saves.has(i) or live!=null
		if resume:
			var number = live.wave if live else game.saves[i].wave
			caption = "%s  ·  %s %d"%[t("resume" if live else "restoreWave"),t("wave"),number]
		label(p+Vector2(-190,18),caption,20,DARK if current else (GOLD if resume else FADE),418,false,0)
		var edge = p+Vector2(282,0)
		if locked:
			draw_arc(edge-Vector2(0,4),9,PI,TAU,32,FADE,4,true)
			cut(Rect2(edge-Vector2(14,5),Vector2(28,22)),4,FADE,INK,1)
			gem(edge+Vector2(0,5),4,SLATE)
		elif current or resume: play_mark(edge,DARK if current else GOLD)
		elif game.profile.best.has(i):
			heart(edge-Vector2(22,0))
			label(edge+Vector2(15,0),game.profile.best[i],23,CREAM,43)
		else:
			draw_polyline(PackedVector2Array([edge+Vector2(-13,0),edge+Vector2(-4,10),edge+Vector2(14,-12)]),GOLD,5,true)
		if not locked: hits["map%d"%i] = rect
	button("language",c+Vector2(209,263),Vector2(216,56),t("language"))
	draw_sound(c+Vector2(-279,263))
	label(c+Vector2(-193,263),t("sound"),19,CREAM,110)
	hits.sound = Rect2(c+Vector2(-316,234),Vector2(177,58))
	button("transfer",c+Vector2(-14,263),Vector2(209,56),t("transfer"))
	if game.save_error:
		label(c+Vector2(0,335),t("nosave"),21,Color("ff9880"),652)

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
	var hint = b.advice()
	var height = 265+64*rows+(52 if hint else 0)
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
	if hint: label(Vector2(c.x,footer-71),t(hint),21,GOLD,739)
	label(Vector2(left+11,footer),t("reward"),22,CREAM,144,false,0)
	coin(Vector2(left+176,footer),12)
	label(Vector2(left+237,footer),"+%d"%b.wave_reward(b.wave),23,GOLD,90)
	button("routes",Vector2(c.x+13,footer),Vector2(185,63),t("roads"))
	button("report",Vector2(c.x+249,footer),Vector2(226,63),t("close"),true)
