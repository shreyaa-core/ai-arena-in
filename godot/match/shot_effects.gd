class_name ShotEffects
extends Node3D
## Shows and plays shots: flash, trail, dust, bullet marks and sound. Changes nothing
## in the game. All parts are made once and used again, so firing costs little.

const SHADER := preload("res://match/effects.gdshader")
const RELOAD := preload("res://assets/sounds/reload.wav")
const EMPTY := preload("res://assets/sounds/empty.wav")
const HURT := preload("res://assets/sounds/hurt.wav")

const TRAIL_SECONDS := 0.07
const FLASH_SECONDS := 0.05
const DUST_SECONDS := 0.3
const NEVER := Vector3.ONE * 0.0001


## Copies of one shape, handed out in turn.
class Pool:
	var nodes: Array[MeshInstance3D] = []
	var left: PackedFloat32Array = []
	var next := 0

	func _init(owner: Node3D, mesh: Mesh, color: Color, softness: float, count: int) -> void:
		var material := ShaderMaterial.new()
		material.shader = SHADER
		material.set_shader_parameter("color", color)
		material.set_shader_parameter("softness", softness)
		for i in count:
			var node := MeshInstance3D.new()
			node.mesh = mesh
			node.material_override = material
			node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			node.visible = false
			owner.add_child(node)
			nodes.append(node)
			left.append(0.0)

	func show(where: Transform3D, seconds: float) -> void:
		nodes[next].global_transform = where
		nodes[next].visible = true
		left[next] = seconds
		next = (next + 1) % nodes.size()

	## Hides what is over. The rest grows by `spread` of its size each second.
	func pass_time(delta: float, spread: float) -> void:
		for i in nodes.size():
			if left[i] > 0.0:
				left[i] -= delta
				nodes[i].visible = left[i] > 0.0
				if spread > 0.0:
					nodes[i].scale *= 1.0 + delta * spread


var _trails: Pool
var _flashes: Pool
var _dust: Pool
var _blood: Pool
var _marks: Pool
var _bursts := Bursts.new()
var _voices: Array[AudioStreamPlayer3D] = []
var _next_voice := 0


func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	var square := QuadMesh.new()
	var rod := BoxMesh.new()
	rod.size = Vector3(0.02, 0.02, 1.0)
	_trails = Pool.new(self, rod, Color(1.0, 0.85, 0.5, 0.55), 0.0, 24)
	_flashes = Pool.new(self, square, Color(1.0, 0.75, 0.3, 0.95), 1.0, 12)
	_dust = Pool.new(self, square, Color(0.72, 0.68, 0.6, 0.6), 1.0, 24)
	_blood = Pool.new(self, square, Color(0.55, 0.06, 0.05, 0.75), 1.0, 12)
	_marks = Pool.new(self, square, Color(0.06, 0.06, 0.06, 0.85), 1.0, 60)
	add_child(_bursts)
	for i in 14:
		var voice := AudioStreamPlayer3D.new()
		voice.unit_size = 14.0
		voice.max_distance = 260.0
		voice.attenuation_filter_cutoff_hz = 20500 # Off: it is not available in browsers
		add_child(voice)
		_voices.append(voice)


## Draws one of each, too small to see, so the first shot does not stutter.
func warm_up(camera: Camera3D) -> void:
	var before := Transform3D(Basis.from_scale(NEVER), camera.global_position - camera.global_basis.z)
	for pool: Pool in [_trails, _flashes, _dust, _blood, _marks]:
		pool.show(before, 0.3)
	_bursts.warm_up(camera)


func watch(fighter: Fighter) -> void:
	fighter.fired.connect(_on_fired)
	fighter.trigger_clicked.connect(func() -> void: _play(EMPTY, fighter.eyes(), 0.0))
	fighter.health.hurt.connect(func(_amount: float, _from: Vector3) -> void: _play(HURT, fighter.eyes(), -4.0))
	fighter.reload_started.connect(func() -> void: _play(RELOAD, fighter.eyes(), -4.0))


func _process(delta: float) -> void:
	_trails.pass_time(delta, 0.0)
	_flashes.pass_time(delta, 0.0)
	_dust.pass_time(delta, 3.0)
	_blood.pass_time(delta, 3.0)


func _on_fired(shooter: Fighter, strikes: Array[Gunfire.Strike]) -> void:
	var gun := shooter.arsenal.gun()
	var muzzle := shooter.character.point_on_item(gun.muzzle)
	_play(gun.sound, muzzle, 0.0)
	var camera := get_viewport().get_camera_3d()
	var facing := camera.global_basis if camera else Basis()
	if not shooter.scoped() or not shooter.rig:
		_flashes.show(Transform3D(facing * Basis(Vector3.BACK, randf() * TAU) * Basis.from_scale(Vector3.ONE * randf_range(0.28, 0.42)), muzzle), FLASH_SECONDS)
	for strike in strikes:
		var way := strike.point - muzzle
		var length := way.length()
		if length > 1.0:
			var aim := Basis.looking_at(way / length, Vector3.UP if absf(way.y) < length * 0.99 else Vector3.RIGHT)
			_trails.show(Transform3D(aim * Basis.from_scale(Vector3(1, 1, length)), muzzle + way / 2.0), TRAIL_SECONDS)
		if strike.kind == Gunfire.Hit.PERSON:
			_blood.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * 0.22), strike.point), DUST_SECONDS)
		elif strike.kind == Gunfire.Hit.CAR: # Moves on, so no mark stays in the air
			_flashes.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * 0.18), strike.point + strike.normal * 0.04), FLASH_SECONDS)
			_bursts.throw(Bursts.Kind.SPARKS, strike.point + strike.normal * 0.03, strike.normal)
		elif strike.kind == Gunfire.Hit.WALL:
			_dust.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * 0.25), strike.point + strike.normal * 0.06), DUST_SECONDS)
			var wall := Basis.looking_at(-strike.normal, Vector3.UP if absf(strike.normal.y) < 0.99 else Vector3.RIGHT)
			_marks.show(Transform3D(wall * Basis.from_scale(Vector3.ONE * 0.09), strike.point + strike.normal * 0.008), 1.0)
			_bursts.throw(Bursts.Kind.CHIPS, strike.point + strike.normal * 0.03, strike.normal)


func _play(sound: AudioStream, where: Vector3, decibels: float) -> void:
	var voice := _voices[_next_voice]
	_next_voice = (_next_voice + 1) % _voices.size()
	voice.stream = sound
	voice.volume_db = decibels
	voice.pitch_scale = randf_range(0.95, 1.05)
	voice.global_position = where
	voice.play()
