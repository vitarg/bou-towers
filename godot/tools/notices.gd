extends SceneTree
# Include notices for the actual engine used to build the game.
func _initialize():
	var file = FileAccess.open(OS.get_cmdline_user_args()[0],FileAccess.WRITE)
	if not file:
		quit(1)
		return
	file.store_line("Bou Towers · Godot Engine\n")
	file.store_line(Engine.get_license_text())
	file.store_line("\nNoto Sans and Noto Serif · bold subsets\n")
	file.store_line(FileAccess.get_file_as_string("res://fonts/notosans.txt"))
	file.store_line("\nGodot Engine · third-party notices\n")
	for component in Engine.get_copyright_info():
		file.store_line(component.name)
		for part in component.parts:
			for entry in part.copyright:
				file.store_line("    "+entry)
			file.store_line("    "+part.license+"\n")
	var licenses = Engine.get_license_info()
	for key in licenses:
		file.store_line("\n"+key+"\n"+licenses[key])
	file.close()
	quit()
