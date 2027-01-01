class_name FlatMap
extends RefCounted
## Draws the district from above as one mesh, so a whole map costs a single draw call.

const GROUND := Color("20262e")
const GREEN := Color("35603a")
const WATER := Color("2f6f86")
const BUILDING := Color("5d646e")
const ROAD := Color("aab2bc")
const MAIN_ROAD := Color("d9b64a")

var _vertices: PackedVector2Array = []
var _colors: PackedColorArray = []
var _indices: PackedInt32Array = []


func add_shape(outline: PackedVector2Array, color: Color) -> void:
	var base := _vertices.size()
	for index in Geometry2D.triangulate_polygon(outline):
		_indices.append(base + index)
	_vertices.append_array(outline)
	for i in outline.size():
		_colors.append(color)


func add_line(line: PackedVector2Array, width: float, color: Color) -> void:
	for i in line.size() - 1:
		var along := (line[i + 1] - line[i]).normalized() * width / 2.0
		var aside := along.orthogonal()
		var from := line[i] - along * 0.6 # A little longer, so corners have no gaps
		var to := line[i + 1] + along * 0.6
		var base := _vertices.size()
		_vertices.append_array([from + aside, to + aside, to - aside, from - aside])
		_colors.append_array([color, color, color, color])
		_indices.append_array([base, base + 1, base + 2, base, base + 2, base + 3])


func mesh() -> ArrayMesh:
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = _vertices
	arrays[Mesh.ARRAY_COLOR] = _colors
	arrays[Mesh.ARRAY_INDEX] = _indices
	var made := ArrayMesh.new()
	made.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return made


## The map players see: greens, buildings and streets within `area`.
static func for_players(city: CityMap, area: Rect2) -> ArrayMesh:
	var flat := FlatMap.new()
	for lawn in CityBuilder.lawns_of(city):
		if _touches(lawn, area):
			flat.add_shape(lawn, GREEN)
	if TankMaker.OUTLINE.intersects(area) and city.bounds.encloses(TankMaker.OUTLINE):
		flat.add_shape(TankMaker.shape(), WATER)
	for building in city.buildings:
		if _touches(building.outline, area):
			flat.add_shape(building.outline, BUILDING)
	for main: bool in [false, true]: # Main roads on top
		for road in city.roads:
			if road.tunnel or road.kind in StreetPlan.FOOT_KINDS or (road.kind in StreetPlan.MAIN_KINDS) != main:
				continue
			if _touches(road.line, area):
				flat.add_line(road.line, StreetPlan.carriageway_width(road), MAIN_ROAD if main else ROAD)
	return flat.mesh()


## { text, point } for each named street, on its longest piece; longest streets first.
static func street_names(city: CityMap) -> Array[Dictionary]:
	var streets := {}
	for road in city.roads:
		if not road.name:
			continue
		var length := 0.0
		for i in road.line.size() - 1:
			length += road.line[i].distance_to(road.line[i + 1])
		var street: Dictionary = streets.get_or_add(road.name, {"text": road.name, "total": 0.0, "piece": 0.0})
		street.total += length
		if length > street.piece:
			street.piece = length
			street.point = road.line[road.line.size() / 2]
	var names: Array[Dictionary] = []
	names.assign(streets.values())
	names.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.total > b.total)
	return names


static func _touches(shape: PackedVector2Array, area: Rect2) -> bool:
	return area.intersects(StreetPlan.box_of(shape))
