extends "res://painter.gd"
# Hero and ability markers use the same projected coordinates as the map.
const MINT = Color("7df4ab")
const LILAC = Color("e6c6ff")
const TEAL = Color("08705c")
const VIOLET = Color("77479e")
var game

func t(key):
	return game.t(key)

func standard(p, kind, scale_by=1.0, active=false):
	var tint = VIOLET if kind else TEAL
	var mark = GOLD if active else (LILAC if kind else MINT)
	draw_circle(p,19*scale_by,Color("082f2db3"))
	draw_arc(p,18*scale_by,0,TAU,48,mark,3,true)
	draw_line(p,p-Vector2(0,58)*scale_by,INK,6*scale_by,true)
	draw_line(p,p-Vector2(0,58)*scale_by,GOLD,3*scale_by,true)
	shape(p,[0,-55,35,-55,27,-42,35,-29,0,-29],GOLD,scale_by)
	shape(p,[2,-53,31,-53,24,-42,31,-31,2,-31],tint,scale_by)
	var pt = p + Vector2(13,-42)*scale_by
	if kind:
		for j in [-1,1]: gem(pt+Vector2(4*j,0)*scale_by,5*scale_by,mark)
	else:
		gem(pt,7*scale_by,mark)
		gem(pt,3*scale_by,SLATE)
	gem(p-Vector2(0,59)*scale_by,5*scale_by)

func hero_marker(b):
	var world = game.world
	if b.hero_kind:
		if b.mist_time>0: haze(b)
		for point in b.posts: outpost(world.project(point), b.post_time)
	var p = world.project(b.hero,0.2)
	if not game.target.is_equal_approx(b.hero):
		var dest = world.project(game.target)
		var mark = LILAC if b.hero_kind else MINT
		draw_dashed_line(p,dest,mark,3,7,true,true)
		draw_arc(dest,13,0,TAU,32,INK,5,true)
		draw_arc(dest,13,0,TAU,32,mark,3,true)
	standard(p,b.hero_kind,1.0,b.boost>0)

func haze(b):
	var w = game.world
	var path = PackedVector2Array()
	for i in 64:
		path.append(w.project(b.mist+Vector2.from_angle(i*TAU/64)*b.MIST_RADIUS))
	var alpha = minf(1.0,b.mist_time*2.0)
	draw_colored_polygon(path,Color("754bb341")*Color(1,1,1,alpha))
	path.append(path[0])
	draw_polyline(path,Color("573978"),4,true)
	draw_polyline(path,Color(LILAC,alpha),2,true)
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
		label(c-Vector2(0,15),t("leyla" if b.hero_kind else "hero"),22,CREAM,211,true)
		label(c+Vector2(0,15),t("heroes"),18,GOLD,211)
		play_mark(c+Vector2(139,0),GOLD)
		return
	for j in 2:
		var p = c+Vector2(-93+186*j,0)
		var key = ["boost","jump"][j]
		var name_key = ["post","mist"][j] if b.hero_kind else key
		var ready = b.state=="active" and b.cooldowns[j]<=0 and not b.paused
		var rect = Rect2(p-Vector2(88,39),Vector2(176,78))
		var lit = (game.aiming or b.mist_time>0) if j==1 else (b.boost>0 or b.post_time>0)
		panel(rect,false,(VIOLET if b.hero_kind else TEAL) if lit else SLATE)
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
	panel(Rect2(c-Vector2(492,279),Vector2(984,558)),false,INK,18)
	label(c-Vector2(0,222),t("heroes"),34,CREAM,760,true)
	rule(c-Vector2(333,222),180)
	rule(c+Vector2(333,-222),180)
	for kind in 2:
		var pt = c+Vector2(-232+464*kind,0)
		var tint = LILAC if kind else MINT
		var locked = kind and game.completed<2
		var selected = kind==b.hero_kind
		panel(Rect2(pt-Vector2(218,173),Vector2(436,346)),false,SLATE)
		standard(pt+Vector2(-150,-91),kind,.95)
		label(pt+Vector2(16,-112),t("leyla" if kind else "hero"),29,tint,258,true)
		for j in 2:
			var key = (["post","mist"] if kind else ["boost","jump"])[j]
			var row = pt+Vector2(0,-42+j*80)
			skill_glyph(row-Vector2(166,-11),key,GOLD)
			label(row-Vector2(127,0),t(key),21,CREAM,294,false,0)
			label(row+Vector2(-127,27),t(key+"Note"),18,FADE,321,false,0)
		var action = pt+Vector2(0,122)
		if locked:
			label(action,t("heroLock"),20,FADE,382)
		else:
			var caption = ("chosenF" if kind else "chosen") if selected else "select"
			button("hero%d"%kind,action,Vector2(291,62),t(caption),not selected)
	button("heroes",c+Vector2(0,223),Vector2(239,62),t("close"))
