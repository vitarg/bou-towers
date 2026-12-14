extends "res://painter.gd"
# Hero and ability markers use the same projected coordinates as the map.
const MINT = Color("7df4ab")
const LILAC = Color("e6c6ff")
const TEAL = Color("08705c")
const VIOLET = Color("77479e")
const AMBER = Color("ffdb79")
const COPPER = Color("993f16")
const ZELIMKHAN_PORTRAIT = preload("res://icons/hero0.png")
const HEROES = [
	{"name":"hero","skills":["boost","jump"],"aim":"move","ink":TEAL,"mark":MINT},
	{"name":"leyla","skills":["post","mist"],"aim":"mistPoint","ink":VIOLET,"mark":LILAC},
	{"name":"idris","skills":["chime","beacon"],"aim":"beaconPoint","ink":COPPER,"mark":AMBER},
]
var game

func t(key):
	return game.t(key)

func standard(p, kind, scale_by=1.0):
	var tint = HEROES[kind].ink
	var mark = HEROES[kind].mark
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
		if b.mist_time>0: roadblock(b)
		for point in b.posts: pennant(world.project(point),VIOLET,LILAC,b.post_time/b.POST_TIME)
	var p = world.project(b.hero,0.2)
	if not game.target.is_equal_approx(b.hero):
		var dest = world.project(game.target)
		var mark = HEROES[b.hero_kind].mark
		var start = world.project(b.hero.move_toward(game.target,.72)) if b.hero_kind==0 else p
		draw_dashed_line(start,dest,mark,3,7,true,true)
		draw_arc(dest,13,0,TAU,32,INK,5,true)
		draw_arc(dest,13,0,TAU,32,mark,3,true)
	if b.hero_kind!=0: standard(p,b.hero_kind)

func field(center, radius, tint, preview=false):
	var path = PackedVector2Array()
	for i in 64:
		path.append(game.world.project(center+Vector2.from_angle(i*TAU/64)*radius))
	if preview:
		draw_colored_polygon(path,Color(tint,.13))
		path.append(path[0])
		draw_polyline(path,Color(INK,.8),5,true)
		draw_polyline(path,tint,2.5,true)
	else:
		# Each pair of points is one dash on the map.
		draw_multiline(path,Color(INK,.7),4,true)
		draw_multiline(path,tint,2,true)

func aiming_guide(b, center):
	var radius = [b.HERO_RADIUS,b.MIST_RADIUS,b.BEACON_RADIUS][b.hero_kind]
	var tint = HEROES[b.hero_kind].mark
	field(center,radius,tint,true)
	var hub = game.world.project(center)
	if b.hero_kind==0:
		draw_dashed_line(game.world.project(b.hero.move_toward(center,.72)),hub,tint,3,7,true,true)
	gem(hub,14,INK)
	gem(hub,9,tint)
	gem(hub,4,INK)
	# Mark opponents currently in range.
	var ring = 16*game.world.marker_scale()
	for enemy in b.enemies:
		if enemy.pos.distance_squared_to(center)>radius*radius: continue
		var p = game.world.project(b.figure_pos(enemy),.1)
		draw_arc(p,ring,0,TAU,24,INK,5,true)
		draw_arc(p,ring,0,TAU,24,tint,2.4,true)

func workshop(b):
	var world = game.world
	if b.chime_time>0:
		field(b.hero,b.CHIME_RADIUS,AMBER)
		for pad in b.towers:
			var spot = b.map.pads[pad]
			if spot.distance_to(b.hero)>b.CHIME_RADIUS: continue
			var p = world.project(spot,world.tower_height(pad)+1.15)-Vector2(0,6)
			draw_circle(p,15,COPPER)
			draw_arc(p,15,-PI/2,-PI/2+TAU*b.chime_time/b.CHIME_TIME,30,AMBER,3,true)
			for i in [-1,1]:
				shape(p+Vector2(0,i*4),[-8,4,0,-3,8,4,8,-1,0,-8,-8,-1],AMBER)
	if b.beacon_time>0:
		field(b.beacon,b.BEACON_RADIUS,Color("ff9c6a"))
		pennant(world.project(b.beacon),COPPER,AMBER,b.beacon_time/b.BEACON_TIME)

func roadblock(b):
	field(b.mist,b.MIST_RADIUS,LILAC)
	var p = game.world.project(b.mist)
	draw_line(p-Vector2(28,0),p+Vector2(28,0),Color("20171399"),6,true)
	for x in [-21,21]:
		var foot = p+Vector2(x,0)
		draw_line(foot,foot-Vector2(0,33),INK,9,true)
		draw_line(foot,foot-Vector2(0,33),Color("b67c4e"),5,true)
	for y in [11,25]:
		var rail = p-Vector2(0,y)
		draw_line(rail-Vector2(30,0),rail+Vector2(30,0),INK,10,true)
		draw_line(rail-Vector2(29,0),rail+Vector2(29,0),Color("e1b478"),6,true)
	shape(p,[-9,-29,9,-29,9,-10,0,-4,-9,-10],VIOLET)
	draw_line(p-Vector2(0,27),p-Vector2(0,11),LILAC,4,true)
	draw_line(p-Vector2(27,0),p+Vector2(54*b.mist_time/b.MIST_TIME-27,0),LILAC,3,true)

func pennant(p, cloth, trim, remaining):
	draw_circle(p,13,Color(INK,.75))
	draw_arc(p,13,-PI/2,-PI/2+TAU*remaining,32,trim,3,true)
	draw_line(p,p-Vector2(0,42),INK,6,true)
	draw_line(p,p-Vector2(0,42),GOLD,3,true)
	shape(p,[1,-41,31,-31,1,-20],CREAM)
	shape(p,[2,-39,26,-31,2,-23],cloth)
	draw_line(p+Vector2(7,-36),p+Vector2(7,-26),trim,3,true)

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
				shape(p+Vector2(i*10,0),[-8,10,-8,-10,8,-4,-4,1,-4,10],color)
		"chime":
			shape(p,[-12,8,-8,1,-7,-7,0,-11,7,-7,8,1,12,8],color)
			draw_circle(p+Vector2(0,11),3,color)
			for side in [0,PI]:
				draw_arc(p,17,side-.55,side+.55,12,color,3,true)
		"beacon":
			shape(p,[-10,12,-10,-13,15,-5,-6,3,-6,12],color)
		"mist":
			for i in [-1,1]:
				draw_line(p+Vector2(i*11,-11),p+Vector2(i*11,12),color,4,true)
				draw_line(p+Vector2(-17,i*5),p+Vector2(17,i*5),color,4,true)

func hero_badge(p, kind, scale_by=1.0):
	if kind != 0:
		standard(p, kind, scale_by)
		return
	var center = p + Vector2(10, -24) * scale_by
	var radius = 34 * scale_by
	draw_circle(center, radius + 3 * scale_by, INK)
	draw_circle(center, radius, Color("0b3634"))
	draw_arc(center, radius, 0, TAU, 48, GOLD, 2.5 * scale_by, true)
	draw_arc(center, radius - 2.5 * scale_by, 0, TAU, 48, MINT, 1.5 * scale_by, true)
	var icon_size = 70 * scale_by
	draw_texture_rect(ZELIMKHAN_PORTRAIT, Rect2(center - Vector2(icon_size * .5, icon_size * .54), Vector2(icon_size, icon_size)), false)

func skills(b):
	var c = Vector2(size.x/2+47,size.y-63)
	if b.wave==1 and b.state=="ready":
		hits.heroes = Rect2(c-Vector2(181,39),Vector2(362,78))
		panel(hits.heroes)
		hero_badge(c+Vector2(-126,16),b.hero_kind,.77)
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
		var lit = (game.aiming or b.on_trail or b.mist_time>0 or b.beacon_time>0) if j==1 else (b.boost>0 or b.post_time>0 or b.chime_time>0)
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
		hero_badge(pt+Vector2(-120,-101),kind,.96)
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
