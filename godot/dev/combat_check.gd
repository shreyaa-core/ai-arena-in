extends Node3D
## Fight practice opponents in the streets around the starting point, or drive about.
## `drive_check.tscn` is the same without opponents and with more cars.
## `-- --opponents=<count>`, `-- --cars=<count>`, `-- --quality=<0 to 2>`, and `-- --bench` to measure.

const RADIUS := 130.0
const KEYS_ON_FOOT := "Click: start   Left mouse: fire   Right mouse: aim   R: reload   E: get into a car\n1 to 5 or Q: change gun   G: health kit   M: map   T: day or evening   Shift: sprint   C: crouch   Space: jump   Esc: menu"
const KEYS_IN_CAR := "W, S: drive, brake and reverse   A, D: steer\nSpace: handbrake   Mouse: look around   E: get out   Esc: menu"

@export var city: CityMap
@export var opponent_count := 4
@export var car_count := 10

var opponents: Array[Fighter] = []

@onready var me: Fighter = $Fighter
@onready var rig: CameraRig = $CameraRig
@onready var skirmish: Skirmish = $Skirmish
@onready var garage: Garage = $Garage
@onready var _overlay: Label = $Overlay


func _ready() -> void:
	$Credit.text = CityMap.CREDIT
	Settings.quality_changed.connect(_on_quality_changed)
	var measure := false
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--opponents="):
			opponent_count = argument.trim_prefix("--opponents=").to_int()
		elif argument.begins_with("--cars="):
			car_count = argument.trim_prefix("--cars=").to_int()
		elif argument.begins_with("--quality="): # For this run only, not saved
			Settings.preview(argument.trim_prefix("--quality=").to_int() as Settings.Quality)
		elif argument == "--bench":
			measure = true
	_on_quality_changed(Settings.quality)

	me.rig = rig
	me.title = "You"
	skirmish.set_up(city, Vector2(me.position.x, me.position.z), RADIUS)
	skirmish.came_back.connect(_on_came_back)
	skirmish.join(me, true)
	garage.join(me)
	$ShotEffects.watch(me)
	$ShotEffects.warm_up(rig.camera)
	$CarEffects.listen_to(me)
	$CarEffects.warm_up(rig.camera)
	$Hud.show_fight(me, skirmish, garage, city)
	await get_tree().physics_frame # Until then nothing is solid
	garage.set_up(city, Vector2(me.position.x, me.position.z), RADIUS, car_count)
	$CarEffects.watch(garage)
	for i in opponent_count:
		_add_opponent(i)
	if measure:
		me.health.safe_left = INF
		QualityBench.run(get_tree(), {"fight": func() -> void: pass})


func _exit_tree() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _process(_delta: float) -> void:
	_overlay.text = "%d FPS   %s   %s\n%s" % [
		Engine.get_frames_per_second(), Settings.preset().label,
		city.street_at(Vector2(me.global_position.x, me.global_position.z)), KEYS_IN_CAR if me.car else KEYS_ON_FOOT,
	]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		else:
			get_tree().change_scene_to_file("res://ui/main_menu.tscn")
	elif event is InputEventMouseButton and event.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func _add_opponent(number: int) -> void:
	var fighter: Fighter = preload("res://match/fighter.tscn").instantiate()
	fighter.listens_to_keys = false
	var people := Character.PEOPLE.keys()
	people.erase(me.character.person)
	fighter.person = people[number % people.size()]
	add_child(fighter)
	fighter.title = Character.PEOPLE[fighter.person].label
	skirmish.join(fighter)
	garage.join(fighter)
	$ShotEffects.watch(fighter)
	var mind := PracticeOpponent.new()
	mind.fighter = fighter
	mind.others = skirmish.fighters
	add_child(mind)
	opponents.append(fighter)


func _on_came_back(fighter: Fighter) -> void:
	if fighter == me:
		rig.yaw = me.rotation.y
		rig.pitch = 0.0
		rig.jump_to_target()


func _on_quality_changed(_quality: Settings.Quality) -> void:
	Settings.apply_to_scene(rig.camera, $Daylight/Sun)
