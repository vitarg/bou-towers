extends Node3D

const Battle = preload("res://battle.gd")
const World = preload("res://world.gd")
const Hud = preload("res://hud.gd")

var b
var language = 0
var world
var hud = Hud.new()
var level = 0
var speed = 1
var elapsed = 0.0
var selected = -1
var help_open = false
var toast = ""
var timeout = 0.0
var pointers = {}
var origin = Vector2.ZERO
var dragged = false

func t(key):
	return preload("res://words.gd").TEXT[key][language]

func _ready():
	var shade = ColorRect.new()
	add_child(shade)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.material = ShaderMaterial.new()
	shade.material.shader = preload("res://vignette.gdshader")
	add_child(hud)
	hud.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	hud.mouse_filter = Control.MOUSE_FILTER_IGNORE
	hud.game = self
	get_viewport().size_changed.connect(resized)
	load_map(0)

func load_map(index):
	if world:
		remove_child(world)
		world.queue_free()
	level = index
	b = Battle.new(index)
	world = World.new()
	add_child(world)
	world.setup(index, b)
	speed = 1
	elapsed = 0.0
	selected = -1
	toast = ""
	hud.queue_redraw()

func resized():
	if world: world.adjust_camera()
	hud.queue_redraw()

func message(key):
	toast = key
	timeout = 2.0
	hud.queue_redraw()

func action(key):
	var purchased = false
	match key:
		"again": load_map(level)
		"close": pass
		"start": b.start_wave()
		"speed": speed = 3 - speed
		"pause", "unpause": b.paused = not b.paused
		"help": help_open = not help_open
		"build0", "build1", "build2": purchased = b.build(selected, int(key[-1]))
		"upgrade": purchased = b.upgrade(selected)
		"sell": purchased = b.sell(selected)
		_: return
	if purchased:
		world.update_pad(selected)
	elif key.begins_with("build") or key == "upgrade":
		message("price")
		return
	selected = -1
	hud.queue_redraw()

func tap(point):
	var key = hud.action_at(point)
	if key != "":
		action(key)
		return
	if help_open or b.state in ["lost", "won"]: return
	var nearest = -1
	var distance = maxf(48.0, 40.0 * world.zoom)
	for i in b.map.pads.size():
		var p = b.map.pads[i]
		var d = world.project(p).distance_to(point)
		if b.towers.has(i):
			var top = world.project(p, 1.8)
			d = minf(d, Geometry2D.get_closest_point_to_segment(point, top, world.project(p)).distance_to(point))
		if d < distance:
			distance = d
			nearest = i
	selected = nearest if selected != nearest else -1
	hud.queue_redraw()

func zoom_at(pos, ratio):
	var before = world.unproject(pos)
	world.zoom = clampf(world.zoom * ratio, 1.0, 2.6)
	world.adjust_camera()
	world.focus += before - world.unproject(pos)
	resized()

# Treat a multi-touch gesture as one interaction, even when fingers lift separately.
func pointer(id, pos, down):
	if down:
		if pointers.is_empty(): origin = pos
		pointers[id] = pos
		dragged = pointers.size() > 1
	elif pointers.has(id):
		pointers.erase(id)
		if not dragged and origin.distance_to(pos) < 10: tap(pos)

func motion(id, pos):
	if not pointers.has(id): return
	var previous = pointers[id]
	pointers[id] = pos
	if not dragged and origin.distance_to(pos) < 10: return
	dragged = true
	if pointers.size() == 2:
		var other = pointers.values()[1 if pointers.keys()[0] == id else 0]
		zoom_at((other + pos) * 0.5, pos.distance_to(other) / maxf(1, previous.distance_to(other)))
	elif pointers.size() == 1:
		world.focus += world.unproject(previous) - world.unproject(pos)
		resized()

func _input(e):
	if not world: return
	if e is InputEventMouseButton:
		if e.button_index == MOUSE_BUTTON_LEFT: pointer(-1, e.position, e.pressed)
		elif e.pressed and e.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN]:
			zoom_at(e.position, 1.16 if e.button_index == MOUSE_BUTTON_WHEEL_UP else 1.0/1.16)
	elif e is InputEventScreenTouch:
		if e.canceled: pointers.erase(e.index)
		else: pointer(e.index, e.position, e.pressed)
	elif e is InputEventMouseMotion: motion(-1, e.position)
	elif e is InputEventScreenDrag: motion(e.index, e.position)
	elif e is InputEventKey and e.pressed and not e.echo:
		if e.keycode in [KEY_SPACE, KEY_ESCAPE] and b.state in ["active","ready"]:
			action("help" if help_open else ("close" if selected >= 0 else "pause"))

func _process(delta):
	if toast != "":
		timeout -= delta
		if timeout <= 0:
			toast = ""
			hud.queue_redraw()
	if help_open or b.paused or b.state != "active": return
	elapsed += delta * speed
	while elapsed >= Battle.STEP and b.state == "active":
		b.tick()
		elapsed -= Battle.STEP
	if b.state != "active":
		elapsed = 0
		selected = -1
	for event in b.events: world.fx.impact(event)
	b.events.clear()
	world.sync()
	hud.queue_redraw()
