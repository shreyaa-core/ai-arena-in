class_name StreetMap
extends Control
## The streets around someone from above, north up, with the safe zone. A small one in
## the corner, or a large one in the middle with street names.

const SMALL := 1.05 # Pixels per metre
const LARGE_METRES := 520.0 # Shown from top to bottom
const SMALL_SIZE := 190.0
const AROUND := 420.0 # Metres from the middle that are drawn at all
const EDGE := Color(0.35, 0.75, 1.0)
const NEXT := Color(1, 1, 1, 0.9)

var is_large := false
var city: CityMap
var rounds: Round
## Whom it shows in the middle.
var who: Fighter

var _names: Array[Dictionary] = []
var _streets := Node2D.new()
var _marks := Control.new()


func set_up(the_city: CityMap, the_rounds: Round, middle: Vector2) -> void:
	city = the_city
	rounds = the_rounds
	clip_contents = true
	mouse_filter = MOUSE_FILTER_IGNORE
	var mesh := FlatMap.for_players(city, Rect2(middle, Vector2.ZERO).grow(AROUND))
	_names = _names_near(middle)
	_streets.draw.connect(func() -> void: _streets.draw_mesh(mesh, null))
	_marks.draw.connect(_draw_marks)
	_marks.mouse_filter = MOUSE_FILTER_IGNORE
	add_child(_streets)
	add_child(_marks)
	_marks.set_anchors_preset(PRESET_FULL_RECT)
	set_large(false)


## Each street once, at its longest piece near `middle`; `street_names()` may name it elsewhere.
func _names_near(middle: Vector2) -> Array[Dictionary]:
	var longest := {} # Name -> metres
	var names := FlatMap.street_names(city)
	for road in city.roads:
		for i in road.line.size() - 1:
			var half: Vector2 = (road.line[i] + road.line[i + 1]) / 2.0
			var length: float = road.line[i].distance_to(road.line[i + 1])
			if road.name and length > longest.get(road.name, 0.0) and half.distance_to(middle) < LARGE_METRES * 0.45:
				longest[road.name] = length
				for street in names:
					if street.text == road.name:
						street.point = half
	return names


func set_large(large: bool) -> void:
	is_large = large
	var screen := get_parent_area_size()
	if large:
		var side := minf(screen.y - 100.0, screen.x - 60.0) # Below the text at the top
		size = Vector2(side, side)
		position = Vector2((screen.x - side) / 2.0, 80.0)
	else:
		size = Vector2.ONE * SMALL_SIZE
		position = Vector2(screen.x - SMALL_SIZE - 20.0, 16.0)
	queue_redraw()


func _process(_delta: float) -> void:
	if not who or not is_visible_in_tree():
		return
	_streets.scale = Vector2.ONE * _pixels_per_metre()
	_streets.position = to_picture(Vector2.ZERO)
	_marks.queue_redraw()


func _draw() -> void:
	draw_rect(Rect2(Vector2.ZERO, size), FlatMap.GROUND)


func to_picture(point: Vector2) -> Vector2:
	return (point - _centre()) * _pixels_per_metre() + size / 2.0


func _centre() -> Vector2:
	if is_large and rounds and rounds.zone:
		return rounds.zone.centres[0]
	return _place(who)


func _pixels_per_metre() -> float:
	return size.y / LARGE_METRES if is_large else SMALL


func _place(fighter: Fighter) -> Vector2:
	var at := fighter.get_global_transform_interpolated().origin
	return Vector2(at.x, at.z)


func _draw_marks() -> void:
	if not who:
		return
	if rounds and rounds.zone:
		var circle := rounds.zone.circle(rounds.seconds())
		var next := rounds.zone.next_circle(rounds.seconds())
		_marks.draw_arc(to_picture(circle.centre), circle.radius * _pixels_per_metre(), 0.0, TAU, 128, EDGE, 3.0, true)
		_marks.draw_arc(to_picture(next.centre), maxf(next.radius * _pixels_per_metre(), 3.0), 0.0, TAU, 96, NEXT, 1.5, true)
		if circle.outside_by(_place(who)) > 0.0: # The way to safety
			_marks.draw_line(to_picture(_place(who)), to_picture(next.centre), Color(1, 1, 1, 0.6), 2.0, true)
	if is_large:
		_draw_names()
	var at := to_picture(_place(who))
	var ahead := Vector2.UP.rotated(-who.global_rotation.y)
	var arrow: PackedVector2Array = [at + ahead * 11.0, at + ahead.rotated(2.5) * 9.0, at - ahead * 3.0, at + ahead.rotated(-2.5) * 9.0]
	_marks.draw_colored_polygon(arrow, Hud.GOLD)
	arrow.append(arrow[0])
	_marks.draw_polyline(arrow, Color.BLACK, 1.5, true)
	_marks.draw_rect(Rect2(Vector2.ZERO, size), Color(0, 0, 0, 0.8), false, 4.0)
	var font := ThemeDB.fallback_font
	var small := 12 if is_large else 9
	var width := font.get_string_size(CityMap.CREDIT, HORIZONTAL_ALIGNMENT_LEFT, -1, small).x
	_marks.draw_rect(Rect2(size.x - width - 10.0, size.y - small - 7.0, width + 8.0, small + 5.0), Color(0, 0, 0, 0.6))
	_marks.draw_string(font, Vector2(size.x - width - 6.0, size.y - 6.0), CityMap.CREDIT, HORIZONTAL_ALIGNMENT_LEFT, -1, small)


func _draw_names() -> void:
	var font := ThemeDB.fallback_font
	var used: Array[Rect2] = []
	for street in _names:
		var width := font.get_string_size(street.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13).x
		var at := to_picture(street.point) - Vector2(width / 2.0, -5.0)
		var box := Rect2(at - Vector2(4, 13), Vector2(width + 8, 18))
		if not Rect2(Vector2.ZERO, size - Vector2(0, 24)).encloses(box) or used.any(box.intersects):
			continue
		used.append(box)
		_marks.draw_rect(box, Color(0, 0, 0, 0.6))
		_marks.draw_string(font, at, street.text, HORIZONTAL_ALIGNMENT_LEFT, -1, 13)
