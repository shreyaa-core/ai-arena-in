class_name BuildingMaker
extends RefCounted
## Walls, street front and roof for one mapped building. The outline is real. What
## the map does not say (often the height, always the look) is made up from the
## building's id, so it is the same on every run.

const FLOOR_METRES := 3.3
const WINDOW_METRES := 3.2
const FOOTING := 0.3 # Walls start below ground, so none hover over a sunken road
const CANOPY_METRES := 4.0
const PARAPET := 0.85
const NARROW := 1.7 # Walls narrower than this have no windows
const AWNING_OUT := 1.3
const SHOP_DISTANCES: Array[float] = [4.0, 9.0] # A wall with a street this far in front may have shops
const COLORS: Array[Color] = [
	Color("f0dfba"), Color("e6bf8f"), Color("d99e78"), Color("efd3b3"), Color("dc9a82"), Color("f5ecd9"), Color("e6d088"),
	Color("d5dbcc"), Color("b5ccc0"), Color("efc4ad"), Color("cdd1d5"), Color("cf8b76"), Color("f3e4d4"), Color("dcc9aa"),
]
const AWNINGS: Array[Color] = [Color("b3392e"), Color("2f6f4f"), Color("d08a2a"), Color("34558b"), Color("d9d2c2")]
const OFFICE_KINDS: PackedStringArray = ["commercial", "office", "hotel", "retail"]


## Mapped height or floors where known. Otherwise a guess from the size of the
## building.
static func floors_of(building: Dictionary) -> int:
	if building.height > 0.0:
		return maxi(1, roundi(building.height / FLOOR_METRES))
	if building.levels > 0:
		return building.levels
	var rng := _dice(building)
	var area := absf(StreetPlan.area_of(building.outline))
	if area < 40.0:
		return rng.randi_range(1, 2)
	if area < 150.0:
		return rng.randi_range(2, 4)
	if area < 600.0:
		return rng.randi_range(3, 5)
	return rng.randi_range(3, 6)


static func height_of(building: Dictionary) -> float:
	return building.height if building.height > 0.0 else floors_of(building) * FLOOR_METRES


## `offset` is subtracted from every position. Without `space` there are no shops.
static func add(part: MeshPart, building: Dictionary, offset: Vector2, space: OpenSpace = null) -> void:
	var rng := _dice(building)
	var color := COLORS[rng.randi() % COLORS.size()] * rng.randf_range(0.88, 1.0)
	var outline: PackedVector2Array = Transform2D(0.0, -offset) * building.outline
	if building.kind == "roof":
		var canopy := Surface.tint(Color.WHITE, Surface.ROOF)
		part.level(outline, CANOPY_METRES + 0.2, canopy)
		part.level(outline, CANOPY_METRES, canopy, Vector3.DOWN)
		return
	var top := height_of(building)
	var floors := floors_of(building)
	var style := _style(building, floors, rng)
	var first_floor := minf(FLOOR_METRES, top)
	for i in outline.size():
		var a := outline[i - 1]
		var b := outline[i]
		var length := a.distance_to(b)
		if length < 0.001:
			continue
		var out := (b - a).normalized().orthogonal() # Outlines all run the same way, so this is always outwards
		var shops := space != null and length > 4.5 and rng.randf() < 0.85 \
			and SHOP_DISTANCES.any(func(d: float) -> bool: return space.is_street(a.lerp(b, 0.5) + out * d + offset))
		_add_street_front(part, a, b, out, first_floor, shops, color, rng)
		if top > first_floor:
			_add_floors(part, a, b, out, first_floor, top, floors, style, color, rng)
		if floors > 1:
			_add_parapet(part, a, b, out, top, color)
	part.level(outline, top, Surface.tint(Color.WHITE.lerp(color, 0.2), Surface.ROOF))
	if floors > 1:
		_add_roof_top(part, outline, top, color, rng)


static func _style(building: Dictionary, floors: int, rng: RandomNumberGenerator) -> int:
	var glass := 0.35 if building.kind in OFFICE_KINDS or floors > 8 else 0.03
	var roll := rng.randf()
	if roll < glass:
		return Surface.GLASS_WALL
	return Surface.OLD_WALL if roll < (0.62 if floors < 6 else 0.2) else Surface.PLAIN_WALL


static func _add_street_front(part: MeshPart, a: Vector2, b: Vector2, out: Vector2, top: float, shops: bool, color: Color, rng: RandomNumberGenerator) -> void:
	var length := a.distance_to(b)
	var windows := maxf(1.0, roundf(length / WINDOW_METRES))
	var row := Surface.SHOP_ROWS - 1
	var from := rng.randi() % Surface.WINDOWS
	var tint := color
	if shops:
		row = rng.randi() % (Surface.SHOP_ROWS - 1)
		from = from / 2 * 2 # A shop is two windows wide
		windows = maxf(2.0, roundf(length / WINDOW_METRES / 2.0) * 2.0)
		tint = Color.WHITE.lerp(color, 0.3)
	elif length < NARROW:
		_add_wall(part, a, b, out, -FOOTING, top, Rect2(0, 0, length / 8.0, 0.4), Surface.tint(color, Surface.CONCRETE))
		return
	var high := 1.0 / Surface.SHOP_ROWS
	_add_wall(part, a, b, out, -FOOTING, top,
		Rect2(from / float(Surface.WINDOWS), row * high, windows / Surface.WINDOWS, high * (top + FOOTING) / top), Surface.tint(tint, Surface.SHOPS))
	if shops:
		_add_awning(part, a, b, out, rng)


## Cloth over the pavement. Shots and players pass through it.
static func _add_awning(part: MeshPart, a: Vector2, b: Vector2, out: Vector2, rng: RandomNumberGenerator) -> void:
	var inset := (b - a).normalized() * 0.25
	var p := a + inset
	var q := b - inset
	var far := out * AWNING_OUT
	var back := 2.62
	var front := 2.2
	var corners: PackedVector3Array = [Vector3(p.x, back, p.y), Vector3(q.x, back, q.y), Vector3(q.x + far.x, front, q.y + far.y), Vector3(p.x + far.x, front, p.y + far.y)]
	var normal := (Vector3.UP * AWNING_OUT + Vector3(out.x, 0, out.y) * (back - front)).normalized()
	var color := AWNINGS[rng.randi() % AWNINGS.size()]
	part.solid = false
	part.quad(corners, normal, color)
	part.quad(corners, -normal, color.darkened(0.45))
	var drop := Vector3(0, -0.22, 0)
	part.quad([corners[3] + drop, corners[2] + drop, corners[2], corners[3]], Vector3(out.x, 0, out.y), color.darkened(0.15))
	part.solid = true


static func _add_floors(part: MeshPart, a: Vector2, b: Vector2, out: Vector2, bottom: float, top: float, floors: int, style: int, color: Color, rng: RandomNumberGenerator) -> void:
	var length := a.distance_to(b)
	if length < NARROW:
		_add_wall(part, a, b, out, bottom, top, Rect2(0, 0, length / 8.0, (top - bottom) / 8.0), Surface.tint(color, Surface.CONCRETE))
		return
	var windows := maxf(1.0, roundf(length / WINDOW_METRES))
	var place := Vector2(rng.randi() % Surface.WINDOWS, rng.randi() % Surface.WINDOWS) / Surface.WINDOWS
	var size := Vector2(windows, floors - 1) / Surface.WINDOWS
	_add_wall(part, a, b, out, bottom, top, Rect2(place, size), Surface.tint(Color.WHITE.lerp(color, 0.25) if style == Surface.GLASS_WALL else color, style))


## Low wall around the roof: good cover, and it keeps players from walking off.
static func _add_parapet(part: MeshPart, a: Vector2, b: Vector2, out: Vector2, top: float, color: Color) -> void:
	var picture := Rect2(0, 0, a.distance_to(b) / 8.0, PARAPET / 8.0)
	var tint := Surface.tint(color.darkened(0.08), Surface.CONCRETE)
	_add_wall(part, a, b, out, top, top + PARAPET, picture, tint)
	_add_wall(part, a, b, -out, top, top + PARAPET, picture, tint)


## The stair room and black water tank found on roofs all over the city.
static func _add_roof_top(part: MeshPart, outline: PackedVector2Array, top: float, color: Color, rng: RandomNumberGenerator) -> void:
	var area := absf(StreetPlan.area_of(outline))
	if area < 60.0 or rng.randf() < 0.3:
		return
	var spot := StreetPlan.point_inside(outline)
	var room := INF
	for i in outline.size():
		room = minf(room, spot.distance_to(Geometry2D.get_closest_point_to_segment(spot, outline[i - 1], outline[i])))
	if room < 1.6:
		return
	var at := Vector3(spot.x, top, spot.y)
	var facing := (outline[1] - outline[0]).normalized()
	if room > 3.0 and area > 120.0:
		part.box(at, Vector3(3.2, 2.5, 3.8), facing, Surface.tint(color, Surface.CONCRETE))
		at.y += 2.5
	part.lathe(at, [Vector2(0.75, 0), Vector2(0.75, 1.25), Vector2(0.3, 1.5), Vector2(0.3, 1.62), Vector2(0, 1.62)], 8, Color("2b2d30"))


## Upright wall. `picture` is the part of the texture it shows, top left first.
static func _add_wall(part: MeshPart, a: Vector2, b: Vector2, out: Vector2, bottom: float, top: float, picture: Rect2, color: Color) -> void:
	part.quad(
		[Vector3(a.x, bottom, a.y), Vector3(b.x, bottom, b.y), Vector3(b.x, top, b.y), Vector3(a.x, top, a.y)],
		Vector3(out.x, 0, out.y), color,
		[Vector2(picture.end.x, picture.end.y), Vector2(picture.position.x, picture.end.y), picture.position, Vector2(picture.end.x, picture.position.y)]
	)


static func _dice(building: Dictionary) -> RandomNumberGenerator:
	var rng := RandomNumberGenerator.new()
	rng.seed = building.id
	return rng
