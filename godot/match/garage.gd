class_name Garage
extends Node3D
## Everything between fighters and cars: getting in and out, shots at a car, running
## people over, explosions, and new cars in place of wrecks.

signal exploded(car: Car)

const REACH := 1.7 # Metres from the outside of a car
const SLOW_ENOUGH := 6.0 # Metres per second at which one can get out
const DRIVER_SHARE := 0.3 # Of a shot at the car
const CRASH_HURTS_FROM := 9.0 # Metres per second
const CRASH_HURTS := 4.0 # For each metre per second above that
const RUN_OVER_FROM := 4.0
const RUN_OVER_HURTS := 10.0
const RUN_OVER_AGAIN := 0.8 # Seconds before the same person can be hit again
const BLAST_RADIUS := 7.5
const BLAST := 170.0 # At the car itself
const BLAST_ON_CARS := 320.0
const NEW_AFTER := 25.0

const KINDS: Array[CarModel] = [
	preload("res://vehicles/models/taxi.tres"), preload("res://vehicles/models/hatchback.tres"),
	preload("res://vehicles/models/taxi.tres"), preload("res://vehicles/models/suv.tres"),
	preload("res://vehicles/models/sports.tres"), preload("res://vehicles/models/taxi.tres"),
	preload("res://vehicles/models/police.tres"),
]

var cars: Array[Car] = []
## False on a computer that only shows what the match server decides.
var decides := true
var _fighters: Array[Fighter] = []
var _gone := {} # Wreck -> seconds until it is replaced
var _run_over := {} # Fighter -> seconds until it can happen again


## Parks `count` cars. Call when the city is solid, so after the first physics frame.
func set_up(city: CityMap, middle: Vector2, radius: float, count: int) -> void:
	var places := Parking.new(city, middle, radius).pick(get_world_3d().direct_space_state, count)
	for i in places.size():
		add_car(KINDS[i % KINDS.size()], places[i])


func add_car(kind: CarModel, where: Transform3D) -> Car:
	var car: Car = preload("res://vehicles/car.tscn").instantiate()
	car.model = kind
	car.transform = where
	add_child(car)
	cars.append(car)
	car.decides = decides
	if not decides:
		car.set_physics_process(false) # Shown, not driven
		return car
	car.ran_into.connect(_on_ran_into.bind(car))
	car.hurt.connect(_on_hurt.bind(car))
	car.crashed.connect(_on_crashed.bind(car))
	car.wrecked.connect(_on_wrecked.bind(car))
	return car


func join(fighter: Fighter) -> void:
	_fighters.append(fighter)
	if not decides:
		return
	fighter.interacted.connect(_on_interacted.bind(fighter))
	fighter.health.died.connect(func() -> void:
		if fighter.car:
			let_out(fighter))


## Forgets a fighter who left the match.
func leave(fighter: Fighter) -> void:
	if fighter.car:
		fighter.car.driver = null
		fighter.car = null
	_fighters.erase(fighter)
	_run_over.erase(fighter)
	for car in cars:
		if car.last_hurt_by == fighter:
			car.last_hurt_by = null


## The car `fighter` could get into from here, or null.
func car_near(fighter: Fighter) -> Car:
	if fighter.car or not fighter.health.alive():
		return null
	var best: Car = null
	var nearest := REACH
	for car in cars:
		if car.is_free() and car.global_position.distance_squared_to(fighter.global_position) < 36.0:
			var distance := car.distance_to(fighter.global_position + Vector3.UP * 0.8)
			if distance < nearest:
				nearest = distance
				best = car
	return best


func can_get_out(fighter: Fighter) -> bool:
	return fighter.car != null and fighter.car.velocity.length() < SLOW_ENOUGH


## Every car whole again and back where it was parked. Nobody may sit in one.
func renew() -> void:
	_gone.clear()
	_run_over.clear()
	for car in cars:
		car.restore()


func _physics_process(delta: float) -> void:
	for fighter: Fighter in _run_over.keys():
		_run_over[fighter] -= delta
		if _run_over[fighter] <= 0.0:
			_run_over.erase(fighter)
	for car: Car in _gone.keys():
		_gone[car] -= delta
		if _gone[car] <= 0.0:
			if _is_clear(car):
				_gone.erase(car)
				car.restore()
			else:
				_gone[car] = 2.0


func _on_interacted(fighter: Fighter) -> void:
	if fighter.car:
		if can_get_out(fighter):
			let_out(fighter)
		return
	var car := car_near(fighter)
	if car:
		fighter.get_in(car)


func let_out(fighter: Fighter) -> void:
	var car := fighter.car
	fighter.get_out(_place_beside(car))


## Beside the driver's door on the right if possible, else anywhere around, else on the roof.
func _place_beside(car: Car) -> Transform3D:
	var space := get_world_3d().direct_space_state
	var half := car.extents()
	var side := half.x + 0.55
	var end := half.z + 0.55
	var facing := Basis(Vector3.UP, car.heading)
	for spot: Vector3 in [Vector3(side, 0, 0), Vector3(-side, 0, 0), Vector3(side, 0, 1.6), Vector3(-side, 0, 1.6),
			Vector3(side, 0, -1.6), Vector3(-side, 0, -1.6), Vector3(0, 0, end), Vector3(0, 0, -end)]:
		var inside := car.global_position + Vector3.UP * 1.1
		var beside := car.global_position + facing * spot + Vector3.UP * 1.1
		if space.intersect_ray(PhysicsRayQueryParameters3D.create(inside, beside, Car.WORLD)):
			continue # Behind a wall
		var ground := space.intersect_ray(PhysicsRayQueryParameters3D.create(beside, beside + Vector3.DOWN * 2.2, Car.WORLD))
		if ground and SpawnPoints.is_free(space, ground.position + Vector3.UP * 0.05):
			return Transform3D(facing, ground.position + Vector3.UP * 0.05)
	return Transform3D(facing, car.global_position + Vector3.UP * (half.y + 0.05))


func _is_clear(car: Car) -> bool:
	for fighter in _fighters:
		if fighter.global_position.distance_to(car.home.origin) < 5.0:
			return false
	for other in cars:
		if other != car and other.global_position.distance_to(car.home.origin) < 5.5:
			return false
	return true


func _on_ran_into(body: Node3D, car: Car) -> void:
	var victim := body as Fighter
	if not victim or victim == car.driver or _run_over.has(victim):
		return
	_run_over[victim] = RUN_OVER_AGAIN
	var fast := car.velocity.length()
	victim.velocity += car.velocity * 0.7 + Vector3.UP * minf(fast * 0.25, 4.0)
	if fast > RUN_OVER_FROM:
		victim.lose((fast - RUN_OVER_FROM) * RUN_OVER_HURTS, car.driver as Fighter, car.global_position)


func _on_hurt(amount: float, by: Node, from: Vector3, car: Car) -> void:
	# Crashes come separately, and explosions reach the driver by themselves
	if car.driver and by is Fighter and by != car.driver and from != car.global_position:
		(car.driver as Fighter).lose(amount * DRIVER_SHARE, by as Fighter, from)


func _on_crashed(metres_per_second: float, where: Vector3, car: Car) -> void:
	if car.driver and metres_per_second > CRASH_HURTS_FROM:
		(car.driver as Fighter).lose((metres_per_second - CRASH_HURTS_FROM) * CRASH_HURTS, null, where)


func _on_wrecked(car: Car) -> void:
	_gone[car] = NEW_AFTER
	var by := car.last_hurt_by as Fighter
	var middle := car.global_position + Vector3.UP * 0.8
	var space := get_world_3d().direct_space_state
	exploded.emit(car)
	for fighter in _fighters:
		var distance := 0.0 if fighter.car == car else middle.distance_to(fighter.eyes())
		if not fighter.health.alive() or distance > BLAST_RADIUS or (fighter.car and fighter.car != car):
			continue
		if distance > 0.0 and space.intersect_ray(PhysicsRayQueryParameters3D.create(middle, fighter.eyes(), Car.WORLD)):
			continue # Behind a wall
		fighter.lose(BLAST * (1.0 - distance / BLAST_RADIUS), by, middle)
		if fighter.car == car: # Survived it
			let_out(fighter)
	for other in cars:
		var way := other.global_position - car.global_position
		if other != car and way.length() < BLAST_RADIUS:
			var share := 1.0 - way.length() / BLAST_RADIUS
			other.push(Vector3(way.x, 0, way.z).normalized() * 7.0 * share)
			other.take(BLAST_ON_CARS * share, by, other.global_position)
