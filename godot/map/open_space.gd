class_name OpenSpace
extends RefCounted
## Answers "is there room here?" quickly, by keeping buildings and streets in a grid.

const CELL := 25.0
const REACH := 5.0 # Largest gap that can be asked for

var _buildings := {}
var _roads := {}
var _pavements := {}


func _init(city: CityMap, plan: StreetPlan) -> void:
	for building in city.buildings:
		_file(_buildings, building.outline)
	for strip in plan.carriageways:
		_file(_roads, strip.shape)
	for strip in plan.pavements:
		_file(_pavements, strip.shape)


## True when nothing stands or drives within the given distances, up to REACH.
func has_room(point: Vector2, from_buildings: float, from_roads: float) -> bool:
	return not _near(_buildings, point, from_buildings) and not _near(_roads, point, from_roads)


## True on a road or the pavement beside it.
func is_street(point: Vector2) -> bool:
	return _near(_roads, point, 0.0) or _near(_pavements, point, 0.0)


func _file(grid: Dictionary, shape: PackedVector2Array) -> void:
	var box := StreetPlan.box_of(shape).grow(REACH)
	var first := Vector2i((box.position / CELL).floor())
	var last := Vector2i((box.end / CELL).floor())
	for x in range(first.x, last.x + 1):
		for y in range(first.y, last.y + 1):
			grid.get_or_add(Vector2i(x, y), []).append(shape)


func _near(grid: Dictionary, point: Vector2, gap: float) -> bool:
	for shape: PackedVector2Array in grid.get(Vector2i((point / CELL).floor()), []):
		if Geometry2D.is_point_in_polygon(point, shape):
			return true
		if gap > 0.0:
			for i in shape.size():
				if point.distance_to(Geometry2D.get_closest_point_to_segment(point, shape[i - 1], shape[i])) < gap:
					return true
	return false
