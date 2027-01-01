class_name StreetPlan
extends RefCounted
## Divides the ground into carriageway, pavement and open ground without overlaps,
## so nothing flickers and kerbs fall exactly where road meets pavement.

## Carriageway width and pavement beside it, in metres, where the map gives none.
const SIZES := {
	"primary": [10.5, 3.5], "secondary": [8.5, 2.8], "tertiary": [7.0, 2.2], "busway": [6.5, 1.5],
	"secondary_link": [5.5, 1.5], "tertiary_link": [5.5, 1.5],
	"residential": [5.0, 1.3], "living_street": [4.0, 0.9], "service": [3.5, 0.0], "track": [3.0, 0.0],
	"pedestrian": [5.0, 0.0], "footway": [2.0, 0.0], "steps": [2.0, 0.0], "path": [1.5, 0.0],
}
const FOOT_KINDS: PackedStringArray = ["pedestrian", "footway", "steps", "path"]
const MAIN_KINDS: PackedStringArray = ["primary", "secondary", "tertiary"]
const LANE_METRES := 3.2
const SMALLEST_PIECE := 0.02 # Square metres


## One strip of ground: { box: Rect2, shape: PackedVector2Array }
var carriageways: Array[Dictionary] = []
var pavements: Array[Dictionary] = []


func add_road(road: Dictionary, line: PackedVector2Array = road.line, width := carriageway_width(road)) -> void:
	if road.kind in FOOT_KINDS:
		_add_strips(pavements, line, width)
		return
	_add_strips(carriageways, line, width)
	var beside: float = SIZES.get(road.kind, [5.0, 0.0])[1]
	if beside > 0.0:
		_add_strips(pavements, line, width + beside * 2.0)


static func carriageway_width(road: Dictionary) -> float:
	if road.width > 0.0:
		return road.width
	if road.lanes > 0:
		return road.lanes * LANE_METRES
	return SIZES.get(road.kind, [5.0, 0.0])[0]


func is_carriageway(point: Vector2) -> bool:
	return carriageways.any(func(strip: Dictionary) -> bool:
		return strip.box.has_point(point) and Geometry2D.is_point_in_polygon(point, strip.shape))


## { road, pavement, grass, ground }: lists of simple polygons that together fill
## `area`. Open ground inside one of the `lawns` is grass.
func divide(area: Rect2, lawns: Array[PackedVector2Array] = []) -> Dictionary:
	var whole := _rectangle(area)
	var off_road := _subtract_all([whole], _touching(carriageways, area))
	var open := _subtract_all(off_road, _touching(pavements, area))
	var bare := _subtract_all(open, lawns)
	return {
		"road": _subtract_all([whole], off_road),
		"pavement": _subtract_all(off_road, open),
		"grass": _subtract_all(open, bare),
		"ground": bare,
	}


## `pieces` without `hole`.
func cut_out(pieces: Array[PackedVector2Array], hole: PackedVector2Array) -> Array[PackedVector2Array]:
	return _subtract_all(pieces, [hole])


func _add_strips(list: Array[Dictionary], line: PackedVector2Array, width: float) -> void:
	var shapes := Geometry2D.offset_polyline(line, width / 2.0, Geometry2D.JOIN_ROUND, Geometry2D.END_ROUND)
	if shapes.any(Geometry2D.is_polygon_clockwise) and line.size() > 2:
		# A loop leaves a hole in the middle; two halves do not
		var middle := line.size() / 2
		_add_strips(list, line.slice(0, middle + 1), width)
		_add_strips(list, line.slice(middle), width)
		return
	for shape in shapes:
		list.append({"box": box_of(shape), "shape": shape})


func _touching(list: Array[Dictionary], area: Rect2) -> Array[PackedVector2Array]:
	var result: Array[PackedVector2Array] = []
	for strip in list:
		if area.intersects(strip.box):
			result.append(strip.shape)
	return result


func _subtract_all(pieces: Array[PackedVector2Array], cutters: Array[PackedVector2Array]) -> Array[PackedVector2Array]:
	var current := pieces
	for cutter in cutters:
		var cutter_box := box_of(cutter)
		var next: Array[PackedVector2Array] = []
		for piece in current:
			if box_of(piece).intersects(cutter_box):
				next.append_array(_subtract(piece, cutter))
			else:
				next.append(piece)
		current = next
	return current


## `piece` without `cutter`, as polygons that never have holes.
func _subtract(piece: PackedVector2Array, cutter: PackedVector2Array) -> Array[PackedVector2Array]:
	var result: Array[PackedVector2Array] = []
	var rest := Geometry2D.clip_polygons(piece, cutter)
	for shape in rest:
		if Geometry2D.is_polygon_clockwise(shape):
			# A hole. Cut the piece in two straight through it, and it becomes two notches
			result.clear()
			for half in halves(piece, box_of(shape).get_center()):
				result.append_array(_subtract(half, cutter))
			return result
		if absf(area_of(shape)) > SMALLEST_PIECE:
			result.append(shape)
	return result


## Cuts a polygon in two, across its longer side.
static func halves(piece: PackedVector2Array, through: Vector2) -> Array[PackedVector2Array]:
	var box := box_of(piece).grow(1.0)
	var first := box
	var second := box
	if box.size.x > box.size.y:
		first.end.x = through.x
		second = Rect2(through.x, box.position.y, box.end.x - through.x, box.size.y)
	else:
		first.end.y = through.y
		second = Rect2(box.position.x, through.y, box.size.x, box.end.y - through.y)
	return Geometry2D.intersect_polygons(piece, _rectangle(first)) + Geometry2D.intersect_polygons(piece, _rectangle(second))


static func box_of(shape: PackedVector2Array) -> Rect2:
	var box := Rect2(shape[0], Vector2.ZERO)
	for point in shape:
		box = box.expand(point)
	return box


## A point well inside: the middle of the largest triangle.
static func point_inside(shape: PackedVector2Array) -> Vector2:
	var triangles := Geometry2D.triangulate_polygon(shape)
	var largest := -1.0
	var best := shape[0]
	for i in range(0, triangles.size(), 3):
		var a := shape[triangles[i]]
		var b := shape[triangles[i + 1]]
		var c := shape[triangles[i + 2]]
		if absf((b - a).cross(c - a)) > largest:
			largest = absf((b - a).cross(c - a))
			best = (a + b + c) / 3.0
	return best


static func area_of(shape: PackedVector2Array) -> float:
	var twice := 0.0
	for i in shape.size(): # From the first point, as large coordinates would cost precision
		twice += (shape[i - 1] - shape[0]).cross(shape[i] - shape[0])
	return twice / 2.0


static func _rectangle(box: Rect2) -> PackedVector2Array:
	return [box.position, Vector2(box.end.x, box.position.y), box.end, Vector2(box.position.x, box.end.y)]
