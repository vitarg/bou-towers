extends Control
## Canvas primitives in design pixels. All input zones share the same coordinates.
const HEADING = preload("res://fonts/notoserif-game.ttf")
const TEXT = preload("res://fonts/notosans-game.ttf")
const CREAM = Color("fff1d2")
const GOLD = Color("efc682")
const BRASS = Color("b59860")
const INK = Color("0d2021")
const SLATE = Color("1b302f")
const FADE = Color("c3ccbd")
const DARK = Color("35230f")
const SOFT = Color("08131677")
const RED = Color("a13c2a")
var hits = {}
var barriers = []

func action_at(point):
	if hits.has("close") and hits.close.has_point(point): return "close"
	if hits.has("wave") and hits.wave.has_point(point): return "report"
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

func rim(rect: Rect2, radius: float) -> PackedVector2Array:
	var points := PackedVector2Array()
	var inset := rect.grow(-radius)
	var corners := [inset.position, Vector2(inset.end.x,inset.position.y), inset.end, Vector2(inset.position.x,inset.end.y)]
	for i in 4:
		for step in 4:
			points.append(corners[i]+Vector2.from_angle(PI+i*PI/2+step*PI/6)*radius)
	return points

func panel(rect, hot=false, fill=SLATE, corner=10):
	barriers.append(rect)
	var edge := rim(rect,corner)
	var shadow = rect.grow(1)
	shadow.position.y += 3
	draw_colored_polygon(rim(shadow,corner+1),SOFT)
	var top = Color("ffdb88") if hot else fill.lightened(.035)
	var bottom = Color("e4a344") if hot else fill.darkened(.24)
	var colors := PackedColorArray()
	for point in edge:
		colors.append(top.lerp(bottom,(point.y-rect.position.y)/rect.size.y))
	draw_polygon(edge,colors)
	edge.append(edge[0])
	draw_polyline(edge,Color("ffde8d") if hot else BRASS,1.5,true)
	var inner := rim(rect.grow(-4),corner-3)
	inner.append(inner[0])
	draw_polyline(inner,Color("995a2188") if hot else Color("d4ae6540"),1,true)

func gem(p,r=4,tint=GOLD):
	shape(p,[0,-1,1,0,0,1,-1,0],tint,r)

func divider(p, h=26):
	draw_line(p-Vector2(0,h/2),p+Vector2(0,h/2),Color("dcc58c55"),1.2,true)

func rule(p,w):
	draw_line(p-Vector2(w/2,0),p+Vector2(w/2,0),BRASS,1,true)
	for j in [-1,0,1]:
		gem(p+Vector2(j*14,0),6 if j==0 else 4)
		gem(p+Vector2(j*14,0),3 if j==0 else 2,SLATE)

func crest(p):
	var shield = [-21,-22,21,-22,21,9,0,23,-21,9]
	shape(p,shield,GOLD)
	shape(p,shield,Color("183e3c"),.93)
	shape(p,shield,BRASS,.84)
	shape(p,shield,Color("183e3c"),.79)
	shape(p,[-9,9,-6,-6,6,-6,9,9,3,9,3,4,0,2,-3,4,-3,9],GOLD)
	shape(p,[-8,-9,0,-17,8,-9],GOLD)
	draw_rect(Rect2(p+Vector2(-1,-4),Vector2(2,4)),INK)
	for dx in [-13,13]: gem(p+Vector2(dx,0),2.2)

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
	draw_circle(p+Vector2(0,2),r+1,Color("78491e"),true,-1,true)
	draw_circle(p,r,Color("ffe198"),true,-1,true)
	draw_circle(p,r*.87,Color("e9a934"),true,-1,true)
	draw_circle(p,r*.68,Color("bb6f21"),true,-1,true)
	shape(p,[0,-.56,.41,0,0,.56,-.41,0],Color("ffdb6c"),r)

func heart(p):
	var pts = [-16,-5,-14,-11,-10,-14,-5,-14,0,-9,5,-14,10,-14,14,-11,16,-5,15,0,0,14,-15,0]
	shape(p,pts,GOLD)
	shape(p,pts,Color("972f2a"),.9)
	shape(p-Vector2(0,2),pts,Color("e85a43"),.77)
	draw_arc(p-Vector2(7,6),4,PI,PI*1.5,8,Color("ffb28b"),2,true)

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
