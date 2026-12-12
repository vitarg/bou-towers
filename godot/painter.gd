extends Control
## Canvas primitives in design pixels. All input zones share the same coordinates.
const HEADING = preload("res://fonts/notoserif-game.ttf")
const TEXT = preload("res://fonts/notosans-game.ttf")
const CREAM = Color("fff3d4")
const GOLD = Color("f5c773")
const BRASS = Color("bd8c50")
const INK = Color("101d24")
const SLATE = Color("192b33")
const FADE = Color("abb8b4")
const DARK = Color("36231c")
const SOFT = Color("08131677")
const RED = Color("a13c2a")
var hits = {}
var barriers = []

func action_at(point):
	if hits.has("close") and hits.close.has_point(point): return "close"
	for id in hits.keys():
		if hits[id].has_point(point): return id
	for rect in barriers:
		if rect.has_point(point): return "block"
	return ""

func label(p, value, px=20, tint=CREAM, width=220, serif=false, align=HORIZONTAL_ALIGNMENT_CENTER):
	var f = HEADING if serif else TEXT
	var s = str(value)
	var fs = int(px)
	while fs > 12 and f.get_string_size(s,0,-1,fs).x > width:
		fs -= 1
	var x = p.x - width*0.5 if align == HORIZONTAL_ALIGNMENT_CENTER else p.x
	var y = p.y + (f.get_ascent(fs) - f.get_descent(fs))*0.5
	draw_string(f, Vector2(x,y).round(), s, align, width, fs, tint)

func shape(p, pts, tint, scale_by=1.0):
	var poly = PackedVector2Array()
	for i in range(0,pts.size(),2):
		poly.append(p + Vector2(pts[i],pts[i+1])*scale_by)
	draw_colored_polygon(poly, tint)

func cut(rect, d, fill, border, thick=1.5):
	var w = rect.size.x
	var h = rect.size.y
	var p = rect.position
	var poly = PackedVector2Array([p+Vector2(d,0),p+Vector2(w-d,0),p+Vector2(w,d),p+Vector2(w,h-d),
		p+Vector2(w-d,h),p+Vector2(d,h),p+Vector2(0,h-d),p+Vector2(0,d)])
	draw_colored_polygon(poly,fill)
	if thick:
		poly.append(poly[0])
		draw_polyline(poly,border,thick,true)

func panel(rect, hot=false, fill=SLATE, corner=10):
	barriers.append(rect)
	var shadow = rect.grow(2)
	shadow.position.y += 4
	cut(shadow, corner+2, SOFT, INK, 0)
	cut(rect,corner,Color("68371a") if hot else INK,GOLD if hot else BRASS,2)
	cut(rect.grow(-4),corner-2,Color("f6b548") if hot else fill,Color("fff0ba") if hot else Color("ffffff18"),1)
	draw_line(rect.position+Vector2(corner,1),rect.position+Vector2(rect.size.x-corner,1),Color("fff0b585"),1)
	if hot:
		var top = rect.grow(-6)
		top.size.y *= 0.48
		cut(top, 4, Color("fff4b73d"),GOLD,0)

func gem(p,r=4,tint=GOLD):
	shape(p,[0,-1,1,0,0,1,-1,0],tint,r)

func divider(p, h=26):
	draw_line(p-Vector2(0,h/2),p+Vector2(0,h/2),BRASS,1.3,true)
	gem(p,4,BRASS)

func rule(p,w):
	draw_line(p-Vector2(w/2,0),p+Vector2(w/2,0),BRASS,1,true)
	for j in [-1,0,1]:
		gem(p+Vector2(j*14,0),6 if j==0 else 4)
		gem(p+Vector2(j*14,0),3 if j==0 else 2,SLATE)

func banner(p, s=1.0):
	shape(p,[-30,-50,30,-50,30,31,0,48,-30,31],Color("401f1b"),s)
	shape(p,[-28,-50,28,-50,28,29,0,46,-28,29],GOLD,s)
	shape(p,[-26,-50,26,-50,26,28,0,44,-26,28],RED,s)
	shape(p,[-21,-50,0,-50,0,43,-21,31],Color("702825a0"),s)
	for j in [-21,21]:
		draw_dashed_line(p+Vector2(j,-45)*s,p+Vector2(j,23)*s,BRASS,1.6,4)
	shape(p,[-13,19,-9,-9,9,-9,13,19,4,19,4,11,0,8,-4,11,-4,19],GOLD,s)
	shape(p,[-15,-11,0,-26,15,-11],GOLD,s)
	gem(p+Vector2(0,-29)*s,2.4*s)
	draw_rect(Rect2(p+Vector2(-2,-5)*s,Vector2(4,7)*s),RED)

func coin(p,r):
	draw_circle(p+Vector2(0,1),r+1,Color("77401d"),true,-1,true)
	draw_circle(p,r,Color("ffde83"),true,-1,true)
	draw_circle(p,r*.78,Color("d98728"),true,-1,true)
	gem(p,r*.57,Color("fff1a7"))

func heart(p):
	var pts = [-16,-5,-14,-11,-10,-14,-5,-14,0,-9,5,-14,10,-14,14,-11,16,-5,15,0,0,14,-15,0]
	shape(p,pts,GOLD)
	shape(p,pts,Color("d3493e"),.88)
	draw_circle(p+Vector2(-7,-7),2.6,Color("ffa268"))

func play_mark(p, c=CREAM):
	shape(p,[-7,-11,10,0,-7,11],c)

func button(id, center, extent, caption, hot=false):
	var rect = Rect2(center-extent/2,extent)
	panel(rect,hot)
	hits[id]=rect
	label(center,caption,24,DARK if hot else CREAM,extent.x-24,true)

func circle(p,r,fill):
	draw_circle(p+Vector2(0,3),r+3,SOFT,true,-1,true)
	draw_circle(p,r+2,GOLD,true,-1,true)
	draw_circle(p,r,INK,true,-1,true)
	draw_circle(p,r-4,fill,true,-1,true)
