extends RefCounted

## A checkpoint contains a preparation phase only. Static level data, pending
## events, enemies and profile preferences never cross this boundary.
const Battle = preload("res://battle.gd")
# Version 1 stores only motion and timers. Version 2 appends the hero ID
# and two cast locations. In version 3 Idris uses the second location for
# the beacon. Cooldowns also encode effect duration and chime cadence.
const VERSION = 3
const FIELDS = ["version","index","wave","hp","gold","kills","ticks","hero_wait"]

static func capture(b: Battle, index: int, target: Vector2) -> Dictionary:
	if not b or b.state != "ready" or index != b._stage or not target.is_finite():
		return {}
	# Tower iteration order can decide which target is hit first. ConfigFile
	# sorts dictionary keys, so keep the original insertion order in an array.
	var towers := []
	for pad in b.towers:
		var t: Dictionary = b.towers[pad]
		towers.append([pad,t.kind,t.level,t.wait])
	# Retain exact float bits across a text ConfigFile round trip.
	var area := b.beacon if b.hero_kind == Battle.IDRIS else b.mist
	var motion := PackedFloat64Array([b.hero.x,b.hero.y,target.x,target.y,
		b.boost,b.cooldowns[0],b.cooldowns[1],b.hero_kind,
		b.post_anchor.x,b.post_anchor.y,area.x,area.y]).to_byte_array()
	var data := {
		"version": VERSION, "index": index, "wave": b.wave, "hp": b.hp, "gold": b.gold,
		"kills": b.kills, "ticks": b._total_ticks, "hero_wait": b._hero_wait,
		"towers": towers, "motion": motion
	}
	data.checksum = _checksum(data)
	return data

# Detect incomplete writes and accidental edits. This is not authentication.
static func _checksum(data: Dictionary) -> String:
	var values := []
	for field in FIELDS: values.append(data[field])
	values.append(data.motion)
	values.append(data.towers)
	return var_to_bytes(values).hex_encode().sha256_text()

static func restore(data, unlocked_max_index: int) -> Dictionary:
	if not data is Dictionary or data.size() != FIELDS.size()+3:
		return {}
	for key in FIELDS:
		if not data.get(key) is int: return {}
	if data.version not in [1,2,VERSION] or data.index < 0 or data.index >= Battle.STAGE_COUNT \
			or data.index > unlocked_max_index:
		return {}
	var fields := 7 if data.version == 1 else 12
	if not data.get("motion") is PackedByteArray or data.motion.size() != fields*8 \
			or not data.get("towers") is Array or not data.get("checksum") is String:
		return {}
	var b := Battle.new(data.index)
	if data.wave < 1 or data.wave > b.wave_count or data.hp < 1 or data.hp > b.max_hp:
		return {}
	# Rebuild from the most money the player could have earned. Sales after
	# wave one can leave less gold than this budget, never more.
	var count := 0
	for wave in range(1,data.wave):
		b.gold += b.wave_reward(wave)
		for group in b._waves[wave-1]: count += group[3]
	if data.kills < 0 or data.kills > count:
		return {}
	var leaks: int = count - data.kills
	var damage: int = b.max_hp - data.hp
	if damage < leaks or damage > leaks * Battle.LEAK.max(): return {}
	if data.ticks < data.wave-1 or data.ticks > (data.wave-1)*60*240: return {}
	if not _rebuild_towers(b,data): return {}
	if data.checksum != _checksum(data): return {}
	var motion: PackedFloat64Array = data.motion.to_float64_array()
	for value in motion:
		if not is_finite(value): return {}
	if data.version == 1: motion.append_array(PackedFloat64Array([0,0,0,0,0]))
	var hero := Vector2(motion[0],motion[1])
	var target := Vector2(motion[2],motion[3])
	var anchor := Vector2(motion[8],motion[9])
	var area := Vector2(motion[10],motion[11])
	if motion[7] == Battle.LEYLA or (data.version >= 3 and motion[7] == Battle.IDRIS):
		b.hero_kind = int(motion[7])
		if data.index == 0 or motion[4] != 0 or not Battle.hero_unlocked(b.hero_kind, unlocked_max_index):
			return {}
	elif motion[7] != 0 or area != Vector2.ZERO:
		return {}
	for pos in [hero,target,anchor,area]:
		if absf(pos.x)>16 or absf(pos.y)>8: return {}
	if data.hero_wait < 0 or data.hero_wait > 32: return {}
	if motion[4] < 0 or motion[4] > Battle.BOOST_TIME or motion[4] > motion[5]: return {}
	for i in 2:
		if motion[5+i] < 0 or motion[5+i] > Battle.COOLDOWN[i]: return {}
	if data.index == 0 or data.wave == 1:
		if data.hero_wait or motion[4] or motion[5] or motion[6]: return {}
	if data.index == 0 and (hero != Vector2.ZERO or target != Vector2.ZERO): return {}
	b.wave = data.wave
	b.hp = data.hp
	b.kills = data.kills
	b.gold = data.gold
	b._total_ticks = data.ticks
	b.time = b._total_ticks * Battle.STEP
	b.hero = hero
	b._hero_goal = target
	b._hero_wait = data.hero_wait
	b.boost = motion[4]
	b.cooldowns = [motion[5],motion[6]]
	if b.post_time > 0:
		b.summon_posts(anchor)
	elif anchor != Vector2.ZERO:
		return {}
	if b.hero_kind == Battle.IDRIS:
		b.beacon = area
	else:
		b.mist = area
	return {"battle":b, "index":data.index, "target":target}

static func _rebuild_towers(b: Battle, data: Dictionary) -> bool:
	if data.towers.size() > b.map.pads.size(): return false
	for row in data.towers:
		if not row is Array or row.size() != 4: return false
		for field in row:
			if not field is int: return false
		if not b.build(row[0],row[1]): return false
		if row[2] < 1 or row[2] > 3: return false
		for n in row[2]-1:
			if not b.upgrade(row[0]): return false
		# A last-second upgrade can leave the wait of the prior tier.
		if row[3] < 0 or row[3] > Battle.PERIOD[row[1]].max(): return false
		if data.wave == 1 and row[3] != 0: return false
		b.towers[row[0]].wait = row[3]
	return data.gold >= 0 and data.gold <= b.gold and (data.wave > 1 or data.gold == b.gold)
