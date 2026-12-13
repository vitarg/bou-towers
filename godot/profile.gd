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
	var window_size = file.get_value("game","window_size",Vector2i.ZERO)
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
		"hero": hero if hero is int and Battle.hero_unlocked(hero, completed) else 0,
		"window_size": window_size if window_size is Vector2i else Vector2i.ZERO,
	}

func _write_temp(file: ConfigFile, path: String) -> Error:
	return file.save(path)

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
	var absolute := ProjectSettings.globalize_path(tmp)
	# ConfigFile can report OK on a short write. Never replace the last
	# readable profile or discard pending edits until the bytes match.
	if _write_temp(file,tmp) != OK or FileAccess.get_file_as_bytes(tmp) != file.encode_to_text().to_utf8_buffer():
		if FileAccess.file_exists(tmp): DirAccess.remove_absolute(absolute)
		return false
	if DirAccess.rename_absolute(absolute,ProjectSettings.globalize_path(path)) != OK:
		DirAccess.remove_absolute(absolute)
		return false
	settings.clear()
	slots.clear()
	return true
