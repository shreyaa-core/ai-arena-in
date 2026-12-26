class_name PracticeOpponent
extends Node
## Plays a Fighter through the same PlayerInput a person uses, so there is someone to
## fight before Phase 8 brings other players. Not meant to be clever: it looks for
## the nearest rival, then stops to shoot in bursts, not very well.

const SEES := 70.0
const THINK_SECONDS := 0.2
const REACTION := 0.45
const TURNS := 5.0 # Radians per second at most
const MISSES_BY := 0.045 # Radians; its aim drifts within this

var fighter: Fighter
var others: Array[Fighter] = []

var _input := PlayerInput.new()
var _target: Fighter
var _seen_for := 0.0
var _think := 0.0
var _burst := 0.0
var _strafe := 0.0
var _turning_away := 0.0
var _away := 0.0
var _time := randf() * 100.0
var _chance := RandomNumberGenerator.new()


func _ready() -> void:
	_chance.randomize()
	_input.yaw = _chance.randf() * TAU


func _physics_process(delta: float) -> void:
	_time += delta
	_think -= delta
	_input.slot = -1
	if _think <= 0.0:
		_think = THINK_SECONDS
		_decide()
	if _target and _target.health.alive():
		_fight(delta)
	else:
		_wander(delta)
	fighter.step(_input, delta)


func _decide() -> void:
	var before := _target
	_target = null
	var nearest := SEES
	for other in others:
		var distance := other.global_position.distance_to(fighter.global_position)
		if other != fighter and other.health.alive() and distance < nearest and _can_see(other):
			nearest = distance
			_target = other
	if _target != before:
		_seen_for = 0.0
	_strafe = [-1.0, 0.0, 0.0, 1.0][_chance.randi() % 4] if _chance.randf() < 0.25 else _strafe


func _can_see(other: Fighter) -> bool:
	# From the eyes to the chest: shooting at someone behind a parked car hits only the car
	var chest := other.eyes() if other.car else other.eyes() - Vector3.UP * 0.35
	var query := PhysicsRayQueryParameters3D.create(fighter.eyes(), chest, Car.WORLD | Car.LAYER)
	if other.car:
		query.exclude = [other.car.get_rid()]
	return fighter.get_world_3d().direct_space_state.intersect_ray(query).is_empty()


func _fight(delta: float) -> void:
	_seen_for += delta
	var to := _target.eyes() - Vector3.UP * 0.35 - fighter.eyes()
	var yaw := atan2(-to.x, -to.z) + sin(_time * 1.7) * MISSES_BY
	var pitch := atan2(to.y, Vector2(to.x, to.z).length()) + sin(_time * 2.3) * MISSES_BY * 0.6
	_input.yaw = rotate_toward(_input.yaw, yaw, TURNS * delta)
	_input.pitch = rotate_toward(_input.pitch, pitch, TURNS * delta)
	_input.move = Vector2(_strafe, 0.0 if to.length() < 35.0 else -0.6)
	_input.sprint = false
	_input.aim = to.length() > 12.0
	_burst -= delta
	if _burst < -0.9: # Pause between bursts
		_burst = _chance.randf_range(0.25, 0.6)
	_input.fire = _burst > 0.0 and _seen_for > REACTION and absf(angle_difference(_input.yaw, yaw)) < 0.06


## Heads for whoever is nearest, not in a straight line, and turns away from walls.
func _wander(delta: float) -> void:
	_input.aim = false
	_input.fire = false
	_input.pitch = 0.0
	_input.move = Vector2(0, -1)
	_turning_away -= delta
	if _turning_away > 0.0:
		_input.yaw += _away * delta
		return
	if fighter.is_on_floor() and Vector2(fighter.velocity.x, fighter.velocity.z).length() < 1.5:
		_turning_away = _chance.randf_range(0.3, 0.9)
		_away = [-3.5, 3.5][_chance.randi() % 2]
	var nearest := INF
	var to := Vector3.ZERO
	for other in others:
		var way := other.global_position - fighter.global_position
		if other != fighter and other.health.alive() and way.length() < nearest:
			nearest = way.length()
			to = way
	if to:
		_input.yaw = rotate_toward(_input.yaw, atan2(-to.x, -to.z) + sin(_time * 0.5) * 0.9, 0.8 * delta)
