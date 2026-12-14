extends SceneTree
# Short sound routing and import check, without a display or full replay.
const Mixer = preload("res://audio.gd")
const Battle = preload("res://battle.gd")
var failed := false

func check(ok: bool, label: String) -> void:
	if not ok:
		failed = true
		push_error(label)

func _initialize():
	run.call_deferred()

func run():
	var mixer := Mixer.new()
	root.add_child(mixer)
	var sources := []
	mixer.set_paused(true)
	for key in Mixer.SIGNALS:
		var clip: AudioStreamWAV = Mixer.CUES[key][0]
		check(clip.loop_mode==AudioStreamWAV.LOOP_DISABLED, "Non-looping cue "+key)
		check(clip.get_length()>0.2 and clip.get_length()<1.0, "Short cue "+key)
		check(not sources.has(clip), "Distinct cue "+key)
		sources.append(clip)
		mixer.play_fx(key)
	check(mixer._next_ms.is_empty(), "No battle sound during pause")
	mixer.set_paused(false)
	mixer.set_muted(true)
	mixer.play_fx("boss")
	check(mixer._next_ms.is_empty(), "Mute blocks battle sounds")
	mixer.set_muted(false)
	for key in ["rifle", "pistol"]:
		var clip: AudioStreamWAV = Mixer.CUES[key][0]
		check(clip.loop_mode==AudioStreamWAV.LOOP_DISABLED, "Non-looping firearm cue "+key)
		check(clip.get_length()>0.15 and clip.get_length()<0.6, "Short firearm cue "+key)
		check(not sources.has(clip), "Distinct firearm cue "+key)
		sources.append(clip)
	mixer.play_fx("boost")
	mixer.play_fx("boost")
	mixer.play_fx("jump")
	mixer.play_fx("pulse1")
	mixer.play_fx("rifle")
	mixer.play_fx("pistol")
	check(mixer._pool[0].stream==Mixer.CUES.boost[0] and mixer._pool[1].stream==Mixer.CUES.jump[0],
			"Debounce one skill without blocking the other")
	check(mixer._pool[3].volume_db < Mixer.CUES.pulse1[1], "Soften pulses around a skill")
	check(mixer._pool[4].stream==Mixer.CUES.rifle[0] and mixer._pool[5].stream==Mixer.CUES.pistol[0],
			"Firearm cues play independently of tower pulse debounce")
	mixer.set_muted(true)
	for stage in range(2,Battle.STAGE_COUNT):
		var b := Battle.new(stage)
		b.wave = b.wave_count
		b.hp = 1000 # Keep the undefended village alive until both entries fire.
		var expected: int = b.preview()[4]
		var count := 0
		b.start_wave()
		for tick in 60*38:
			b.tick()
			for e in b.events:
				if e.type=="boss": count+=1
			b.events.clear()
		check(count==expected and count>0, "Once per boss on map %d"%stage)
	await create_timer(.2).timeout
	if not failed: print("Sound cues and boss notifications passed")
	quit(1 if failed else 0)
