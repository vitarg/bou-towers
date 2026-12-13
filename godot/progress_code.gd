extends RefCounted

## Offline transfer of victories and records only. Unlocks follow from completed.
## Version 1 has a version digit, seven payload digits and two MOD 97-10 digits.
## Map 0 is the least significant base-22 digit. Zero means not won, 1 means
## won before records existed, and values 2..21 store a record of 1..20 HP.
const Battle = preload("res://battle.gd")
const Profile = preload("res://profile.gd")
const RADIX := 22
# Keep codes for the first five maps byte-for-byte identical. The sixth
# map has ten lives. Its largest legal payload is below 62 million, so
# a separate range still fits the eight body digits, with two for checks.
const BASE_V1 := 10_000_000
const BASE_V2 := 20_000_000
const MAPS_V1 := 5
const MAPS_V2 := 6

static func _check(body: int) -> int:
	# Detect typing mistakes, including transposed digits. This isn't authentication.
	return 98 - (body * 100) % 97

static func encode(completed: int, best: Dictionary) -> String:
	if completed < 0 or completed > mini(MAPS_V2, Battle.STAGE_COUNT) or best.size() > completed:
		return ""
	for index in best:
		if not index is int or index < 0 or index >= completed: return ""
		var hp = best[index]
		if not hp is int or hp < 1 or hp > Battle.VILLAGE_HP[index] or hp >= RADIX - 1:
			return ""
	var payload := 0
	for index in range(completed - 1, -1, -1):
		payload = payload * RADIX + best.get(index, 0) + 1
	var body := (BASE_V1 if completed<=MAPS_V1 else BASE_V2) + payload
	if body>=100_000_000: return ""
	var digits := "%d%02d" % [body, _check(body)]
	return digits.left(4) + "-" + digits.substr(4, 3) + "-" + digits.right(3)

static func decode(code: String) -> Dictionary:
	if code.length() < 10 or code.length() > 32: return {}
	var digits := ""
	for ch in code:
		if ch in " -\t\r\n": continue
		if ch not in "0123456789": return {}
		digits += ch
	if digits.length() != 10 or digits[0] == "0": return {}
	var body := digits.left(8).to_int()
	if digits.right(2).to_int() != _check(body): return {}
	var extended := body>=BASE_V2
	var limit := MAPS_V2 if extended else MAPS_V1
	var payload := body - (BASE_V2 if extended else BASE_V1)
	var completed := 0
	var best := {}
	while payload > 0:
		if completed >= mini(limit, Battle.STAGE_COUNT): return {}
		var hp := payload % RADIX - 1
		if hp < 0 or hp > Battle.VILLAGE_HP[completed]: return {}
		if hp > 0: best[completed] = hp
		completed += 1
		@warning_ignore("integer_division")
		payload /= RADIX
	if extended and completed!=MAPS_V2: return {}
	return {"completed": completed, "best": best}

## Return {} on invalid input. No edits to the caller's state, even on failure.
static func apply(code: String, path: String, completed: int, best: Dictionary) -> Dictionary:
	var incoming := decode(code)
	if incoming.is_empty(): return {}
	var disk := Profile.read(path)
	if disk.failed or encode(completed, best).is_empty(): return {"failed": true}
	# A fresh writer has no pending settings or wave edits to commit.
	var writer := Profile.new()
	writer.best = disk.best.duplicate()
	for records in [best, incoming.best]:
		for index in records:
			writer.best[index] = maxi(writer.best.get(index, 0), records[index])
	var wins := maxi(disk.completed, maxi(completed, incoming.completed))
	if wins != disk.completed or writer.best != disk.best:
		if not writer.commit(path, wins): return {"failed": true}
	return {"failed": false, "completed": wins, "best": writer.best,
		"changed": wins != completed or writer.best != best}
