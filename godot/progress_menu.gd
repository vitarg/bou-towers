extends RefCounted

## Campaign-only transfer. A keypad works offline without requesting clipboard
## access, including in browsers without virtual keyboard support.
const Code = preload("res://progress_code.gd")
var digits := ""
var status := ""

func shortcut(key: int) -> String:
	if key >= KEY_0 and key <= KEY_9: return str(key-KEY_0)
	if key >= KEY_KP_0 and key <= KEY_KP_9: return str(key-KEY_KP_0)
	match key:
		KEY_BACKSPACE: return "erase"
		KEY_DELETE: return "clearCode"
		KEY_ESCAPE: return "transfer"
		KEY_ENTER, KEY_KP_ENTER: return "applyCode"
	return ""

func act(g, key: String):
	if key=="transfer":
		g.dialog = "" if g.dialog=="transfer" else "transfer"
		digits = ""
		status = ""
	elif key=="applyCode":
		if digits.length()!=10: return
		var result := Code.apply(digits,g.profile_path,g.completed,g.profile.best)
		if result.is_empty():
			status = "badCode"
		elif result.failed:
			status = "nosave"
			g.save_error = true
		else:
			g.completed = result.completed
			g.profile.best = result.best
			g.save_error = OS.has_feature("web") and not OS.is_userfs_persistent()
			status = "nosave" if g.save_error else ("saved" if result.changed else "sameCode")
			if result.changed: g.challenges = g.completed>=g.CHAPTERS
			digits = ""
	elif key=="erase" or key=="clearCode":
		digits = "" if key=="clearCode" else digits.left(-1)
		status = ""
	elif key.length()==1 and key in "0123456789" and digits.length()<10:
		digits += key
		status = ""
	else: return
	g.sound("click")
	g.hud.queue_redraw()

func draw(ui):
	var g = ui.game
	var c = ui.size/2
	ui.draw_rect(Rect2(Vector2.ZERO,ui.size),Color("031921a3"))
	ui.panel(Rect2(c-Vector2(490,309),Vector2(980,618)),false,ui.INK,18)
	ui.divider(c,518)
	var l = c-Vector2(231,0)
	var r = c+Vector2(231,0)
	ui.label(l-Vector2(0,248),ui.t("myCode"),29,ui.CREAM,410,true)
	ui.label(l-Vector2(0,181),Code.encode(g.completed,g.profile.best),42,ui.GOLD,405)
	ui.label(l-Vector2(0,120),"%s   %d / %d"%[ui.t("victoryCount"),g.completed,g.LEVELS],24,ui.CREAM,410)
	ui.rule(l-Vector2(0,69),228)
	for i in 4:
		ui.label(l+Vector2(0,-17+i*43),ui.t("codeLine%d"%i),21,ui.CREAM if i<2 else ui.FADE,417)
	if g.save_error: ui.label(l+Vector2(0,169),ui.t("nosave"),19,Color("ff9880"),400)
	ui.button("transfer",l+Vector2(0,241),Vector2(317,68),ui.t("back"))
	ui.label(r-Vector2(0,248),ui.t("enterCode"),29,ui.CREAM,409,true)
	var incoming := Code.decode(digits)
	var input := digits.rpad(10,"_")
	for i in 10:
		var x := 32*i-144 + (0 if i<4 else 19) + (0 if i<7 else 19) - 19
		ui.label(r+Vector2(x,-186),input[i],33,ui.CREAM if i<digits.length() else ui.FADE,30)
	var note := ""
	var color = ui.MINT
	if status!="":
		note = ui.t(status)
		if status in ["badCode","nosave"]: color = Color("ff9880")
	elif not incoming.is_empty():
		note = "%s   %d / %d"%[ui.t("victoryCount"),incoming.completed,g.LEVELS]
	elif digits.length()==10:
		note = ui.t("badCode")
		color = Color("ff9880")
	ui.label(r-Vector2(0,134),note,21,color,398)
	var keys = ["1","2","3","4","5","6","7","8","9","clearCode","0","erase"]
	for i in keys.size():
		var pos = r+Vector2((i%3-1)*131,-73+floori(i/3.0)*74)
		var key = keys[i]
		var caption = ui.t(key) if key.length()>1 else key
		ui.button(key,pos,Vector2(120,65),caption)
	var target = r+Vector2(0,241)
	if incoming.is_empty():
		ui.panel(Rect2(target-Vector2(191,34),Vector2(382,68)),false,ui.INK)
		ui.label(target,ui.t("applyCode"),23,ui.FADE,356,true)
	else:
		ui.button("applyCode",target,Vector2(382,68),ui.t("applyCode"),true)
