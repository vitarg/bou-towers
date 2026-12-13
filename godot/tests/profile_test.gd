extends SceneTree

const Scene = preload("res://main.tscn")
const Battle = preload("res://battle.gd")
const Profile = preload("res://profile.gd")
var path = "user://parallel-%d.cfg" % OS.get_process_id()
var failed = false

func _initialize():
	run.call_deferred()

func check(ok, label):
	if not ok:
		failed = true
		push_error(label)

func boot():
	var game = Scene.instantiate()
	game.profile_path = path
	root.add_child(game)
	game.set_process(false)
	return game

class ShortWrite extends Profile:
	func _write_temp(file: ConfigFile, path: String) -> Error:
		var writer := FileAccess.open(path,FileAccess.WRITE)
		if writer == null: return FileAccess.get_open_error()
		writer.store_string(file.encode_to_text().left(12))
		writer.close()
		return OK

func run():
	var a = boot()
	var b = boot()
	check(Profile.read(path).window_size==Vector2i.ZERO,"Start maximized without window settings")
	a.desktop_size = Vector2i(1776,1000)
	a._save_desktop_size(Vector2i.ZERO)
	b._save_desktop_size(Vector2i.ZERO)
	check(Profile.read(path).window_size==a.desktop_size,"An unchanged window keeps the other instance's size")
	a.action("map0")
	a.selected = 2
	a.action("build0")
	a.action("start")
	a.pointer(7,Vector2(80,80),true)
	a.notification(Node.NOTIFICATION_APPLICATION_FOCUS_OUT)
	a.advance(5.0)
	check(a.b.paused and a.pointers.is_empty() and a.b.time==0,"Pause and cancel active gesture on blur")
	a.notification(Node.NOTIFICATION_APPLICATION_FOCUS_IN)
	check(a.b.paused,"Wait for explicit resume")
	a.action("pause")
	a.advance(95.0)
	a.action("sound")
	b.action("language")
	var data = Profile.read(path)
	check(data.muted and data.language==1 and data.saves[0].wave==2,"Stale settings keep newer wave")
	check(data.window_size==a.desktop_size,"Game saves retain the window size")
	b._save_desktop_size(a.desktop_size)
	check(Profile.read(path).window_size==Vector2i.ZERO,"Remember returning to maximized mode")
	a.completed = 2
	a.action("menu")
	a.action("map2")
	a.action("heroes")
	a.action("hero1")
	a.profile.best[0] = 18
	a.save()
	b.profile.best[0] = 12
	b.action("map0")
	b.action("again")
	data = Profile.read(path)
	check(data.best.get(0)==18,"Never replace a stronger record")
	check(data.completed==2 and data.saves.has(2) and data.hero==1,"Restart keeps unrelated progress")
	a.action("sound")
	data = Profile.read(path)
	check(not data.muted and data.language==1 and not data.saves.has(0),"Do not revive deleted slots")
	var old := FileAccess.get_file_as_bytes(path)
	var interrupted = ShortWrite.new()
	interrupted.settings.muted = true
	interrupted.slots[2] = null
	check(not interrupted.commit(path,3),"Reject a silently truncated file")
	check(FileAccess.get_file_as_bytes(path)==old,"Preserve previous profile on short write")
	check(interrupted.settings.has("muted") and interrupted.slots.has(2),"Keep edits for retry")
	a.free()
	b.free()
	var file = ConfigFile.new()
	file.set_value("game","completed",4)
	file.set_value("game","hero",1)
	file.set_value("best","3",6)
	file.save(path)
	var returning = boot()
	check(returning.challenges and returning.completed==4,"Old Valley victories unlock the lake")
	returning.action("map4")
	check(returning.level==4 and not returning.campaign and returning.b.hero_kind==1 and returning.profile.best[3]==6,
		"Keep hero and previous best on unlock")
	returning.free()
	file.set_value("game","completed",5)
	file.set_value("game","hero",2)
	file.set_value("best","4",10)
	file.save(path)
	returning = boot()
	check(returning.challenges and returning.completed==5,"Legacy lake victories open the mills")
	returning.action("map5")
	check(returning.level==5 and not returning.campaign and returning.b.hero_kind==2 and returning.profile.best[4]==10,
		"Idris and records survive the update")
	returning.free()
	file.clear()
	file.set_value("game","muted",1)
	file.set_value("game","hero",["bad"])
	file.set_value("game","language",{})
	file.set_value("game","window_size","bad")
	file.set_value("game","completed",99)
	file.set_value("best","1",999)
	file.set_value("other","future","keep")
	file.save(path)
	data = Profile.read(path)
	check(data.window_size==Vector2i.ZERO,"Ignore a malformed window size")
	check(data.best.is_empty() and not data.muted and data.hero==0 and data.language==0 and data.completed==Battle.STAGE_COUNT,"Validate preferences")
	var writer = Profile.new()
	writer.settings.language = 2
	check(not writer.commit("user://absent-folder-%d/p.cfg"%OS.get_process_id(),0),"Report write failure")
	check(writer.commit(path,0) and Profile.read(path).language==2,"Retry pending edits")
	file.load(path)
	check(file.get_value("other","future","")=="keep","Keep unknown fields")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Parallel profile checks passed")
	quit(1 if failed else 0)
