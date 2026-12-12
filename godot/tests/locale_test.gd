extends SceneTree
const Words = preload("res://words.gd")
const Painter = preload("res://painter.gd")
const Scene = preload("res://main.tscn")
var failed = false

func _initialize():
	run.call_deferred()

func check(ok, label):
	if not ok:
		failed = true
		push_error(label)

func run():
	for key in Words.TEXT:
		var row = Words.TEXT[key]
		check(row.size()==3,"Missing translation for "+key)
		for value in row:
			check(not value.strip_edges().is_empty(),"Empty translation for "+key)
			for font in [Painter.HEADING, Painter.TEXT]:
				for symbol in value+value.to_upper()+"Ӏӏ":
					check(font.has_char(symbol.unicode_at(0)),"Missing glyph "+symbol)
	var profile = "user://locale-%d.cfg" % OS.get_process_id()
	for i in 4:
		var g = Scene.instantiate()
		g.profile_path = profile
		root.add_child(g)
		check(g.language == i%3 and g.muted == (i%2==1),"Settings restore")
		g.action("language")
		g.action("sound")
		g.free()
	if FileAccess.file_exists(profile): DirAccess.remove_absolute(ProjectSettings.globalize_path(profile))
	for stream in preload("res://audio.gd").AMBIENCE:
		check(stream.loop_mode!=AudioStreamWAV.LOOP_DISABLED, "Looping ambience required")
	if not failed: print("Locale, settings and ambient loops passed · ",Words.TEXT.size()," translation keys")
	quit(1 if failed else 0)
