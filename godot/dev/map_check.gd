extends Node2D
## Flat view of the imported map, to compare with the real place.
## Drag or use the move keys to look around, scroll to zoom, point to identify.

const AREA_COLORS := {
	"park": Color("3f7d3a"), "garden": Color("3f7d3a"), "grass": Color("4c8a43"), "forest": Color("2f6a33"),
	"recreation_ground": Color("4c8a43"), "pitch": Color("6aa84f"), "stadium": Color("6aa84f"),
	"swimming_pool": Color("3b8fc2"), "plaza": Color("8b8577"),
}
const DISTRICT_COLOR := Color("20262e") # Residential, shops, offices: land use, not a surface
const FOOT_ROADS: PackedStringArray = ["footway", "path", "steps", "pedestrian"]
const MAIN_ROADS: PackedStringArray = ["primary", "secondary", "tertiary"]
const ZOOM_LIMITS := Vector2(0.15, 12.0) # Pixels per metre
const POINTER_METRES := 12.0

@export var city: CityMap

@onready var _camera: Camera2D = $Camera
@onready var _names: Control = $Screen/Names
@onready var _info: Label = $Screen/Info

var _surfaces: ArrayMesh
var _labels: Array[Dictionary] = []


func _ready() -> void:
	RenderingServer.set_default_clear_color(Color("14181d"))
	$Screen/Credit.text = CityMap.CREDIT
	_surfaces = _build_surfaces()
	_labels = _build_labels()
	_names.draw.connect(_draw_names)
	_set_zoom(0.5)
	_identify()


func _process(delta: float) -> void:
	var move := Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	if move:
		_camera.position += move * 600.0 * delta / _camera.zoom.x
		_view_changed()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		get_tree().change_scene_to_file("res://ui/main_menu.tscn")
	elif event is InputEventMouseMotion:
		if event.button_mask & MOUSE_BUTTON_MASK_LEFT:
			_camera.position -= event.relative / _camera.zoom.x
		_view_changed()
	elif event is InputEventMouseButton and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			_set_zoom(_camera.zoom.x * 1.2)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			_set_zoom(_camera.zoom.x / 1.2)


func _draw() -> void:
	draw_mesh(_surfaces, null)
	for road in city.roads:
		var width := 2.0 if road.kind in FOOT_ROADS else 10.0 if road.kind in MAIN_ROADS else 5.0
		var color := Color("c9a227") if road.kind in MAIN_ROADS else Color("8b95a1")
		if road.bridge:
			color = Color("e0662f")
		elif road.tunnel:
			color = Color("7d5fb2")
		draw_polyline(road.line, color, width)
	for drain in city.waterways:
		draw_polyline(drain.line, Color("3b8fc2"), 3.0)


## What is under `point`, best guess first: building, road, then open area.
func describe(point: Vector2) -> String:
	for building in city.buildings:
		if Geometry2D.is_point_in_polygon(point, building.outline):
			var size := "height not mapped"
			if building.height > 0.0:
				size = "%.0f m high" % building.height
			elif building.levels > 0:
				size = "%d floors" % building.levels
			return "%s · %s" % [building.name if building.name else "Building", size]
	var best := ""
	var nearest := POINTER_METRES
	for road in city.roads:
		for i in road.line.size() - 1:
			var distance := point.distance_to(Geometry2D.get_closest_point_to_segment(point, road.line[i], road.line[i + 1]))
			if distance < nearest:
				nearest = distance
				best = "%s · %s road" % [road.name if road.name else "Unnamed", road.kind.replace("_", " ")]
	if best:
		return best
	for area in city.areas:
		if AREA_COLORS.has(area.kind) and Geometry2D.is_point_in_polygon(point, area.outline):
			return "%s · %s" % [area.name if area.name else "Open ground", area.kind.replace("_", " ")]
	return "–"


func _set_zoom(value: float) -> void:
	_camera.zoom = Vector2.ONE * clampf(value, ZOOM_LIMITS.x, ZOOM_LIMITS.y)
	_view_changed()


func _view_changed() -> void:
	_camera.position = _camera.position.clamp(city.bounds.position, city.bounds.end)
	_names.queue_redraw()
	_identify()


func _identify() -> void:
	var point := get_global_mouse_position()
	_info.text = "%d buildings   %d roads   %d areas   map of %s\n%s\n%s of Chowringhee Road at Lindsay Street\nDrag: move   Scroll: zoom   Esc: menu" % [
		city.buildings.size(), city.roads.size(), city.areas.size(), city.source_date.get_slice("T", 0),
		describe(point), _direction(point),
	]


func _direction(point: Vector2) -> String:
	return "%.0f m %s, %.0f m %s" % [
		absf(point.y), "north" if point.y < 0.0 else "south", absf(point.x), "west" if point.x < 0.0 else "east",
	]


## All filled shapes in one mesh, so the whole district is a single draw call.
func _build_surfaces() -> ArrayMesh:
	var vertices: PackedVector2Array = []
	var colors: PackedColorArray = []
	var indices: PackedInt32Array = []
	var add := func(outline: PackedVector2Array, color: Color) -> void:
		var base := vertices.size()
		for index in Geometry2D.triangulate_polygon(outline):
			indices.append(base + index)
		vertices.append_array(outline)
		for i in outline.size():
			colors.append(color)
	for area in city.areas:
		if not AREA_COLORS.has(area.kind):
			add.call(area.outline, DISTRICT_COLOR)
	for area in city.areas:
		if AREA_COLORS.has(area.kind):
			add.call(area.outline, AREA_COLORS[area.kind])
	for building in city.buildings:
		var known: bool = building.height > 0.0 or building.levels > 0
		add.call(building.outline, Color("d9a679") if known else Color("a89c8c"))
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = vertices
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	return mesh


## One label for each street name, on its longest piece; longest streets first.
func _build_labels() -> Array[Dictionary]:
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
	var labels: Array[Dictionary] = []
	labels.assign(streets.values())
	labels.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return a.total > b.total)
	return labels


func _draw_names() -> void:
	var font := ThemeDB.fallback_font
	var to_screen := get_viewport().get_canvas_transform()
	var view := _names.get_rect()
	var used: Array[Rect2] = [_info.get_rect(), $Screen/Credit.get_rect()]
	for label in _labels:
		var width := font.get_string_size(label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x
		var at: Vector2 = to_screen * label.point - Vector2(width / 2.0, -5.0)
		var box := Rect2(at - Vector2(4, 15), Vector2(width + 8, 21))
		if not view.encloses(box) or used.any(box.intersects):
			continue
		used.append(box)
		_names.draw_rect(box, Color(0, 0, 0, 0.65))
		_names.draw_string(font, at, label.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 14)
