extends Node3D
## Fly through the 3D city. Click to look around with the mouse, move keys to fly.
## `-- --view=<name>` starts at one of VIEWS, `-- --quality=<0 to 2>` tries a quality
## level without saving it, and `-- --bench` measures everything.

const SPEED := 14.0
const FAST := 5.0
const LOOK := 0.0025
const LOWEST := 0.6

## Camera position, and the point it looks at.
const VIEWS := {
	"chowringhee": [Vector3(-4, 1.8, -60), Vector3(-8, 4, 60)],
	"flyover": [Vector3(-85, 2.0, 330), Vector3(-45, 4, 400)],
	"deck": [Vector3(-36, 7.4, 330), Vector3(-52, 6.5, 460)],
	"new_market": [Vector3(160, 1.8, 0), Vector3(260, 6, -20)],
	"maidan": [Vector3(-60, 1.8, -250), Vector3(-148, 14, -365)],
	"park_street": [Vector3(66, 1.8, 604), Vector3(160, 4.5, 700)],
	"tank": [Vector3(-34, 2.2, 88), Vector3(-75, 0.5, 40)],
	"roofs": [Vector3(-60, 70, 120), Vector3(140, 0, -120)],
}

@export var city: CityMap

@onready var _camera: Camera3D = $Camera
@onready var _sun: DirectionalLight3D = $Daylight/Sun
@onready var _overlay: Label = $Overlay


func _ready() -> void:
	$Credit.text = CityMap.CREDIT
	Settings.quality_changed.connect(_on_quality_changed)
	_on_quality_changed(Settings.quality)
	go_to("chowringhee")
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--view="):
			go_to(argument.trim_prefix("--view="))
		elif argument.begins_with("--quality="): # For this run only, not saved
			Settings.preview(argument.trim_prefix("--quality=").to_int() as Settings.Quality)
		elif argument.begins_with("--evening="):
			Settings.evening = argument.ends_with("1")
		elif argument == "--bench":
			var views := {}
			for view: String in VIEWS:
				views[view] = go_to.bind(view)
			QualityBench.run(get_tree(), views)


func _exit_tree() -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _process(delta: float) -> void:
	var move := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	var climb := Input.get_axis("crouch", "jump")
	var speed := SPEED * (FAST if Input.is_action_pressed("sprint") else 1.0)
	_camera.position += (_camera.basis * Vector3(move.x, 0, move.y) + Vector3.UP * climb) * speed * delta
	_camera.position.y = maxf(_camera.position.y, LOWEST)
	_overlay.text = "%s\n%d FPS   %s   Draw calls: %d   Triangles: %d\nClick: look around   Move keys: fly   Jump / crouch: up / down   Sprint: faster\n[T] Day or evening   [1] Low  [2] Medium  [3] High  [Esc] Menu" % [
		city.street_at(Vector2(_camera.position.x, _camera.position.z)),
		Engine.get_frames_per_second(), Settings.preset().label,
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
	]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		else:
			get_tree().change_scene_to_file("res://ui/main_menu.tscn")
	elif event is InputEventMouseButton and event.pressed:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
	elif event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		_camera.rotation.y -= event.relative.x * LOOK
		_camera.rotation.x = clampf(_camera.rotation.x - event.relative.y * LOOK, -1.5, 1.5)
	elif event.is_action_pressed("weapon_1"):
		Settings.set_quality(Settings.Quality.LOW)
	elif event.is_action_pressed("weapon_2"):
		Settings.set_quality(Settings.Quality.MEDIUM)
	elif event.is_action_pressed("weapon_3"):
		Settings.set_quality(Settings.Quality.HIGH)


func go_to(view: String) -> void:
	if VIEWS.has(view):
		_camera.look_at_from_position(VIEWS[view][0], VIEWS[view][1])


func _on_quality_changed(_quality: Settings.Quality) -> void:
	Settings.apply_to_scene(_camera, _sun)
