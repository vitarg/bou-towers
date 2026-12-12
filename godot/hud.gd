extends Control
var game
var hits = {}

func action_at(p):
	for key in hits:
		if hits[key].has_point(p): return key
	return ""

func box(p, s, key = ""):
	var rect = Rect2(p, Vector2(220,58))
	draw_rect(rect, Color("#162536"))
	draw_string(ThemeDB.fallback_font,p+Vector2(0,37),s,HORIZONTAL_ALIGNMENT_CENTER,220,22)
	if key: hits[key]=rect

func _draw():
	hits.clear()
	if not game: return
	var b = game.b
	box(Vector2(15,18),"Жизни %d/%d" % [b.hp,b.max_hp])
	box(Vector2(240,18),"Монеты %d" % b.gold)
	box(Vector2(465,18),"Волна %d/%d" % [b.wave,b.wave_count])
	if b.state in ["won","lost"]:
		box(size/2-Vector2(110,64),"Победа" if b.state=="won" else "Аул пал")
		box(size/2-Vector2(110,0),"Заново","again")
		return
	box(Vector2(size.x-460,18), "%d×"%game.speed,"speed")
	box(Vector2(size.x-235,18), "Продолжить" if b.paused else "Пауза","pause")
	if b.state=="ready" and not b.paused: box(size-Vector2(245,80),"Начать волну","start")
	if game.toast: box(size/2-Vector2(110,260),"Мало монет")
	var i = game.selected
	for pad in b.map.pads.size():
		var point = game.world.project(b.map.pads[pad],.2)
		if not b.towers.has(pad):
			draw_string(ThemeDB.fallback_font, point+Vector2(-12,10),"+",0,-1,33,Color("#4e4644"))
	if i==-1: return
	var pos = game.world.project(b.map.pads[i])
	draw_arc(pos,44*game.world.zoom,0,TAU,48,Color.GOLD,4)
	if b.towers.has(i):
		var tower = b.towers[i]
		if tower.level<3: box(Vector2(15,size.y-80),"Улучшить · %d"%b.cost(tower.kind,tower.level+1),"upgrade")
		box(Vector2(240,size.y-80),"Продать · %d"%b.refund(i),"sell")
	else:
		for k in 3:
			box(Vector2(15+225*k,size.y-80),["Стужа","Сокол","Гром"][k]+" · %d"%b.cost(k,1),"build%d"%k)
