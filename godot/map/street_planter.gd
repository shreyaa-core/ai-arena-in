class_name StreetPlanter
extends RefCounted
## Decides where trees and street lamps stand. The map does not say, so these are
## made up, but only where there is really room, and the same on every run.

const LAMP_EVERY := 30.0
const TREE_EVERY := 13.0
const PARK_GRID := 15.0
const TREE_GAP := 7.0
const FLYOVER_GAP := 9.0
const PROP_EVERY := 17.0
const PROPS: Array[PropMaker.Kind] = [
	PropMaker.Kind.BENCH, PropMaker.Kind.PLANTER, PropMaker.Kind.TEA_STALL, PropMaker.Kind.BENCH, PropMaker.Kind.PLANTER, PropMaker.Kind.POST_BOX, PropMaker.Kind.PLANTER,
]
const OPEN_KINDS: PackedStringArray = ["pitch", "stadium"] # Nothing grows on a playing field

## { at: Vector2, facing: Vector2 }, facing the road
var lamps: Array[Dictionary] = []
## { at: Vector2, species: TreeMaker.Species, height: float, turn: float }
var trees: Array[Dictionary] = []
## { at: Vector2, facing: Vector2, kind: PropMaker.Kind }
var props: Array[Dictionary] = []

var _space: OpenSpace
var _city: CityMap
var _flyovers: Array[Dictionary] = []
var _taken := {}
var _rng := RandomNumberGenerator.new()


func _init(city: CityMap, space: OpenSpace) -> void:
	_city = city
	_space = space
	_flyovers = city.roads.filter(func(r: Dictionary) -> bool: return r.bridge)
	_rng.seed = 700016


## `parks` are the outlines where trees grow freely, `keep_clear` circles (x, y, radius).
func plant(parks: Array[PackedVector2Array], keep_clear: Array[Vector3]) -> void:
	for circle in keep_clear:
		_flyovers.append({"line": PackedVector2Array([Vector2(circle.x, circle.y), Vector2(circle.x, circle.y)]), "gap": circle.z})
	var streets := _city.roads.filter(func(r: Dictionary) -> bool: return r.kind in StreetPlan.MAIN_KINDS and not r.bridge and not r.tunnel)
	for road in streets:
		_along(road, LAMP_EVERY, 0.55, _add_lamp)
	for road in streets:
		_along(road, TREE_EVERY, 1.1, _add_street_tree)
	for park in parks:
		_fill_park(park)
	_fill_yards()
	for road in streets: # Last, so that lamps and trees keep their places
		_along(road, PROP_EVERY, 1.5, _add_prop)


## Calls `add.call(point, towards_road)` along both kerbs, `behind` metres back from them.
func _along(road: Dictionary, every: float, behind: float, add: Callable) -> void:
	var out := StreetPlan.carriageway_width(road) / 2.0 + behind
	var next := every / 2.0
	var count := 0
	for i in road.line.size() - 1:
		var a: Vector2 = road.line[i]
		var b: Vector2 = road.line[i + 1]
		var length := a.distance_to(b)
		var side := (b - a).normalized().orthogonal()
		while next < length:
			var middle := a.move_toward(b, next)
			for way: float in [1.0, -1.0]:
				add.call(middle + side * out * way, -side * way, count + int(way > 0.0))
			count += 1
			next += every
		next -= length


func _add_lamp(at: Vector2, towards: Vector2, count: int) -> void:
	if count % 2 == 0 and _space.has_room(at, 0.5, 0.35) and _claim(at, 12.0) and _is_free_of_flyover(at):
		lamps.append({"at": at, "facing": towards})


func _add_prop(at: Vector2, towards: Vector2, _count: int) -> void:
	if _space.has_room(at, 1.7, 0.75) and _is_free_of_flyover(at) and _claim(at, 5.5):
		props.append({"at": at, "facing": towards, "kind": PROPS[props.size() % PROPS.size()]})


func _add_street_tree(at: Vector2, _towards: Vector2, _count: int) -> void:
	if _rng.randf() < 0.5 and _space.has_room(at, 2.2, 0.7):
		_add_tree(at, [TreeMaker.Species.RAIN_TREE, TreeMaker.Species.DEBDARU, TreeMaker.Species.GULMOHAR, TreeMaker.Species.DEBDARU])


## Rows of trees near streets, groves further in, and open lawn between.
func _fill_park(park: PackedVector2Array) -> void:
	var groves := FastNoiseLite.new()
	groves.seed = 9
	groves.frequency = 0.008
	var box := StreetPlan.box_of(park).intersection(_city.bounds)
	var y := box.position.y
	while y < box.end.y:
		var x := box.position.x
		while x < box.end.x:
			var at := Vector2(x, y) + Vector2(_rng.randf(), _rng.randf()) * PARK_GRID * 0.8
			x += PARK_GRID
			var chance := 0.8 if groves.get_noise_2dv(at) > 0.22 else 0.02
			if [Vector2(14, 0), Vector2(-14, 0), Vector2(0, 14), Vector2(0, -14)].any(func(d: Vector2) -> bool: return _space.is_street(at + d)):
				chance = 0.6
			if _rng.randf() < chance and Geometry2D.is_point_in_polygon(at, park) and _space.has_room(at, 3.0, 1.2) and not _on_field(at):
				_add_tree(at, [TreeMaker.Species.RAIN_TREE, TreeMaker.Species.RAIN_TREE, TreeMaker.Species.GULMOHAR, TreeMaker.Species.PALM])
		y += PARK_GRID


## A few trees in the gaps between buildings.
func _fill_yards() -> void:
	for building in _city.buildings:
		var box := StreetPlan.box_of(building.outline).grow(5.0)
		var at := box.position + Vector2(_rng.randf(), _rng.randf()) * box.size
		if _rng.randf() < 0.6 and _space.has_room(at, 2.5, 1.5) and not _space.is_street(at):
			_add_tree(at, [TreeMaker.Species.PALM, TreeMaker.Species.DEBDARU, TreeMaker.Species.PALM, TreeMaker.Species.RAIN_TREE])


func _add_tree(at: Vector2, choices: Array) -> void:
	if not _is_free_of_flyover(at) or not _claim(at, TREE_GAP):
		return
	var species: TreeMaker.Species = choices[_rng.randi() % choices.size()]
	var heights: Vector2 = TreeMaker.HEIGHTS[species]
	trees.append({"at": at, "species": species, "height": _rng.randf_range(heights.x, heights.y), "turn": _rng.randf() * TAU})


func _on_field(at: Vector2) -> bool:
	return _city.areas.any(func(a: Dictionary) -> bool: return a.kind in OPEN_KINDS and Geometry2D.is_point_in_polygon(at, a.outline))


func _is_free_of_flyover(at: Vector2) -> bool:
	for flyover in _flyovers:
		for i in flyover.line.size() - 1:
			if at.distance_to(Geometry2D.get_closest_point_to_segment(at, flyover.line[i], flyover.line[i + 1])) < flyover.get("gap", FLYOVER_GAP):
				return false
	return true


## Reserves the spot unless something already stands within `gap`, up to 12 m.
func _claim(at: Vector2, gap: float) -> bool:
	var cell := Vector2i((at / 12.0).floor())
	for x in range(-1, 2):
		for y in range(-1, 2):
			for other: Vector2 in _taken.get(cell + Vector2i(x, y), []):
				if at.distance_to(other) < gap:
					return false
	_taken.get_or_add(cell, []).append(at)
	return true
