extends Node3D

const Battle=preload("res://battle.gd")
const World=preload("res://world.gd")
var b
var world
var status=Label.new()
var start=Button.new()
var elapsed=0.0

func _ready():
	add_child(status)
	status.position=Vector2(32,22)
	status.add_theme_font_size_override("font_size",28)
	add_child(start)
	start.position=Vector2(945,609)
	start.size=Vector2(270,78)
	start.add_theme_font_size_override("font_size",25)
	start.pressed.connect(action)
	load_map()

func load_map():
	if world: world.queue_free()
	b=Battle.new(0)
	b.wave_count=1
	b.hp=5
	b.max_hp=5
	world=World.new()
	add_child(world)
	world.setup(0,b)
	elapsed=0.0
	refresh()

func action():
	if b.state=="ready": b.start_wave()
	else: load_map()
	refresh()

func refresh():
	status.text="Аргунское ущелье     •     Жизни %d     •     Монеты %d     •     Башня 80"%[b.hp,b.gold]
	start.text={"ready":"Начать волну","active":"Идёт волна","lost":"Поражение · Заново","won":"Победа · Заново"}[b.state]
	start.disabled=b.state=="active"

func _unhandled_input(event):
	if event is InputEventMouseButton and event.pressed and event.button_index==1:
		for i in b.map.pads.size():
			if world.project(b.map.pads[i]).distance_to(event.position)<42:
				if b.build(i,0): world.update_pad(i)
				refresh()

func _process(delta):
	if b.state!="active": return
	elapsed+=delta
	while elapsed>=Battle.STEP:
		b.tick()
		elapsed-=Battle.STEP
	b.events.clear()
	world.sync()
	refresh()
