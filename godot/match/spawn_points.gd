class_name SpawnPoints
extends RefCounted
## Places on the streets where someone can appear, away from the others.

const APART := 18.0 # Metres between places along a road
const FAR_ENOUGH := 45.0 # Farther from everyone else than this is no better
const TRIES := 40

var points: PackedVector2Array = []
var _chance := RandomNumberGenerator.new()


## `middle` and `radius` limit it to a part of the city.
func _init(city: CityMap, middle: Vector2, radius: float) -> void:
	_chance.randomize()
	for road in city.roads:
		if road.bridge or road.tunnel or road.kind in StreetPlan.FOOT_KINDS:
			continue
		for i in road.line.size() - 1:
			var from: Vector2 = road.line[i]
			var to: Vector2 = road.line[i + 1]
			var pieces := maxi(ceili(from.distance_to(to) / APART), 1)
			for piece in pieces:
				var point := from.lerp(to, (piece + 0.5) / pieces)
				if point.distance_to(middle) < radius:
					points.append(point)


## A free place as far as sensible from `others`, facing a random way.
func pick(space: PhysicsDirectSpaceState3D, others: Array[Vector3], enough := FAR_ENOUGH) -> Transform3D:
	var best := Vector3.ZERO
	var best_distance := -1.0
	for i in TRIES:
		var point := points[_chance.randi() % points.size()]
		var place := Vector3(point.x, CityBuilder.ROAD_HEIGHT + 0.05, point.y)
		var nearest := enough
		for other in others:
			nearest = minf(nearest, other.distance_to(place))
		if nearest > best_distance and is_free(space, place):
			best = place
			best_distance = nearest
			if nearest >= enough:
				break
	assert(best_distance >= 0.0, "No free place to appear")
	return Transform3D(Basis(Vector3.UP, _chance.randf() * TAU), best)


## Whether someone can stand there.
static func is_free(space: PhysicsDirectSpaceState3D, place: Vector3) -> bool:
	var body := CapsuleShape3D.new()
	body.radius = Player.RADIUS + 0.1
	body.height = Player.TALL
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = body
	query.transform = Transform3D(Basis(), place + Vector3.UP * (Player.TALL / 2.0 + 0.15))
	query.collision_mask = Fighter.MASK
	return space.intersect_shape(query, 1).is_empty()
