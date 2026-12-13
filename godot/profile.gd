extends RefCounted

## Each running game owns its pending edits. A setting change must not write
## back an old copy of a different level or restore a slot another game erased.
const Battle = preload("res://battle.gd")
const Checkpoint = preload("res://checkpoint.gd")
var settings := {}
var slots := {}
var best := {}

static func _integer(file: ConfigFile, key: String, ceiling: int) -> int:
	var value = file.get_value("game",key,0)
	return clampi(value,0,ceiling) if value is int else 0

static func _record(file: ConfigFile, index: int) -> int:
	var value = file.get_value("best",str(index),0)
	return value if value is int and value>0 and value<=Battle.VILLAGE_HP[index] else 0

static func read(path: String) -> Dictionary:
	var file := ConfigFile.new()
	var failed := FileAccess.file_exists(path) and file.load(path) != OK
	if failed: file.clear()
	var completed := _integer(file,"completed",Battle.STAGE_COUNT)
	var muted = file.get_value("game","muted",false)
	var hero = file.get_value("game","hero",0)
	var saves := {}
	var records := {}
	for i in completed:
		var hp := _record(file,i)
		if hp>0: records[i]=hp
	for i in mini(completed+1,Battle.STAGE_COUNT):
		var data = file.get_value("waves",str(i),{})
		var restored := Checkpoint.restore(data,completed)
		if not restored.is_empty() and restored.index==i:
			saves[i] = data
	return {
		"completed": completed, "best": records, "saves": saves, "failed": failed,
		"language": _integer(file,"language",2), "muted": muted is bool and muted,
		"hero": Battle.LEYLA if completed>=2 and hero is int and hero==Battle.LEYLA else 0,
	}

func commit(path: String, completed: int) -> bool:
	var file := ConfigFile.new()
	if FileAccess.file_exists(path) and file.load(path) != OK: return false
	var latest := _integer(file,"completed",Battle.STAGE_COUNT)
	file.set_value("game","completed",maxi(latest,completed))
	for i in best:
		best[i] = maxi(best[i],_record(file,i))
		file.set_value("best",str(i),best[i])
	for key in settings: file.set_value("game",key,settings[key])
	for i in slots:
		# Setting null removes a checkpoint, including on an explicit restart.
		file.set_value("waves",str(i),slots[i])
	var tmp := "%s.%d.%d.tmp" % [path,OS.get_process_id(),get_instance_id()]
	if file.save(tmp) != OK: return false
	var absolute := ProjectSettings.globalize_path(tmp)
	if DirAccess.rename_absolute(absolute,ProjectSettings.globalize_path(path)) != OK:
		DirAccess.remove_absolute(absolute)
		return false
	settings.clear()
	slots.clear()
	return true
