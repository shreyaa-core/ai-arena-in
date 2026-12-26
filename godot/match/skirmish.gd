class_name Skirmish
extends Node3D
## A fight without an end: whoever is eliminated comes back elsewhere after a while.

signal eliminated(victim: Fighter, by: Fighter)
signal came_back(fighter: Fighter)

const BACK_AFTER := 4.0

var fighters: Array[Fighter] = []
var eliminations := {} # Fighter -> count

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
		fighter.place(_free_place(fighter))


## Seconds until `fighter` comes back, or 0.
func seconds_left(fighter: Fighter) -> float:
	return _waiting.get(fighter, 0.0)


func _physics_process(delta: float) -> void:
	for fighter: Fighter in _waiting.keys():
		_waiting[fighter] -= delta
		if _waiting[fighter] <= 0.0:
			_waiting.erase(fighter)
			fighter.come_back(_free_place(fighter))
			came_back.emit(fighter)


func _free_place(fighter: Fighter) -> Transform3D:
	var others: Array[Vector3] = []
	for other in fighters:
		if other != fighter and other.health.alive():
			others.append(other.global_position)
	return _points.pick(get_world_3d().direct_space_state, others)


func _on_eliminated(victim: Fighter, by: Fighter) -> void:
	if by and by != victim:
		eliminations[by] += 1
	_waiting[victim] = BACK_AFTER
	eliminated.emit(victim, by)
