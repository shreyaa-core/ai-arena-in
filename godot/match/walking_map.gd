class_name WalkingMap
extends RefCounted
## Where one can walk in a part of the city, for practice opponents to find their way.
## Asks the solid city itself, so walls, trees and pillars all count.

const CELL := 3.0 # Metres
const ROOM := Vector3(1.6, 1.0, 1.6) # Must be free in the middle of a cell

var _grid := AStarGrid2D.new()
var _corner := Vector2.ZERO


## Call when the city is solid.
func _init(space: PhysicsDirectSpaceState3D, middle: Vector2, radius: float) -> void:
	var cells := ceili(radius * 2.0 / CELL)
	_corner = middle - Vector2.ONE * cells * CELL / 2.0
	_grid.region = Rect2i(0, 0, cells, cells)
	_grid.cell_size = Vector2.ONE * CELL
	_grid.offset = _corner + Vector2.ONE * CELL / 2.0
	_grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_grid.update()
	var box := BoxShape3D.new()
	box.size = ROOM
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = box
	query.collision_mask = Car.WORLD
	for x in cells:
		for y in cells:
			var cell := Vector2i(x, y)
			var point := _grid.get_point_position(cell)
			query.transform.origin = Vector3(point.x, 1.1, point.y)
			_grid.set_point_solid(cell, not space.intersect_shape(query, 1).is_empty())


## Points to walk to one after another, ending at `to`. Where nothing leads there, it
## ends as near as one can get.
func way(from: Vector2, to: Vector2) -> PackedVector2Array:
	var start := _free_cell(from)
	var end := _free_cell(to)
	var points := _grid.get_point_path(start, end, true)
	if points:
		points.remove_at(0)
	if points.is_empty() or points[-1].distance_to(to) < CELL * 2.0:
		points.append(to)
	return points


func _free_cell(point: Vector2) -> Vector2i:
	var cell := Vector2i(((point - _corner) / CELL).floor()).clamp(Vector2i.ZERO, _grid.region.size - Vector2i.ONE)
	for reach in 6:
		var best := cell
		var nearest := INF
		for x in range(-reach, reach + 1):
			for y in range(-reach, reach + 1):
				var other := cell + Vector2i(x, y)
				if _grid.is_in_boundsv(other) and not _grid.is_point_solid(other):
					var distance := _grid.get_point_position(other).distance_to(point)
					if distance < nearest:
						nearest = distance
						best = other
		if nearest < INF:
			return best
	return cell
