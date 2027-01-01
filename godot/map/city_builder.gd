class_name CityBuilder
extends RefCounted
## Builds the 3D city from a CityMap: square blocks, each with its own meshes and
## collision, so blocks out of view cost nothing.

const BLOCK := 200.0
const ROAD_HEIGHT := -0.1 # Ground and pavements are at 0; the difference is the kerb
const KERB_FOOT := ROAD_HEIGHT - 0.05 # Reaches under the road, so no light shows through the joint
const KERB_COLOR := Color("d6d1c6")
const LINES_VISIBLE := 130.0
const DASH := 3.0
const DASH_EVERY := 8.0
const WORLD_LAYER := 1

const LAMPS_VISIBLE := 170.0
const TREE_CELL := 100.0 # Trees are drawn in groups this size
const TREES_NEAR := 125.0 # Beyond this, groups use the simpler trees
const LAWN_KINDS: PackedStringArray = ["park", "garden", "grass", "forest", "recreation_ground", "pitch", "stadium"]
## Shaheed Minar, at 88.3492 E, 22.5629 N. The map file has the lawn but not the tower.
const MINAR := Vector2(-148.0, -365.5)
const MINAR_ROOM := 16.0
const OUTSIDE := Vector2.INF
const CITY_MATERIAL := preload("res://map/materials/city.tres")
const LAMP_POOL := preload("res://map/materials/lamp_pool.tres")
const LAMP_REACH := 11.0 # Metres across the light on the ground
const BULB := Vector3(2.2, 7.1, 0) # In the lamp's own directions

## Square metres of ground that could not be filled. Should stay near zero.
var unfilled := 0.0

var _city: CityMap
var _blocks := {}
var _lamp: ArrayMesh
var _lawns: Array[PackedVector2Array] = []

## Counts for the build report.
var tree_count := 0
var lamp_count := 0
var prop_count := 0


func build(city: CityMap) -> Node3D:
	_city = city
	unfilled = 0.0
	_blocks.clear()
	_lamp = _lamp_mesh()
	var plan := StreetPlan.new()
	var flyovers: Array[FlyoverMaker] = []
	for road in city.roads:
		if road.tunnel:
			continue # Pedestrian subways; nothing shows at street level
		if road.bridge:
			var flyover := FlyoverMaker.new(road.line, ROAD_HEIGHT)
			flyovers.append(flyover)
			for end in flyover.street_ends():
				plan.add_road(road, end, FlyoverMaker.HALF_WIDTH * 2.0 + 1.0)
		else:
			plan.add_road(road)

	var first := Vector2i((city.bounds.position / BLOCK).floor())
	var last := Vector2i((city.bounds.end / BLOCK).floor())
	_lawns = lawns_of(city)
	var space := OpenSpace.new(city, plan)
	for x in range(first.x, last.x + 1):
		for y in range(first.y, last.y + 1):
			_add_ground(_block(Vector2i(x, y)), plan)
	for building in city.buildings:
		var block := _block_at(StreetPlan.box_of(building.outline).get_center())
		BuildingMaker.add(block.building, building, block.offset, space)
	for flyover in flyovers:
		flyover.add(_block_at, plan)
	_add_lines()
	if city.bounds.has_point(MINAR):
		_add_minar()
	var tank := OUTSIDE
	if city.bounds.encloses(TankMaker.OUTLINE):
		tank = TankMaker.OUTLINE.get_center()
		TankMaker.add_stone(_block_at(tank).ground, _block_at(tank).offset)
	var planter := StreetPlanter.new(city, space)
	var clear: Array[Vector3] = [Vector3(MINAR.x, MINAR.y, MINAR_ROOM)]
	if tank != OUTSIDE: # Circles that cover the oblong tank
		for step: float in [-0.35, 0.0, 0.35]:
			clear.append(Vector3(tank.x, tank.y + TankMaker.OUTLINE.size.y * step, TankMaker.OUTLINE.size.x * 0.6))
	planter.plant(_lawns, clear)
	_add_posts(planter)
	tree_count = planter.trees.size()
	lamp_count = planter.lamps.size()
	prop_count = planter.props.size()

	var root := Node3D.new()
	root.name = "City"
	root.set_meta("source_md5", city.source_md5)
	for key: Vector2i in _blocks:
		_add_nodes(root, key, _blocks[key])
	if tank != OUTSIDE:
		for node: Node3D in [TankMaker.water(), TankMaker.fountain()]:
			node.position += Vector3(tank.x, 0, tank.y)
			root.add_child(node)
			node.owner = root
	return root


## Where grass grows. The file has only the fenced parts of the Maidan, so the rest
## of it, west of Chowringhee Road, is filled in here.
static func lawns_of(city: CityMap) -> Array[PackedVector2Array]:
	var result: Array[PackedVector2Array] = []
	var edge: PackedVector2Array = []
	for road in city.roads:
		if road.name == "Chowringhee Road":
			edge.append_array(road.line)
	if edge.size() > 1:
		var points := Array(edge)
		points.sort_custom(func(a: Vector2, b: Vector2) -> bool: return a.y < b.y)
		var maidan: PackedVector2Array = [points[0]]
		for point: Vector2 in points:
			if point.y - maidan[-1].y > 25.0:
				maidan.append(point)
		var west := city.bounds.position.x - 10.0
		maidan.append(Vector2(west, maidan[-1].y))
		maidan.append(Vector2(west, maidan[0].y))
		result.append(maidan)
	for area in city.areas:
		if area.kind in LAWN_KINDS:
			result.append(area.outline)
	return result


func _block(key: Vector2i) -> Dictionary:
	if not _blocks.has(key):
		_blocks[key] = {
			"area": Rect2(Vector2(key) * BLOCK, Vector2.ONE * BLOCK),
			"offset": (Vector2(key) + Vector2(0.5, 0.5)) * BLOCK,
			"building": MeshPart.new(), "ground": MeshPart.new(), "lines": MeshPart.new(),
			"posts": MeshPart.new(), "lamps": [], "trees": {}, "props": {},
		}
	return _blocks[key]


func _block_at(point: Vector2) -> Dictionary:
	return _block(Vector2i((point / BLOCK).floor()))


func _add_ground(block: Dictionary, plan: StreetPlan) -> void:
	var shapes := plan.divide(block.area, _lawns)
	if block.area.encloses(TankMaker.OUTLINE) and _city.bounds.encloses(TankMaker.OUTLINE):
		shapes.grass = plan.cut_out(shapes.grass, TankMaker.shape())
		unfilled -= TankMaker.OUTLINE.get_area() # Filled by the tank itself
	var move := Transform2D(0.0, -block.offset)
	var filled := 0.0
	for kind: Array in [
		["road", Surface.ASPHALT, ROAD_HEIGHT], ["pavement", Surface.tint(Color.WHITE, Surface.PAVEMENT), 0.0],
		["ground", Surface.tint(Color.WHITE, Surface.EARTH), 0.0], ["grass", Surface.tint(Color.WHITE, Surface.GRASS), 0.0],
	]:
		for shape: PackedVector2Array in shapes[kind[0]]:
			filled += block.ground.level(move * shape, kind[2], kind[1])
	unfilled += absf(BLOCK * BLOCK - filled)

	var road_boxes: Array = shapes.road.map(StreetPlan.box_of)
	for shape: PackedVector2Array in shapes.pavement + shapes.ground + shapes.grass:
		for i in shape.size():
			_add_kerb(block, shape[i - 1], shape[i], shapes.road, road_boxes)


## The upright face of the kerb, wherever this edge has road on its other side.
func _add_kerb(block: Dictionary, a: Vector2, b: Vector2, roads: Array, boxes: Array) -> void:
	if a.distance_to(b) < 0.02:
		return
	var out := (b - a).normalized().orthogonal()
	var beyond := a.lerp(b, 0.5) + out * 0.02
	for i in roads.size():
		if boxes[i].has_point(beyond) and Geometry2D.is_point_in_polygon(beyond, roads[i]):
			var p: Vector2 = a - block.offset
			var q: Vector2 = b - block.offset
			block.ground.quad(
				[Vector3(p.x, KERB_FOOT, p.y), Vector3(q.x, KERB_FOOT, q.y), Vector3(q.x, 0, q.y), Vector3(p.x, 0, p.y)],
				Vector3(out.x, 0, out.y), KERB_COLOR
			)
			return


## Dashed centre lines on main roads, left out where another road crosses.
func _add_lines() -> void:
	var drivable: Array = _city.roads.filter(func(r: Dictionary) -> bool:
		return not (r.bridge or r.tunnel or r.kind in StreetPlan.FOOT_KINDS))
	var boxes: Array = drivable.map(func(r: Dictionary) -> Rect2: return StreetPlan.box_of(r.line).grow(8.0))
	for road: Dictionary in drivable:
		if not road.kind in StreetPlan.MAIN_KINDS:
			continue
		var next := DASH
		for i in road.line.size() - 1:
			var from: Vector2 = road.line[i]
			var to: Vector2 = road.line[i + 1]
			var length := from.distance_to(to)
			while next + DASH < length:
				var start := from.move_toward(to, next)
				var end := from.move_toward(to, next + DASH)
				if not _crossed(start.lerp(end, 0.5), road, drivable, boxes):
					var block := _block_at(start)
					var side := (to - from).normalized().orthogonal() * 0.08
					var points: PackedVector3Array = []
					for p: Vector2 in [start - side, start + side, end + side, end - side]:
						points.append(Vector3(p.x - block.offset.x, ROAD_HEIGHT + 0.015, p.y - block.offset.y))
					block.lines.quad(points, Vector3.UP, Color.WHITE)
				next += DASH_EVERY
			next = maxf(0.5, next - length)


func _crossed(point: Vector2, own: Dictionary, roads: Array, boxes: Array) -> bool:
	for i in roads.size():
		if not boxes[i].has_point(point) or roads[i] == own:
			continue
		var line: PackedVector2Array = roads[i].line
		for j in line.size() - 1:
			var near := Geometry2D.get_closest_point_to_segment(point, line[j], line[j + 1])
			if point.distance_to(near) < StreetPlan.carriageway_width(roads[i]) / 2.0 + 1.5:
				return true
	return false


## A fluted column with two galleries and a dome, 48 m tall.
func _add_minar() -> void:
	var block := _block_at(MINAR)
	var at := Vector3(MINAR.x - block.offset.x, 0, MINAR.y - block.offset.y)
	var stone := Color("f3ead6")
	block.building.box(at - Vector3(0, 0.3, 0), Vector3(9, 1.5, 9), Vector2.DOWN, stone.darkened(0.12))
	block.building.box(at + Vector3(0, 1.2, 0), Vector3(6.4, 6.2, 6.4), Vector2.DOWN, stone)
	block.building.lathe(at, [
		Vector2(2.9, 7.4), Vector2(2.5, 8.2), Vector2(1.9, 33.5), Vector2(2.9, 34.4), Vector2(2.9, 35.4), Vector2(1.6, 35.4),
		Vector2(1.45, 41.5), Vector2(2.3, 42.2), Vector2(2.3, 43.0), Vector2(1.2, 43.0), Vector2(1.2, 45.0), Vector2(1.45, 45.4),
		Vector2(1.2, 46.8), Vector2(0.5, 47.7), Vector2(0.0, 48.0),
	], 16, stone)


## Trees and lamps, plus the thin columns that make their trunks and poles solid.
func _add_posts(planter: StreetPlanter) -> void:
	for lamp in planter.lamps:
		var block := _block_at(lamp.at)
		var at := Vector3(lamp.at.x - block.offset.x, 0, lamp.at.y - block.offset.y)
		block.posts.box(at, Vector3(0.2, 7.0, 0.2), Vector2.DOWN, Color.WHITE)
		block.lamps.append(Transform3D(Basis(Vector3.UP, atan2(-lamp.facing.y, lamp.facing.x)), at))
	for prop in planter.props:
		var block := _block_at(prop.at)
		var at := Vector3(prop.at.x - block.offset.x, 0, prop.at.y - block.offset.y)
		block.posts.box(at, PropMaker.SOLID[prop.kind], prop.facing.orthogonal(), Color.WHITE)
		block.props.get_or_add(prop.kind, []).append(Transform3D(Basis(Vector3.UP, atan2(-prop.facing.y, prop.facing.x)), at))
	for tree in planter.trees:
		var block := _block_at(tree.at)
		var at := Vector3(tree.at.x - block.offset.x, 0, tree.at.y - block.offset.y)
		var thick: float = tree.height * (0.07 if tree.species == TreeMaker.Species.RAIN_TREE else 0.05)
		block.posts.box(at, Vector3(thick, tree.height * 0.4, thick), Vector2.DOWN, Color.WHITE)
		var cell := Vector2i(int(at.x > 0.0), int(at.z > 0.0))
		var group: Array = block.trees.get_or_add([cell, tree.species], [])
		group.append(Transform3D(Basis(Vector3.UP, tree.turn).scaled(Vector3.ONE * tree.height), at))


static func _lamp_mesh() -> ArrayMesh:
	var part := MeshPart.new()
	var iron := Color("6b7a73")
	part.lathe(Vector3.ZERO, [Vector2(0.17, 0), Vector2(0.15, 0.7), Vector2(0.075, 0.8), Vector2(0.055, 7.0), Vector2(0, 7.05)], 6, iron)
	part.limb([Vector3(0, 6.8, 0), Vector3(0.9, 7.25, 0), Vector3(2.0, 7.3, 0)], 0.045, 0.035, 5, iron)
	part.box(Vector3(2.2, 7.2, 0), Vector3(0.75, 0.13, 0.28), Vector2.DOWN, iron)
	part.box(Vector3(2.2, 7.17, 0), Vector3(0.6, 0.04, 0.2), Vector2.DOWN, Surface.tint(Color("ffc98a"), Surface.LIGHT))
	var mesh := ArrayMesh.new()
	part.add_to(mesh, CITY_MATERIAL)
	return mesh


static func _pool_mesh() -> PlaneMesh:
	var plane := PlaneMesh.new()
	plane.size = Vector2.ONE * LAMP_REACH
	plane.material = LAMP_POOL
	return plane


func _add_nodes(root: Node3D, key: Vector2i, block: Dictionary) -> void:
	var holder := Node3D.new()
	holder.name = "Block_%d_%d" % [key.x, key.y]
	holder.position = Vector3(block.offset.x, 0, block.offset.y)
	root.add_child(holder)
	holder.owner = root

	_add_mesh(holder, "Buildings", block.building, true)
	_add_mesh(holder, "Ground", block.ground, false)
	var lines := _add_mesh(holder, "Lines", block.lines, false)
	if lines:
		lines.visibility_range_end = LINES_VISIBLE + BLOCK / 2.0
	if block.lamps:
		_add_copies(holder, "Lamps", _lamp, block.lamps, 0.0, LAMPS_VISIBLE + BLOCK / 2.0).add_to_group("street_lamps", true)
		var pools: Array = block.lamps.map(func(lamp: Transform3D) -> Transform3D:
			return Transform3D(Basis(), lamp * Vector3(BULB.x, 0.05, 0)))
		var lit := _add_copies(holder, "LampPools", _pool_mesh(), pools, 0.0, LAMPS_VISIBLE + BLOCK)
		lit.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		lit.add_to_group("evening_only", true)
	for kind: PropMaker.Kind in block.props:
		_add_copies(holder, "Props_" + PropMaker.Kind.keys()[kind].to_lower(), PropMaker.mesh(kind), block.props[kind], 0.0, PropMaker.VISIBLE + BLOCK / 2.0)
	for group: Array in block.trees:
		var label := "Trees_%d%d_%s" % [group[0].x, group[0].y, TreeMaker.Species.keys()[group[1]].to_lower()]
		_add_copies(holder, label, TreeMaker.mesh(group[1], true), block.trees[group], 0.0, TREES_NEAR)
		var far := _add_copies(holder, label + "_far", TreeMaker.mesh(group[1], false), block.trees[group], TREES_NEAR, 0.0)
		far.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

	var body := StaticBody3D.new()
	body.name = "Body"
	body.collision_layer = WORLD_LAYER
	body.collision_mask = 0
	holder.add_child(body)
	body.owner = root
	for part: MeshPart in [block.building, block.ground, block.posts]:
		if part.is_empty():
			continue
		var shape := ConcavePolygonShape3D.new()
		shape.set_faces(part.faces())
		var node := CollisionShape3D.new()
		node.shape = shape
		body.add_child(node, true)
		node.owner = root


func _add_mesh(holder: Node3D, label: String, part: MeshPart, shadows: bool) -> MeshInstance3D:
	if part.is_empty():
		return null
	var mesh := ArrayMesh.new()
	part.add_to(mesh, CITY_MATERIAL)
	var node := MeshInstance3D.new()
	node.name = label
	node.mesh = mesh
	if not shadows:
		node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	holder.add_child(node)
	node.owner = holder.owner
	return node


## Many copies of one mesh in a single draw, shown between two distances.
func _add_copies(holder: Node3D, label: String, mesh: Mesh, places: Array, from: float, to: float) -> MultiMeshInstance3D:
	# Moving the node to the middle of its copies makes the distances right
	var middle := Vector3.ZERO
	for place: Transform3D in places:
		middle += place.origin / places.size()
	var numbers: PackedFloat32Array = []
	for place: Transform3D in places:
		var b := place.basis
		var at := place.origin - middle
		numbers.append_array([b.x.x, b.y.x, b.z.x, at.x, b.x.y, b.y.y, b.z.y, at.y, b.x.z, b.y.z, b.z.z, at.z])
	var copies := MultiMesh.new()
	copies.transform_format = MultiMesh.TRANSFORM_3D
	copies.mesh = mesh
	copies.instance_count = places.size()
	copies.buffer = numbers
	var node := MultiMeshInstance3D.new()
	node.name = label
	node.multimesh = copies
	node.position = middle
	node.visibility_range_begin = from
	node.visibility_range_end = to
	holder.add_child(node)
	node.owner = holder.owner
	return node
