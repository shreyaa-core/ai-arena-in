extends Node3D
## Walk through the city as a player. `-- --place=<name>` starts at one of PLACES,
## `-- --quality=<0 to 2>` tries a quality level without saving it, and `-- --bench`
## measures everything.

const STREET_NAME_SECONDS := 0.25

## Where to stand, and the direction to look in degrees: 0 is north, 90 west.
const PLACES := {
	"chowringhee": [Vector3(-4, 0.1, -60), 180.0],
	"new_market": [Vector3(160, 0.1, 0), -80.0],
	"park_street": [Vector3(66, 0.1, 604), -135.0],
	"maidan": [Vector3(-60, 0.1, -250), 38.0],
}

@export var city: CityMap

var _street := ""

@onready var player: Player = $Player
@onready var rig: CameraRig = $CameraRig
@onready var _overlay: Label = $Overlay


func _ready() -> void:
	$Credit.text = CityMap.CREDIT
	Settings.quality_changed.connect(_on_quality_changed)
	_on_quality_changed(Settings.quality)
	_name_street()
	var timer := Timer.new()
	timer.timeout.connect(_name_street)
	add_child(timer)
	timer.start(STREET_NAME_SECONDS)
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--place="):
			go_to(argument.trim_prefix("--place="))
		elif argument.begins_with("--quality="): # For this run only, not saved
			Settings.preview(argument.trim_prefix("--quality=").to_int() as Settings.Quality)
		elif argument == "--bench":
			var views := {}
			for place: String in PLACES:
				views[place] = go_to.bind(place)
			QualityBench.run(get_tree(), views)


func _exit_tree() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _process(_delta: float) -> void:
	_overlay.text = "%s\n%d FPS   %s   %s\nClick: look with the mouse   W A S D: run   Shift: sprint   X: walk   C: crouch   Space: jump\n[Q] Change character   [1] Low  [2] Medium  [3] High  [Esc] Menu" % [
		_street, Engine.get_frames_per_second(), Settings.preset().label,
		Character.PEOPLE[player.character.person].label,
	]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		else:
			get_tree().change_scene_to_file("res://ui/main_menu.tscn")
	elif event is InputEventMouseButton and event.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif event.is_action_pressed("weapon_next"):
		var people := Character.PEOPLE.keys()
		Settings.set_character(people[(people.find(player.character.person) + 1) % people.size()])
		player.character.become(Settings.character)
	elif event.is_action_pressed("weapon_1"):
		Settings.set_quality(Settings.Quality.LOW)
	elif event.is_action_pressed("weapon_2"):
		Settings.set_quality(Settings.Quality.MEDIUM)
	elif event.is_action_pressed("weapon_3"):
		Settings.set_quality(Settings.Quality.HIGH)


func go_to(place: String) -> void:
	if PLACES.has(place):
		var facing := deg_to_rad(PLACES[place][1])
		player.place(Transform3D(Basis(Vector3.UP, facing), PLACES[place][0]))
		rig.yaw = facing
		rig.jump_to_target()


func _name_street() -> void:
	_street = city.street_at(Vector2(player.position.x, player.position.z))


func _on_quality_changed(_quality: Settings.Quality) -> void:
	Settings.apply_to_scene(rig.camera, $Daylight/Sun)
