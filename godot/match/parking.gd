class_name Parking
extends RefCounted
## Places at the edge of the streets where a car can stand, on the left as in Kolkata.

const APART := 9.0 # Metres between places tried along a road
const FROM_CORNERS := 9.0
const CARS_APART := 22.0
const NARROWEST := 4.5 # Roads narrower than this stay free
const ROOM := Vector3(2.5, 1.5, 5.2)
const LEVEL := 0.2 # Metres the ground may differ below a car

var _places: Array[Transform3D] = []
var _middle := Vector3.ZERO


## `middle` and `radius` limit it to a part of the city. The same `luck` gives the same places.
func _init(city: CityMap, middle: Vector2, radius: float, luck := 1) -> void:
	_middle = Vector3(middle.x, 0, middle.y)
	var chance := RandomNumberGenerator.new()
	chance.seed = luck
	for road in city.roads:
		var width := StreetPlan.carriageway_width(road)
		if road.bridge or road.tunnel or road.kind in StreetPlan.FOOT_KINDS or width < NARROWEST:
			continue
		for way: int in ([1] if road.oneway else [1, -1]):
			_add_along(road.line, width / 2.0 - 1.25, way, middle, radius)
	for i in range(_places.size() - 1, 0, -1): # Shuffled the same way on every computer
		var other := chance.randi_range(0, i)
		var kept := _places[i]
		_places[i] = _places[other]
		_places[other] = kept


## Up to `count` free places. The first is the one nearest to the middle.
func pick(space: PhysicsDirectSpaceState3D, count: int) -> Array[Transform3D]:
	var chosen: Array[Transform3D] = []
	var near := _places.duplicate()
	near.sort_custom(func(a: Transform3D, b: Transform3D) -> bool:
		return a.origin.distance_squared_to(_middle) < b.origin.distance_squared_to(_middle))
	for part: Array in [[near, mini(1, count)], [_places, count]]:
		for place: Transform3D in part[0]:
			if chosen.size() >= part[1]:
				break
			if chosen.all(func(other: Transform3D) -> bool: return other.origin.distance_to(place.origin) > CARS_APART):
				var on_ground := settle(space, place)
				if on_ground != Transform3D():
					chosen.append(on_ground)
	return chosen


## `place` moved onto the ground, or an empty transform when a car has no room there.
static func settle(space: PhysicsDirectSpaceState3D, place: Transform3D) -> Transform3D:
	var lowest := INF
	var highest := -INF
	for corner: Vector3 in [Vector3(-0.9, 1, -2), Vector3(0.9, 1, -2), Vector3(-0.9, 1, 2), Vector3(0.9, 1, 2)]:
		var from := place * corner
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + Vector3.DOWN * 2.5, Car.WORLD))
		if not hit:
			return Transform3D()
		lowest = minf(lowest, hit.position.y)
		highest = maxf(highest, hit.position.y)
	if highest - lowest > LEVEL:
		return Transform3D()
	var settled := Transform3D(place.basis, Vector3(place.origin.x, highest, place.origin.z))
	var query := PhysicsShapeQueryParameters3D.new()
	var box := BoxShape3D.new()
	box.size = ROOM
	query.shape = box
	query.transform = settled * Transform3D(Basis(), Vector3.UP * (Car.FLOOR_CLEARANCE + ROOM.y / 2.0))
	query.collision_mask = Car.MASK | Car.ON_FOOT
	return settled if space.intersect_shape(query, 1).is_empty() else Transform3D()


func _add_along(line: PackedVector2Array, aside: float, way: int, middle: Vector2, radius: float) -> void:
	var total := 0.0
	for i in line.size() - 1:
		total += line[i].distance_to(line[i + 1])
	var passed := 0.0
	var next := FROM_CORNERS
	for i in line.size() - 1:
		var length := line[i].distance_to(line[i + 1])
		var along := (line[i + 1] - line[i]) / maxf(length, 0.001) * way
		while next < passed + length and next < total - FROM_CORNERS:
			# Left of someone driving along `along`
			var point := line[i].move_toward(line[i + 1], next - passed) + Vector2(along.y, -along.x) * aside
			if point.distance_to(middle) < radius:
				var facing := Basis(Vector3.UP, atan2(-along.x, -along.y))
				_places.append(Transform3D(facing, Vector3(point.x, 0, point.y)))
			next += APART
		passed += length
