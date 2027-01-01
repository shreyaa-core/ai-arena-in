class_name Daylight
extends Node3D
## Sun, sky, bloom, colours, lamps and falling leaves, by day or in the evening.
## What of it is shown depends on the quality level. T switches between the two.

const DAY := {
	"evening": 0.0, "sun_turn": Vector3(-45, 40, 0), "sun": Color(1.0, 0.94, 0.83), "sun_share": 1.0,
	"sky_top": Color(0.16, 0.36, 0.66), "horizon": Color(0.82, 0.78, 0.7), "clouds": Color(1, 1, 1, 0.8),
	"ambient": Color(0.78, 0.82, 0.88), "ambient_energy": 0.66, "fog": Color(0.82, 0.78, 0.7),
	"bloom": 0.35, "threshold": 0.95, "contrast": 1.06, "saturation": 1.1,
	"grade": [Color(0.0, 0.004, 0.02), Color(0.5, 0.497, 0.485), Color(1.0, 0.995, 0.965)],
}
const EVENING := {
	"evening": 1.0, "sun_turn": Vector3(-17, 62, 0), "sun": Color(1.0, 0.6, 0.32), "sun_share": 1.0,
	"sky_top": Color(0.12, 0.2, 0.4), "horizon": Color(0.98, 0.56, 0.32), "clouds": Color(1.0, 0.66, 0.52, 0.85),
	"ambient": Color(0.6, 0.62, 0.72), "ambient_energy": 0.6, "fog": Color(0.78, 0.5, 0.4),
	"bloom": 0.75, "threshold": 0.8, "contrast": 1.08, "saturation": 1.12,
	"grade": [Color(0.004, 0.006, 0.025), Color(0.5, 0.492, 0.49), Color(1.0, 0.975, 0.93)],
}
const LAMP_NEAR := 24.0 # Metres at which a lamp's real light starts to fade
const LAMP_FAR := 38.0
const LOOK_EVERY := 0.2 # Seconds between looks for the nearest lamps

@onready var sun: DirectionalLight3D = $Sun
@onready var _environment: Environment = $WorldEnvironment.environment

var _disc := DirectionalLight3D.new() # The sun one sees; the one that shines is too weak for that
var _lamps: PackedVector3Array = []
var _lights: Array[OmniLight3D] = []
var _leaves: GPUParticles3D
var _next_look := 0.0


func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	sun.sky_mode = DirectionalLight3D.SKY_MODE_LIGHT_ONLY
	_disc.sky_mode = DirectionalLight3D.SKY_MODE_SKY_ONLY
	_disc.light_energy = 1.6
	_disc.light_angular_distance = 1.2
	add_child(_disc)
	_leaves = _falling_leaves()
	add_child(_leaves)
	Settings.quality_changed.connect(func(_quality: Settings.Quality) -> void: _apply.call_deferred())
	_apply.call_deferred() # After the scene has set its own part, and with the city there


func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode == KEY_T:
		Settings.set_evening(not Settings.evening)


func _apply() -> void:
	var look := EVENING if Settings.evening else DAY
	var level := Settings.preset()
	RenderingServer.global_shader_parameter_set("evening", look.evening)
	sun.rotation_degrees = look.sun_turn
	sun.light_color = look.sun
	_disc.rotation = sun.rotation
	_disc.light_color = look.sun
	sun.light_energy = level.sun_energy * look.sun_share
	var sky: ProceduralSkyMaterial = _environment.sky.sky_material
	sky.sky_top_color = look.sky_top
	sky.sky_horizon_color = look.horizon
	sky.ground_bottom_color = look.horizon
	sky.ground_horizon_color = look.horizon
	sky.sky_cover_modulate = look.clouds
	TankMaker.WATER.set_shader_parameter("sky_top", look.sky_top)
	TankMaker.WATER.set_shader_parameter("horizon", look.horizon)
	TankMaker.WATER.set_shader_parameter("sun_color", look.sun)
	TankMaker.WATER.set_shader_parameter("to_sun", sun.global_basis.z)
	TankMaker.WATER.set_shader_parameter("brightness", look.ambient_energy * 1.2)
	_environment.ambient_light_color = look.ambient
	_environment.ambient_light_energy = look.ambient_energy
	_environment.fog_light_color = look.fog
	_environment.glow_enabled = level.bloom
	_environment.glow_intensity = look.bloom
	_environment.glow_hdr_threshold = look.threshold
	_environment.adjustment_enabled = true
	_environment.adjustment_contrast = look.contrast
	_environment.adjustment_saturation = look.saturation
	_environment.adjustment_color_correction = _grade(look.grade)

	for node in get_tree().get_nodes_in_group("evening_only"):
		node.visible = Settings.evening
	_leaves.amount_ratio = level.leaves
	_leaves.emitting = level.leaves > 0.0
	_light_lamps(level.lamps if Settings.evening else 0)


## Shadows a little blue, highlights a little warm.
func _grade(colors: Array) -> GradientTexture1D:
	var gradient := Gradient.new()
	gradient.offsets = [0.0, 0.5, 1.0]
	gradient.colors = PackedColorArray(colors)
	var texture := GradientTexture1D.new()
	texture.gradient = gradient
	return texture


func _process(delta: float) -> void:
	var camera := get_viewport().get_camera_3d()
	if not camera:
		return
	_leaves.global_position = camera.global_position + Vector3(0, 7, 0) - camera.global_basis.z * 8.0
	if _lights.is_empty():
		return
	_next_look -= delta
	if _next_look <= 0.0:
		_next_look = LOOK_EVERY
		_move_lights(camera.global_position)
	for light in _lights:
		var away := light.global_position.distance_to(camera.global_position)
		light.light_energy = 2.4 * smoothstep(LAMP_FAR, LAMP_NEAR, away)


func _light_lamps(count: int) -> void:
	if count and _lamps.is_empty():
		for copies: MultiMeshInstance3D in get_tree().get_nodes_in_group("street_lamps"):
			for i in copies.multimesh.instance_count:
				_lamps.append(copies.global_transform * copies.multimesh.get_instance_transform(i) * CityBuilder.BULB)
	while _lights.size() > count:
		_lights.pop_back().queue_free()
	while _lights.size() < count:
		var light := OmniLight3D.new()
		light.light_color = Color(1.0, 0.7, 0.4)
		light.omni_range = 13.0
		light.light_energy = 0.0
		light.position.y = -100.0
		add_child(light)
		_lights.append(light)
	_next_look = 0.0


## There are 1,500 lamps, but only the few nearest really shine on things. A light stays
## with its lamp until that is no longer among them; by then it has faded out.
func _move_lights(from: Vector3) -> void:
	var near: Array[Vector3] = []
	for lamp in _lamps:
		if absf(lamp.x - from.x) < LAMP_FAR and absf(lamp.z - from.z) < LAMP_FAR:
			near.append(lamp)
	near.sort_custom(func(a: Vector3, b: Vector3) -> bool: return a.distance_squared_to(from) < b.distance_squared_to(from))
	near = near.slice(0, _lights.size())
	var idle: Array[OmniLight3D] = []
	for light in _lights:
		if near.has(light.global_position):
			near.erase(light.global_position)
		else:
			idle.append(light)
	for light in idle:
		light.global_position = near.pop_back() if near else Vector3(0, -100, 0)


func _falling_leaves() -> GPUParticles3D:
	var how := TankMaker.flight({
		"direction": Vector3(1, -0.3, 0.3), "spread": deg_to_rad(40.0), "speed": Vector2(0.3, 0.9),
		"pull": Vector3(0.12, -0.35, 0.05), "drag": 0.35, "box": Vector3(18, 2, 18), "sway": 0.7, "size": Vector2(0.6, 1.3),
		"first": Color("a8b45a"), "middle": Color("c9973f"), "last": Color("d0542e"), "one_color": true,
	})
	var leaf := QuadMesh.new()
	leaf.size = Vector2(0.07, 0.045)
	var look := ShaderMaterial.new()
	look.shader = TankMaker.DROP
	look.set_shader_parameter("softness", 0.2)
	look.set_shader_parameter("glow", 0.7)
	leaf.material = look
	var node := GPUParticles3D.new()
	node.name = "Leaves"
	node.amount = 110
	node.lifetime = 9.0
	node.preprocess = 6.0
	node.local_coords = false
	node.process_material = how
	node.draw_pass_1 = leaf
	node.visibility_aabb = AABB(Vector3(-25, -14, -25), Vector3(50, 22, 50))
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return node
