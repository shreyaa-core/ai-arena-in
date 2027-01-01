class_name Bursts
extends Node3D
## Particle systems for what flies about in a fight: sparks from metal, chips from walls,
## embers and smoke from burning cars. Made once and used again, so they cost little.

enum Kind { SPARKS, CHIPS, EMBERS }

const COUNTS := {Kind.SPARKS: 8, Kind.CHIPS: 10, Kind.EMBERS: 3}

var _systems := {} # Kind -> Array[GPUParticles3D]
var _next := {}


func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	for kind: Kind in COUNTS:
		_systems[kind] = []
		_next[kind] = 0
		for i in COUNTS[kind]:
			var system := _make(kind)
			add_child(system)
			_systems[kind].append(system)


## Throws particles from `where`, mostly along `way`.
func throw(kind: Kind, where: Vector3, way: Vector3) -> void:
	var system: GPUParticles3D = _systems[kind][_next[kind]]
	_next[kind] = (_next[kind] + 1) % COUNTS[kind]
	system.global_transform = Transform3D(Basis.looking_at(way, Vector3.UP if absf(way.normalized().y) < 0.99 else Vector3.RIGHT), where)
	system.restart()
	system.emitting = true


## One of each just in front of the camera, unseen, so the first real one does not stutter.
func warm_up(camera: Camera3D) -> void:
	for kind: Kind in COUNTS:
		throw(kind, camera.global_position - camera.global_basis.z * 60.0 + Vector3.UP * 40.0, Vector3.UP)


func _make(kind: Kind) -> GPUParticles3D:
	var system := GPUParticles3D.new()
	match kind:
		Kind.SPARKS:
			system.amount = 14
			system.lifetime = 0.45
			system.process_material = TankMaker.flight({
				"direction": Vector3.FORWARD, "spread": deg_to_rad(55.0), "speed": Vector2(2.5, 8.0), "pull": Vector3(0, -12, 0),
				"first": Color(1.0, 0.95, 0.7), "middle": Color(1.0, 0.6, 0.15), "last": Color(0.8, 0.2, 0.02, 0.0),
			})
			system.draw_pass_1 = _drop(0.03, 2.2, 0.6)
		Kind.CHIPS:
			system.amount = 10
			system.lifetime = 0.6
			system.process_material = TankMaker.flight({
				"direction": Vector3.FORWARD, "spread": deg_to_rad(45.0), "speed": Vector2(1.0, 4.0),
				"first": Color(0.62, 0.57, 0.5), "middle": Color(0.55, 0.5, 0.44), "last": Color(0.5, 0.46, 0.4, 0.0),
			})
			system.draw_pass_1 = _drop(0.045, 1.0, 0.6)
		Kind.EMBERS:
			system.amount = 70
			system.lifetime = 1.8
			system.process_material = TankMaker.flight({
				"direction": Vector3.FORWARD, "spread": deg_to_rad(80.0), "speed": Vector2(3.0, 13.0), "pull": Vector3(0, -7, 0), "drag": 0.35,
				"first": Color(1.0, 0.9, 0.5), "middle": Color(1.0, 0.45, 0.08), "last": Color(0.4, 0.05, 0.0, 0.0),
			})
			system.draw_pass_1 = _drop(0.09, 2.2, 0.6)
	system.one_shot = true
	system.explosiveness = 0.95
	system.emitting = false
	system.local_coords = false
	system.visibility_aabb = AABB(Vector3.ONE * -14.0, Vector3.ONE * 28.0)
	system.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return system


## Smoke that keeps rising, for a car that is damaged or burnt out.
static func smoke() -> GPUParticles3D:
	var system := GPUParticles3D.new()
	system.amount = 26
	system.lifetime = 2.4
	system.local_coords = false
	system.process_material = TankMaker.flight({
		"spread": deg_to_rad(14.0), "speed": Vector2(1.2, 2.4), "pull": Vector3(0.35, 0.4, 0.1), "box": Vector3(0.3, 0.1, 0.3),
		"size": Vector2(0.7, 1.2), "growth": Vector2(0.5, 3.0),
		"first": Color(0.1, 0.09, 0.08, 0.5), "middle": Color(0.2, 0.19, 0.18, 0.3), "last": Color(0.35, 0.34, 0.33, 0.0),
	})
	system.draw_pass_1 = _drop(0.7, 1.0, 1.0)
	system.visibility_aabb = AABB(Vector3(-5, -2, -5), Vector3(10, 14, 10))
	system.visibility_range_end = 150.0
	system.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return system


static func _drop(size: float, glow: float, softness: float) -> QuadMesh:
	var square := QuadMesh.new()
	square.size = Vector2.ONE * size
	var look := ShaderMaterial.new()
	look.shader = TankMaker.DROP
	look.set_shader_parameter("glow", glow)
	look.set_shader_parameter("softness", softness)
	square.material = look
	return square
