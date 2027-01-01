class_name CarEffects
extends Node3D
## Engine, tyres, crashes, smoke and explosions. Changes nothing in the game.

const ENGINE := preload("res://assets/sounds/engine.wav")
const SKID := preload("res://assets/sounds/skid.wav")
const CRASH := preload("res://assets/sounds/crash.wav")
const EXPLOSION := preload("res://assets/sounds/explosion.wav")
const DOOR := preload("res://assets/sounds/door.wav")

const HEARD := 90.0 # Metres
const SMOKES_BELOW := 0.4 # Share of its strength
const PUFF_EVERY := 0.09
const GEARS := 4.0

var _garage: Garage
var _engines := {} # Car -> AudioStreamPlayer3D, only while driven or burning
var _tyres := {}
var _voices: Array[AudioStreamPlayer3D] = []
var _next_voice := 0
var _smoke: ShotEffects.Pool # Of explosions
var _smoking := {} # Car -> GPUParticles3D
var _bursts := Bursts.new()
var _dust: ShotEffects.Pool
var _fire: ShotEffects.Pool
var _next_puff := 0.0


func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	var square := QuadMesh.new()
	_smoke = ShotEffects.Pool.new(self, square, Color(0.12, 0.11, 0.1, 0.55), 1.0, 40)
	_dust = ShotEffects.Pool.new(self, square, Color(0.8, 0.78, 0.74, 0.35), 1.0, 30)
	_fire = ShotEffects.Pool.new(self, square, Color(1.0, 0.45, 0.08, 0.85), 1.0, 30)
	add_child(_bursts)
	for i in 5:
		_voices.append(_new_voice(22.0))


func watch(garage: Garage) -> void:
	_garage = garage
	garage.exploded.connect(_on_exploded)
	for car in garage.cars:
		car.crashed.connect(func(speed: float, where: Vector3) -> void:
			_play(CRASH, where, linear_to_db(clampf(speed / 14.0, 0.15, 1.0))))


func listen_to(fighter: Fighter) -> void:
	fighter.sat_down_or_got_up.connect(func() -> void: _play(DOOR, fighter.global_position, 0.0))


func warm_up(camera: Camera3D) -> void:
	var before := Transform3D(Basis.from_scale(ShotEffects.NEVER), camera.global_position - camera.global_basis.z)
	for pool: ShotEffects.Pool in [_smoke, _dust, _fire]:
		pool.show(before, 0.3)
	_bursts.warm_up(camera)


func _process(delta: float) -> void:
	_smoke.pass_time(delta, 1.1)
	_dust.pass_time(delta, 2.0)
	_fire.pass_time(delta, 1.6)
	for pool: ShotEffects.Pool in [_smoke, _fire]:
		for node in pool.nodes:
			if node.visible:
				node.global_position.y += delta * 1.6
	var camera := get_viewport().get_camera_3d()
	if not _garage or not camera:
		return
	_next_puff -= delta
	var puff := _next_puff <= 0.0
	if puff:
		_next_puff = PUFF_EVERY
	for car in _garage.cars:
		var near := car.global_position.distance_to(camera.global_position) < HEARD
		_sound(car, near)
		if puff and near:
			_puff(car, camera.global_basis)
		_let_smoke(car)


func _sound(car: Car, near: bool) -> void:
	var running := near and car.driver != null and not car.is_wreck
	if running:
		var engine := _loop(_engines, car, ENGINE)
		var share := absf(car.speed()) / car.model.top_speed * GEARS
		var gear := minf(floorf(share), GEARS - 1.0)
		var turning := 0.75 + 0.18 * gear + (share - gear) * (0.95 - 0.1 * gear) # Falls at each change of gear
		engine.pitch_scale = lerpf(engine.pitch_scale, turning, 0.2)
		engine.volume_db = lerpf(engine.volume_db, -3.0 if car.throttle else -9.0, 0.15)
	elif _engines.has(car):
		_end(_engines, car)
	if near and car.sliding > 0.5:
		_loop(_tyres, car, SKID).volume_db = linear_to_db(clampf(car.sliding / 7.0, 0.05, 0.8))
	elif _tyres.has(car):
		_end(_tyres, car)
	for players: Dictionary in [_engines, _tyres]:
		if players.has(car):
			players[car].global_position = car.global_position + Vector3.UP * 0.6


func _let_smoke(car: Car) -> void:
	var smokes := car.is_wreck or car.strength_share() < SMOKES_BELOW
	if smokes and not _smoking.has(car):
		_smoking[car] = Bursts.smoke()
		add_child(_smoking[car])
	if _smoking.has(car):
		_smoking[car].emitting = smokes
		_smoking[car].global_position = car.global_position + Basis(Vector3.UP, car.heading) * Vector3(0, 1.0, -car.extents().z * 0.65)


func _puff(car: Car, facing: Basis) -> void:
	var turned := Basis(Vector3.UP, car.heading)
	var bonnet := car.global_position + turned * Vector3(randf_range(-0.4, 0.4), 1.0, -car.extents().z * 0.65)
	if car.fire_left > 0.0:
		_fire.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * randf_range(0.5, 0.9)), bonnet), 0.45)
	if car.sliding > 1.5:
		for side: float in [-0.75, 0.75]:
			var wheel := car.global_position + turned * Vector3(side, 0.2, car.extents().z * 0.6)
			_dust.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * 0.5), wheel), 0.6)


func _on_exploded(car: Car) -> void:
	var middle := car.global_position + Vector3.UP
	_play(EXPLOSION, middle, 6.0)
	_bursts.throw(Bursts.Kind.EMBERS, middle, Vector3.UP)
	var camera := get_viewport().get_camera_3d()
	var facing := camera.global_basis if camera else Basis()
	for i in 14:
		var way := Vector3(randf_range(-1, 1), randf_range(-0.2, 1.2), randf_range(-1, 1)) * 1.8
		_fire.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * randf_range(1.4, 3.0)), middle + way), randf_range(0.35, 0.7))
		_smoke.show(Transform3D(facing * Basis.from_scale(Vector3.ONE * randf_range(1.4, 2.6)), middle + way * 1.3), randf_range(1.2, 2.2))


func _loop(players: Dictionary, car: Car, sound: AudioStream) -> AudioStreamPlayer3D:
	if not players.has(car):
		players[car] = _new_voice(12.0)
		players[car].stream = sound
		players[car].global_position = car.global_position
		players[car].play()
	return players[car]


func _end(players: Dictionary, car: Car) -> void:
	players[car].queue_free()
	players.erase(car)


func _new_voice(loud_within: float) -> AudioStreamPlayer3D:
	var voice := AudioStreamPlayer3D.new()
	voice.unit_size = loud_within
	voice.max_distance = 260.0
	voice.attenuation_filter_cutoff_hz = 20500 # Off: it is not available in browsers
	add_child(voice)
	return voice


func _play(sound: AudioStream, where: Vector3, decibels: float) -> void:
	var voice := _voices[_next_voice]
	_next_voice = (_next_voice + 1) % _voices.size()
	voice.stream = sound
	voice.volume_db = decibels
	voice.pitch_scale = randf_range(0.93, 1.07)
	voice.global_position = where
	voice.play()
