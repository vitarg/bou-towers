extends Node
## Short synthesized cues and continuous field ambience. The sound bank is
## prepared off-line so starting a level does not synthesize samples in a frame.

const AMBIENCE := [
	preload("res://sounds/gorge.wav"),
	preload("res://sounds/forest.wav"),
	preload("res://sounds/pass.wav"),
	preload("res://sounds/dusk.wav"),
	preload("res://sounds/lake.wav"),
	preload("res://sounds/mill.wav"),
]

# Stream, volume in dB and minimum gap in real milliseconds. Keeping limits
# in real time (also during 2x play) prevents a burst of simultaneous sounds.
const CUES := {
	"click": [preload("res://sounds/click.wav"), -9.0, 40],
	"build": [preload("res://sounds/build.wav"), -5.0, 75],
	"upgrade": [preload("res://sounds/upgrade.wav"), -5.0, 75],
	"sell": [preload("res://sounds/sell.wav"), -9.0, 75],
	"pulse0": [preload("res://sounds/pulse0.wav"), -16.0, 160],
	"pulse1": [preload("res://sounds/pulse1.wav"), -13.0, 175],
	"pulse2": [preload("res://sounds/pulse2.wav"), -11.0, 210],
	"pulse3": [preload("res://sounds/pulse3.wav"), -16.0, 200],
	"rifle": [preload("res://sounds/rifle.wav"), -11.5, 190],
	"pistol": [preload("res://sounds/pistol.wav"), -12.5, 145],
	"hit": [preload("res://sounds/hit.wav"), -10.0, 140],
	"leak": [preload("res://sounds/leak.wav"), -5.0, 330],
	"wave": [preload("res://sounds/wave.wav"), -5.0, 600],
	"victory": [preload("res://sounds/victory.wav"), -6.0, 1000],
	"loss": [preload("res://sounds/loss.wav"), -6.0, 1000],
	"boss": [preload("res://sounds/boss.wav"), -5.8, 850],
	"cleared": [preload("res://sounds/cleared.wav"), -7.5, 550],
	"boost": [preload("res://sounds/skill.wav"), -8.0, 220],
	"jump": [preload("res://sounds/jump.wav"), -6.5, 220],
	"post": [preload("res://sounds/post.wav"), -7.0, 220],
	"mist": [preload("res://sounds/mist.wav"), -7.0, 220],
	"chime": [preload("res://sounds/chime.wav"), -6.0, 220],
	"beacon": [preload("res://sounds/beacon.wav"), -7.0, 220],
	"finch": [preload("res://sounds/finch.wav"), -23.0, 5000],
	"twig": [preload("res://sounds/twig.wav"), -18.0, 5000],
}
const SIGNALS := ["boss", "cleared", "boost", "jump", "post", "mist", "chime", "beacon"]
const UI := ["click", "build", "upgrade", "sell", "victory", "loss"]
const BED_DB := -17.0
const VOICES := 10

var _bed := AudioStreamPlayer.new()
var _pool: Array[AudioStreamPlayer2D] = []
var _next_ms: Dictionary = {}
var _soften_until := 0
var _level := -1
var _muted := false
var _paused := false
var _detail_delay := 0.0
var _rng := RandomNumberGenerator.new()


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_rng.randomize()
	add_child(_bed)
	# Pan with screen coordinates, independent of the 3D camera.
	for i in VOICES:
		var voice := AudioStreamPlayer2D.new()
		voice.attenuation = 0.0
		voice.max_distance = 100000.0
		voice.panning_strength = 0.8
		add_child(voice)
		_pool.append(voice)


func setup(index: int) -> void:
	_level = clampi(index, 0, AMBIENCE.size() - 1)
	_next_ms.clear()
	_soften_until = 0
	_detail_delay = _rng.randf_range(3.0, 7.0)
	_quiet_fx()
	if _bed.stream != AMBIENCE[_level]:
		_bed.stop()
		_bed.stream = AMBIENCE[_level]
	if not _muted and not _bed.playing:
		_start_bed()


func _start_bed() -> void:
	_bed.volume_db = -55.0
	_bed.play()


func _quiet_fx() -> void:
	for voice in _pool:
		if voice.playing:
			voice.stop()


func set_muted(value: bool) -> void:
	if _muted == value:
		return
	_muted = value
	if _muted:
		_quiet_fx()
		_bed.stop()
	elif _level >= 0:
		_start_bed()


func set_paused(value: bool) -> void:
	_paused = value


func _process(delta: float) -> void:
	if _muted or _level < 0:
		return
	# Leave the landscape audible very softly behind the pause controls.
	var target := BED_DB - (13.0 if _paused else 0.0)
	if _bed.volume_db != target:
		_bed.volume_db = move_toward(_bed.volume_db, target, 65.0 * delta)
	if _paused or _level >= 2:
		return
	_detail_delay -= delta
	if _detail_delay <= 0.0:
		var bird := _level == 0 or _rng.randf() < 0.26
		play_fx("finch" if bird else "twig", _rng.randf_range(-0.95, 0.95))
		_detail_delay = _rng.randf_range(11.0, 24.0)


func play_fx(id: String, pan: float = 0.0) -> void:
	if _muted or not CUES.has(id) or (_paused and not UI.has(id)):
		return
	var now := Time.get_ticks_msec()
	if now < _next_ms.get(id, 0):
		return
	var pulse := id.begins_with("pulse")
	if pulse and now < _next_ms.get("pulse", 0):
		return
	# Reserve the first three voices for purchases, notifications and results.
	var ambient := pulse or id in ["rifle", "pistol", "hit", "finch", "twig"]
	for i in range(3 if ambient else 0, VOICES):
		var voice := _pool[i]
		if voice.playing:
			continue
		var cue: Array = CUES[id]
		_next_ms[id] = now + cue[2]
		if pulse:
			_next_ms.pulse = now + 90
		var center := get_viewport().get_visible_rect().size * 0.5
		voice.position = center + Vector2.RIGHT * center.x * clampf(pan, -1.0, 1.0)
		voice.stream = cue[0]
		voice.volume_db = cue[1]
		voice.pitch_scale = 1.0
		if id in SIGNALS:
			# Leave space for the cue without cutting off an already playing sound.
			_soften_until = now + 320
			voice.pitch_scale = _rng.randf_range(0.96, 1.04)
		elif ambient:
			if now < _soften_until: voice.volume_db -= 6.0
			voice.pitch_scale = _rng.randf_range(0.9, 1.1)
		voice.play()
		return
