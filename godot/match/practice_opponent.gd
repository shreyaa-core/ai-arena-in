class_name PracticeOpponent
extends Node
## Plays a Fighter through the same PlayerInput a person uses, so a match is never empty.
## Not meant to be clever: it looks for the nearest rival, then stops to shoot in bursts,
## not very well. In a round it also collects things and stays in the safe zone.

const SEES := 70.0
const THINK_SECONDS := 0.2
const REACTION := 0.45
const TURNS := 5.0 # Radians per second at most
const LOOKS_FOR_LOOT := 60.0 # Metres
const GIVES_UP := 12.0 # Seconds on the way to one thing
const NEW_WAY := 4.0 # Seconds before it thinks about the way again
const HURT := 55.0 # Uses a health kit below this
const MISSES_BY := 0.045 # Radians; its aim drifts within this

var fighter: Fighter
var others: Array[Fighter] = []
## Only in a match with rounds.
var the_round: Round
var loot: Loot
var paths: WalkingMap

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
var _way: PackedVector2Array = []
var _way_age := INF
var _after: Loot.Item # What it is on the way to
var _after_for := 0.0
var _given_up := {} # Ids of things it could not reach


func _ready() -> void:
	_chance.randomize()
	_input.yaw = _chance.randf() * TAU


func _physics_process(delta: float) -> void:
	_time += delta
	_think -= delta
	_input.slot = -1
	_input.heal = false
	if _think <= 0.0:
		_think = THINK_SECONDS
		_decide()
	if is_instance_valid(_target) and _target.health.alive():
		_fight(delta)
	else:
		_wander(delta)
	fighter.step(_input, delta)


func _decide() -> void:
	var before := _target if is_instance_valid(_target) else null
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
	if _in_a_round():
		_input.slot = _best_gun(nearest if _target else 25.0)
		_input.heal = fighter.health.health < HURT and fighter.arsenal.medkits > 0 and _chance.randf() < 0.4


func _in_a_round() -> bool:
	return the_round != null and the_round.phase == Round.Phase.PLAYING


## The gun to have for someone so many metres away, or -1 to keep this one.
func _best_gun(metres: float) -> int:
	var arsenal := fighter.arsenal
	if arsenal.reload_left > 0.0:
		return -1
	var order := [2, 1, 0, 4, 3] if metres < 10.0 else [0, 1, 3, 4, 2] if metres < 45.0 else [3, 0, 1, 4, 2]
	for slot: int in order:
		if arsenal.owns(slot) and arsenal.has_rounds(slot):
			return slot if slot != arsenal.current else -1
	return -1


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
	if _in_a_round() and _edge().outside_by(_here()) > 0.0: # Shoots while getting back inside
		var inwards := (_edge().centre - _here()).normalized().rotated(_input.yaw)
		_input.move = inwards
	_input.aim = to.length() > 12.0
	_burst -= delta
	if _burst < -0.9: # Pause between bursts
		_burst = _chance.randf_range(0.25, 0.6)
	_input.fire = _burst > 0.0 and _seen_for > REACTION and absf(angle_difference(_input.yaw, yaw)) < 0.06
	var gun := fighter.arsenal.gun()
	if not gun.automatic: # Lets go of the trigger between shots
		_input.fire = _input.fire and fmod(_time, gun.shot_seconds * 1.2) < gun.shot_seconds * 0.6


## Heads for whoever is nearest, not in a straight line, and turns away from walls.
func _wander(delta: float) -> void:
	_input.aim = false
	_input.fire = false
	_input.pitch = 0.0
	_input.move = Vector2(0, -1)
	_input.sprint = false
	_turning_away -= delta
	if _turning_away > 0.0:
		_input.yaw += _away * delta
		return
	if fighter.is_on_floor() and Vector2(fighter.velocity.x, fighter.velocity.z).length() < 1.5:
		_turning_away = _chance.randf_range(0.3, 0.9)
		_away = [-3.5, 3.5][_chance.randi() % 2]
	if _in_a_round():
		_follow_way(delta)
		return
	var nearest := INF
	var to := Vector3.ZERO
	for other in others:
		var way := other.global_position - fighter.global_position
		if other != fighter and other.health.alive() and way.length() < nearest:
			nearest = way.length()
			to = way
	if to:
		_input.yaw = rotate_toward(_input.yaw, atan2(-to.x, -to.z) + sin(_time * 0.5) * 0.9, 0.8 * delta)


func _here() -> Vector2:
	return Vector2(fighter.global_position.x, fighter.global_position.z)


## The circle to be in: where the edge is, or is going when that starts soon.
func _edge() -> Zone.Circle:
	var seconds := the_round.seconds()
	if the_round.zone.is_shrinking(seconds) or the_round.zone.seconds_to_change(seconds) < 15.0:
		return the_round.zone.next_circle(seconds)
	return the_round.zone.circle(seconds)


## Walks to whatever matters most now.
func _follow_way(delta: float) -> void:
	_way_age += delta
	if _after:
		_after_for += delta
		if _after_for > GIVES_UP:
			_given_up[_after.id] = true
		if _after_for > GIVES_UP or not loot.items.has(_after.id):
			_after = null
			_way_age = INF
	if _way_age > NEW_WAY:
		_way_age = 0.0
		_find_way()
	while _way.size() > 1 and _here().distance_to(_way[0]) < WalkingMap.CELL * 1.2:
		_way.remove_at(0)
	var to := _way[0] - _here()
	_input.sprint = _edge().outside_by(_here()) > 0.0
	if to.length() < 0.6:
		_input.move = Vector2.ZERO
	var weave := sin(_time * 0.8) * 0.15 if to.length() > 8.0 else 0.0
	_input.yaw = rotate_toward(_input.yaw, atan2(-to.x, -to.y) + weave, TURNS * delta)


func _find_way() -> void:
	var edge := _edge()
	if edge.outside_by(_here()) > -2.0:
		_after = null
		_way = paths.way(_here(), edge.centre)
		return
	if not _after:
		_after = _something_near(edge)
		_after_for = 0.0
	if _after:
		var place := Vector2(_after.place.x, _after.place.z)
		_way = [place] if _is_in_sight(_after.place) else paths.way(_here(), place)
		return
	var nearest := INF
	var goal := edge.centre
	for other in others:
		var point := Vector2(other.global_position.x, other.global_position.z)
		if other != fighter and other.health.alive() and point.distance_to(_here()) < nearest:
			nearest = point.distance_to(_here())
			goal = point
	_way = paths.way(_here(), goal)


func _something_near(edge: Zone.Circle) -> Loot.Item:
	var best: Loot.Item
	var nearest := LOOKS_FOR_LOOT
	for item: Loot.Item in loot.items.values():
		var distance := item.place.distance_to(fighter.global_position)
		if distance < nearest and not _given_up.has(item.id) and edge.outside_by(Vector2(item.place.x, item.place.z)) < 0.0 and loot.wants(item, fighter):
			nearest = distance
			best = item
	return best


func _is_in_sight(place: Vector3) -> bool:
	var query := PhysicsRayQueryParameters3D.create(fighter.eyes(), place + Vector3.UP * 0.6, Car.WORLD | Car.LAYER)
	return fighter.get_world_3d().direct_space_state.intersect_ray(query).is_empty()
