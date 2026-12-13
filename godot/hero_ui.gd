extends "res://painter.gd"
# Hero and ability markers use the same projected coordinates as the map.
const MINT = Color("7df4ab")
const LILAC = Color("e6c6ff")
const TEAL = Color("08705c")
const VIOLET = Color("77479e")
const AMBER = Color("ffdb79")
const COPPER = Color("993f16")
const HEROES = [
	{"name":"hero","skills":["boost","jump"],"aim":"move","ink":TEAL,"mark":MINT},
	{"name":"leyla","skills":["post","mist"],"aim":"mistPoint","ink":VIOLET,"mark":LILAC},
	{"name":"idris","skills":["chime","beacon"],"aim":"beaconPoint","ink":COPPER,"mark":AMBER},
]
var game

func t(key):
	return game.t(key)

func standard(p, kind, scale_by=1.0, active=false):
	var tint = HEROES[kind].ink
	var mark = GOLD if active else HEROES[kind].mark
	draw_circle(p,19*scale_by,Color("082f2db3"))
	draw_arc(p,18*scale_by,0,TAU,48,mark,3,true)
	draw_line(p,p-Vector2(0,58)*scale_by,INK,6*scale_by,true)
	draw_line(p,p-Vector2(0,58)*scale_by,GOLD,3*scale_by,true)
	shape(p,[0,-55,35,-55,27,-42,35,-29,0,-29],GOLD,scale_by)
	shape(p,[2,-53,31,-53,24,-42,31,-31,2,-31],tint,scale_by)
	var pt = p + Vector2(13,-42)*scale_by
	if kind==2:
		shape(pt,[-8,6,-6,-3,-3,-3,-3,-8,3,-8,3,-3,6,-3,8,6],mark,scale_by)
		shape(pt,[-2,6,-2,1,2,1,2,6],tint,scale_by)
	elif kind==1:
		for j in [-1,1]: gem(pt+Vector2(4*j,0)*scale_by,5*scale_by,mark)
	else:
		gem(pt,7*scale_by,mark)
		gem(pt,3*scale_by,SLATE)
	gem(p-Vector2(0,59)*scale_by,5*scale_by)

func hero_marker(b):
	var world = game.world
	if b.hero_kind==b.IDRIS:
		workshop(b)
	elif b.hero_kind==b.LEYLA:
		if b.mist_time>0: haze(b)
		for point in b.posts: outpost(world.project(point), b.post_time)
	var p = world.project(b.hero,0.2)
	if not game.target.is_equal_approx(b.hero):
		var dest = world.project(game.target)
		var mark = HEROES[b.hero_kind].mark
		draw_dashed_line(p,dest,mark,3,7,true,true)
		draw_arc(dest,13,0,TAU,32,INK,5,true)
		draw_arc(dest,13,0,TAU,32,mark,3,true)
	standard(p,b.hero_kind,1.0,b.boost>0)

func field(center, radius, tint, edge, seconds):
	var path = PackedVector2Array()
	for i in 64:
		path.append(game.world.project(center+Vector2.from_angle(i*TAU/64)*radius))
	var alpha = minf(1.0,seconds*2.0)
	draw_colored_polygon(path,tint*Color(1,1,1,alpha))
	path.append(path[0])
	draw_polyline(path,Color(INK,alpha*.8),5,true)
	draw_polyline(path,Color(edge,alpha),2.5,true)

func aiming_guide(b, center):
	var radius = [b.HERO_RADIUS,b.MIST_RADIUS,b.BEACON_RADIUS][b.hero_kind]
	var tint = HEROES[b.hero_kind].mark
	field(center,radius,Color(tint,.13),tint,1.0)
	var hub = game.world.project(center)
	gem(hub,14,INK)
	gem(hub,9,tint)
	gem(hub,4,INK)
	# Mark opponents currently in range. The cast itself still uses battle time.
	var ring = 16*game.world.marker_scale()
	for enemy in b.enemies:
		if enemy.pos.distance_squared_to(center)>radius*radius: continue
		var p = game.world.project(b.figure_pos(enemy),.1)
		draw_arc(p,ring,0,TAU,24,INK,5,true)
		draw_arc(p,ring,0,TAU,24,tint,2.4,true)

func workshop(b):
	var world = game.world
	if b.chime_time>0:
		field(b.hero,b.CHIME_RADIUS,Color("ffc03526"),AMBER,b.chime_time)
		for pad in b.towers:
			var spot = b.map.pads[pad]
			if spot.distance_to(b.hero)>b.CHIME_RADIUS: continue
			var p = world.project(spot,world.tower_height(pad)+1.15)-Vector2(0,6+3*sin(6*b.time))
			draw_circle(p,15,COPPER)
			draw_arc(p,15,-PI/2,-PI/2+TAU*b.chime_time/b.CHIME_TIME,30,AMBER,3,true)
			for i in [-1,1]:
				shape(p+Vector2(0,i*4),[-8,4,0,-3,8,4,8,-1,0,-8,-8,-1],AMBER)
	if b.beacon_time>0:
		field(b.beacon,b.BEACON_RADIUS,Color("ff693634"),Color("ff9c6a"),b.beacon_time)
		var pin = world.project(b.beacon)
		draw_arc(pin,20,-PI/2,-PI/2+TAU*b.beacon_time/b.BEACON_TIME,48,CREAM,3,true)
		var light = pin-Vector2(0,48)
		draw_line(pin,light,COPPER,5,true)
		draw_line(pin,light,CREAM,2,true)
		gem(light,18,COPPER)
		gem(light,11,AMBER)
		gem(light,6,CREAM)

func haze(b):
	var w = game.world
	field(b.mist,b.MIST_RADIUS,Color("754bb341"),LILAC,b.mist_time)
	var alpha = minf(1.0,b.mist_time*2.0)
	for j in 17:
		var v = Vector2.from_angle(j*2.4+b.time*.33)*sqrt((j+.5)/17.0)*2.65
		var p = w.project(b.mist+v,.2)
		draw_line(p-Vector2(15,0),p+Vector2(15,0),Color(.96,.82,1,alpha*.3),4,true)
		gem(p+Vector2(0,sin(j+b.time)*8),3,Color(LILAC,alpha))

func outpost(p, seconds):
	draw_circle(p,16,Color("281332b5"))
	draw_arc(p,16,0,TAU*seconds/6.0,34,LILAC,3,true)
	shape(p,[-11,1,-6,-29,6,-29,11,1],INK)
	shape(p,[-7,-1,-4,-27,4,-27,7,-1],VIOLET)
	gem(p-Vector2(0,29),13,GOLD)
	gem(p-Vector2(0,29),9,INK)
	gem(p-Vector2(0,29),6,LILAC)

func skill_glyph(p, key, color):
	match key:
		"boost":
			for i in [-1,0,1]:
				shape(p+Vector2(i*12,0),[-6,-10,0,-10,7,0,0,10,-6,10,1,0],color)
		"jump":
			shape(p,[-20,10,-5,-12,1,-4,7,-10,21,10],color)
			shape(p,[-12,10,-4,0,0,6,6,-3,14,10],SLATE)
		"post":
			for i in [-1,1]:
				var pin = p+Vector2(i*10,1)
				gem(pin-Vector2(0,6),7,color)
				draw_line(pin-Vector2(0,2),pin+Vector2(0,9),color,4,true)
		"chime":
			shape(p,[-12,8,-8,1,-7,-7,0,-11,7,-7,8,1,12,8],color)
			draw_circle(p+Vector2(0,11),3,color)
			for side in [0,PI]:
				draw_arc(p,17,side-.55,side+.55,12,color,3,true)
		"beacon":
			gem(p-Vector2(0,5),10,color)
			draw_line(p,p+Vector2(0,12),color,4,true)
			draw_arc(p+Vector2(0,7),14,.22,PI-.22,18,color,3,true)
		"mist":
			for i in 3:
				var pos = p+Vector2(5 if i==1 else 0,(i-1)*8)
				draw_line(pos-Vector2(16,0),pos+Vector2(16,0),color,3,true)
				gem(pos+Vector2(16,0),4,color)

func skills(b):
	var c = Vector2(size.x/2+47,size.y-63)
	if b.wave==1 and b.state=="ready":
		hits.heroes = Rect2(c-Vector2(181,39),Vector2(362,78))
		panel(hits.heroes)
		standard(c+Vector2(-126,16),b.hero_kind,.77)
		label(c-Vector2(0,15),t(HEROES[b.hero_kind].name),22,CREAM,211,true)
		label(c+Vector2(0,15),t("heroes"),18,GOLD,211)
		play_mark(c+Vector2(139,0),GOLD)
		return
	for j in 2:
		var p = c+Vector2(-93+186*j,0)
		var key = ["boost","jump"][j]
		var name_key = HEROES[b.hero_kind].skills[j]
		var ready = b.state=="active" and b.cooldowns[j]<=0 and not b.paused
		var rect = Rect2(p-Vector2(88,39),Vector2(176,78))
		var lit = (game.aiming or b.mist_time>0 or b.beacon_time>0) if j==1 else (b.boost>0 or b.post_time>0 or b.chime_time>0)
		panel(rect,false,HEROES[b.hero_kind].ink if lit else SLATE)
		label(p-Vector2(0,17),t(name_key),18,CREAM if ready or lit else FADE,158)
		if b.cooldowns[j]>0:
			label(p+Vector2(0,11),ceili(b.cooldowns[j]),18,GOLD,100)
			var part = 1.0-b.cooldowns[j]/b.COOLDOWN[j]
			draw_rect(Rect2(rect.position+Vector2(12,65),Vector2(152*part,4)),GOLD)
		else:
			skill_glyph(p+Vector2(0,13),name_key,GOLD if ready else FADE)
		hits[key]=rect

func hero_select(b):
	hits.clear()
	draw_rect(Rect2(Vector2.ZERO,size),Color("06161bc6"))
	var c = size/2
	panel(Rect2(c-Vector2(607,291),Vector2(1214,582)),false,INK,18)
	label(c-Vector2(0,237),t("heroes"),34,CREAM,566,true)
	for side in [-1,1]: rule(c+Vector2(385*side,-237),238)
	for kind in HEROES.size():
		var entry = HEROES[kind]
		var pt = c+Vector2(390*(kind-1),0)
		var locked = not b.hero_unlocked(kind,game.completed)
		var selected = kind==b.hero_kind
		panel(Rect2(pt-Vector2(187,182),Vector2(374,364)),false,SLATE)
		standard(pt+Vector2(-120,-101),kind,.96)
		label(pt+Vector2(21,-122),t(entry.name),29,entry.mark,236,true)
		for j in 2:
			var key = entry.skills[j]
			var row = pt+Vector2(0,-55+j*81)
			skill_glyph(row-Vector2(135,0),key,GOLD)
			label(row+Vector2(15,0),t(key),22,CREAM,238,true)
			label(row+Vector2(0,33),t(key+"Note"),19,FADE,342)
		var action = pt+Vector2(0,128)
		if locked:
			label(action,t("idrisLock" if kind==b.IDRIS else "heroLock"),20,FADE,341)
		else:
			var caption = ("chosenF" if kind==b.LEYLA else "chosen") if selected else "select"
			button("hero%d"%kind,action,Vector2(294,65),t(caption),not selected)
	button("heroes",c+Vector2(0,235),Vector2(251,65),t("close"))
