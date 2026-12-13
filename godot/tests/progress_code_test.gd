extends SceneTree

const Code = preload("res://progress_code.gd")
const Profile = preload("res://profile.gd")
const Battle = preload("res://battle.gd")
const Snapshot = preload("res://checkpoint.gd")
const PERFECT := "1321-371-540"
const RECORDS := {0:20, 1:18, 2:16, 3:14, 4:12}
var path := "user://progress-code-%d.cfg" % OS.get_process_id()
var failed := false

func check(ok: bool, label: String):
	if not ok:
		failed = true
		push_error(label)

func _initialize():
	round_trips()
	rejections()
	merge_profile()
	if FileAccess.file_exists(path): DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	if not failed: print("Offline progress code checks passed")
	quit(1 if failed else 0)

func round_trips():
	check(Code.encode(0,{}) == "1000-000-064", "Empty progress is transferable")
	check(Code.encode(3,{}) == "1000-050-795", "Legacy victories do not need records")
	check(Code.encode(5,RECORDS) == PERFECT, "Stable version 1 encoding")
	check(Code.decode(" 1321 371 540\r\n") == {"completed":5, "best":RECORDS}, "ASCII separators")
	check(Code.decode("1320597189").best == {0:20, 1:18, 3:14, 4:12}, "Sparse records")
	var all_records = RECORDS.duplicate()
	all_records[5] = Battle.VILLAGE_HP[5]
	var full := Code.encode(6,all_records)
	check(full.length()==12 and Code.decode(full).best==all_records,"Ten digits for the maximum score")
	check(Code.decode(PERFECT).completed==5,"Version 1 still unlocks the new map")
	for count in 7:
		for mask in 1 << count:
			var best := {}
			for index in count:
				if mask & (1 << index): best[index] = all_records[index]
			var code := Code.encode(count, best)
			check(Code.decode(code) == {"completed":count,"best":best}, "Round trip sparse progress")
	for i in 6:
		for hp in range(1, all_records[i] + 1):
			var score := {i:hp}
			check(Code.decode(Code.encode(i+1,score)).best == score, "Every legal record")

func rejections():
	for bad in ["", "1321", "13213715400", "2321371540", "1321-371-54O", "1321–371–540",
			"１３２１３７１５４０", "+1321371540", "1234.567.890", "Object()", " ".repeat(1000)+PERFECT,
			# Valid checksums, invalid payloads: gap, 19 HP on map 1, sixth map, invalid high bits.
			"1000-002-295", "1000-044-102", "1539-904-392", "1999-999-933"]:
		check(Code.decode(bad).is_empty(), "Reject malformed or impossible progress")
	for pair in [[-1,{}], [7,{}], [0,{0:1}], [1,{-1:1}], [1,{1:2}], [1,{"0":1}],
			[1,{0:0}], [1,{0:-1}], [1,{0:21}], [2,{1:19}], [1,{0:true}], [1,{0:1.0}]]:
		check(Code.encode(pair[0],pair[1]) == "", "Reject impossible local data")
	for body in [Code.BASE_V2, Code.BASE_V2+1, 99_999_999]:
		check(Code.decode("%d%02d"%[body,Code._check(body)]).is_empty(),"Reject noncanonical extension")
	check_typos(PERFECT)
	check_typos(Code.encode(6,{5:1}))

func check_typos(code: String):
	var digits := code.replace("-", "")
	for i in 10:
		for digit in "0123456789":
			if digit == digits[i]: continue
			var typo := digits.left(i) + digit + digits.substr(i+1)
			check(Code.decode(typo).is_empty(), "Detect every one-digit substitution")
		for j in range(i+1,10):
			if digits[i] == digits[j]: continue
			var swapped := digits
			swapped[i] = digits[j]
			swapped[j] = digits[i]
			check(Code.decode(swapped).is_empty(), "Detect transposed digits")

func merge_profile():
	var old := ConfigFile.new()
	old.set_value("game","completed",2)
	old.set_value("game","language",2)
	old.set_value("game","muted",true)
	old.set_value("game","hero",Battle.LEYLA)
	old.set_value("other","future","keep")
	old.set_value("best","1",17)
	var battle := Battle.new(0)
	battle.build(2,0)
	var snapshot := Snapshot.capture(battle,0,battle.hero)
	old.set_value("waves","0",snapshot)
	check(old.save(path)==OK, "Prepare existing profile")
	var local := {0:19}
	var encoded := Code.encode(4,{0:14,1:11,3:13})
	var before := FileAccess.get_file_as_bytes(path)
	check(Code.apply("bad",path,1,local).is_empty(), "Invalid code cannot be applied")
	check(before == FileAccess.get_file_as_bytes(path), "Reject before writing anything")
	var merged := Code.apply(encoded,path,1,local)
	check(not merged.failed and merged.changed and merged.completed==4, "Unlock from import")
	check(merged.best == {0:19,1:17,3:13} and local == {0:19}, "Merge disk, memory and incoming maxima")
	var after := Profile.read(path)
	check(after.best == merged.best and after.completed == 4 and after.saves[0] == snapshot, "Preserve wave")
	check(after.muted and after.language == 2 and after.hero == Battle.LEYLA, "Preserve settings and hero")
	var raw := ConfigFile.new()
	raw.load(path)
	check(raw.get_value("other","future")=="keep", "Preserve unknown fields")
	before = FileAccess.get_file_as_bytes(path)
	var again := Code.apply(Code.encode(3,{}),path,4,merged.best)
	check(not again.failed and not again.changed and again.best == merged.best, "No regression")
	check(before == FileAccess.get_file_as_bytes(path), "Idempotent import")
	var better := Code.apply(Code.encode(1,{0:20}),path,4,merged.best)
	check(better.changed and better.completed==4 and better.best[0]==20, "Improve one earlier record")
	var bad_path := "user://no-progress-dir-%d/save.cfg" % OS.get_process_id()
	check(Code.apply(PERFECT,bad_path,1,local).failed and local=={0:19}, "Storage error leaves memory untouched")
	DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	var legacy := Code.apply(Code.encode(2,{}),path,0,{})
	check(legacy.changed and legacy.completed==2 and legacy.best.is_empty(), "Transfer pre-record profiles")
	check(Profile.read(path).completed==2, "Old victories persist")
