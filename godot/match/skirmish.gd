class_name Skirmish
extends Node3D
## A fight and its score. Without rounds it has no end: whoever is eliminated comes back
## elsewhere after a while.

signal eliminated(victim: Fighter, by: Fighter)
signal came_back(fighter: Fighter)

const BACK_AFTER := 4.0

var fighters: Array[Fighter] = []
var eliminations := {} # Fighter -> count
## False on a computer that only shows what the match server decides.
var decides := true
## Whether those who are out come back by themselves.
var respawns := true
## Come back with nothing but a pistol.
var bare := false

var _points: SpawnPoints
var _waiting := {} # Fighter -> seconds left


## Call before adding anyone. Places to appear lie within `radius` of `middle`.
func set_up(city: CityMap, middle: Vector2, radius: float) -> void:
	_points = SpawnPoints.new(city, middle, radius)


## Lets a fighter join, at a free place unless `stay` is true.
func join(fighter: Fighter, stay := false) -> void:
	fighters.append(fighter)
	eliminations[fighter] = 0
	fighter.eliminated.connect(_on_eliminated)
	if not stay:
		fighter.place(free_place(others_than(fighter)))


## Forgets a fighter who left the match.
func leave(fighter: Fighter) -> void:
	fighter.eliminated.disconnect(_on_eliminated)
	fighters.erase(fighter)
	eliminations.erase(fighter)
	_waiting.erase(fighter)
	for other in fighters:
		other.forget(fighter)


## Seconds until `fighter` comes back, or 0.
func seconds_left(fighter: Fighter) -> float:
	return maxf(_waiting.get(fighter, 0.0), 0.0)


func _physics_process(delta: float) -> void:
	for fighter: Fighter in _waiting.keys():
		_waiting[fighter] -= delta
		if _waiting[fighter] <= 0.0 and decides:
			bring_back(fighter, free_place(others_than(fighter)))


func bring_back(fighter: Fighter, where: Transform3D) -> void:
	_waiting.erase(fighter)
	fighter.come_back(where, bare)
	came_back.emit(fighter)


## All places to appear.
func street_points() -> PackedVector2Array:
	return _points.points


## A place away from `others`, `enough` metres if possible.
func free_place(others: Array[Vector3], enough := SpawnPoints.FAR_ENOUGH) -> Transform3D:
	return _points.pick(get_world_3d().direct_space_state, others, enough)


func others_than(fighter: Fighter) -> Array[Vector3]:
	var others: Array[Vector3] = []
	for other in fighters:
		if other != fighter and other.health.alive():
			others.append(other.global_position)
	return others


func _on_eliminated(victim: Fighter, by: Fighter) -> void:
	if by and by != victim:
		eliminations[by] += 1
	if respawns:
		_waiting[victim] = BACK_AFTER
	eliminated.emit(victim, by)
