extends Node3D
## Graphics test: a city-sized load, used to see what a computer can handle.
## `-- --bench` measures every quality level, prints the results and quits.

const GRID := 68 # 68 x 68 blocks is close to the 4,677 buildings on the real map
const SPACING := 26.0
const CHUNK := 4 # Blocks per side of one draw batch, so batches out of view are skipped
const ORBIT_METRES := 60.0

@export var block_mesh: Mesh

@onready var _camera: Camera3D = $Camera
@onready var _sun: DirectionalLight3D = $Daylight/Sun
@onready var _overlay: Label = $Overlay

var _angle := 0.0


func _ready() -> void:
	_build_blocks()
	Settings.quality_changed.connect(_on_quality_changed)
	_on_quality_changed(Settings.quality)
	if "--bench" in OS.get_cmdline_user_args():
		QualityBench.run(get_tree(), {"orbit": func() -> void: pass})


func _process(delta: float) -> void:
	_angle += delta * 0.15
	_camera.position = Vector3(cos(_angle) * ORBIT_METRES, 9.0, sin(_angle) * ORBIT_METRES)
	_camera.look_at(Vector3(0.0, 6.0, 0.0))
	_overlay.text = "%d FPS   %s\nDraw calls: %d\nTriangles: %d\n[1] Low  [2] Medium  [3] High  [Esc] Menu" % [
		Engine.get_frames_per_second(),
		Settings.preset().label,
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
	]


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		get_tree().change_scene_to_file("res://ui/main_menu.tscn")
	elif event.is_action_pressed("weapon_1"):
		Settings.set_quality(Settings.Quality.LOW)
	elif event.is_action_pressed("weapon_2"):
		Settings.set_quality(Settings.Quality.MEDIUM)
	elif event.is_action_pressed("weapon_3"):
		Settings.set_quality(Settings.Quality.HIGH)


func _on_quality_changed(_quality: Settings.Quality) -> void:
	Settings.apply_to_scene(_camera, _sun)


func _build_blocks() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 700016 # Same city every run, so results can be compared
	for cx in range(0, GRID, CHUNK):
		for cz in range(0, GRID, CHUNK):
			var batch := MultiMesh.new()
			batch.transform_format = MultiMesh.TRANSFORM_3D
			batch.use_colors = true
			batch.mesh = block_mesh
			batch.instance_count = CHUNK * CHUNK
			for i in CHUNK * CHUNK:
				var size := Vector3(rng.randf_range(10, 18), rng.randf_range(6, 26), rng.randf_range(10, 18))
				var x := (cx + i % CHUNK - GRID / 2.0 + 0.5) * SPACING
				var z := (cz + floorf(i / float(CHUNK)) - GRID / 2.0 + 0.5) * SPACING
				batch.set_instance_transform(i, Transform3D(Basis.from_scale(size), Vector3(x, size.y / 2.0, z)))
				batch.set_instance_color(i, Color.from_hsv(rng.randf_range(0.04, 0.13), rng.randf_range(0.1, 0.45), rng.randf_range(0.6, 0.95)))
			var node := MultiMeshInstance3D.new()
			node.multimesh = batch
			add_child(node)
