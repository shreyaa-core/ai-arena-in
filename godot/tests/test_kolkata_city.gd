extends TestCase
## The built 3D city: matches the map, has no holes, and is solid where it should be.

const REBUILD := "run map/build_city.gd again; "

var city: CityMap = load("res://map/kolkata.res")


func test_is_up_to_date_and_without_holes() -> void:
	var saved: Node3D = load("res://map/kolkata_city.scn").instantiate()
	equal(saved.get_meta("source_md5"), city.source_md5, REBUILD + "fingerprint")
	var builder := CityBuilder.new()
	var fresh := builder.build(city)
	check(builder.unfilled < 5.0, "%.1f square metres of ground left unfilled" % builder.unfilled)
	equal(_summary(saved), _summary(fresh), REBUILD + "contents")
	var trees := 0
	for node: MultiMeshInstance3D in saved.find_children("Trees*", "MultiMeshInstance3D", true, false):
		if not node.name.ends_with("_far"):
			trees += node.multimesh.instance_count
			var tall := node.multimesh.get_buffer()[5]
			check(tall > 6.9 and tall < 15.1, "a tree %.1f m tall" % tall)
	equal(trees, builder.tree_count, "trees in the saved city")
	check(trees > 3000, "only %d trees" % trees)
	saved.free()
	fresh.free()


func test_is_solid_and_the_right_height() -> void:
	var saved: Node3D = load("res://map/kolkata_city.scn").instantiate()
	tree.root.add_child(saved)
	await tree.physics_frame
	await tree.physics_frame
	var space := saved.get_world_3d().direct_space_state

	var missing: PackedStringArray = []
	for building in city.buildings:
		var roof := _hit(space, StreetPlan.point_inside(building.outline), 300.0)
		var expected := BuildingMaker.CANOPY_METRES if building.kind == "roof" else BuildingMaker.height_of(building)
		if roof < expected - 0.05:
			missing.append("way/%d (%.1f m, not %.1f m)" % [building.id, roof, expected])
	equal(missing, PackedStringArray(), "buildings missing or too low")

	var bridges := city.roads.filter(func(r: Dictionary) -> bool: return r.bridge)
	var wrong: PackedStringArray = []
	for road in city.roads:
		if road.bridge or road.tunnel or road.kind in StreetPlan.FOOT_KINDS:
			continue
		var point: Vector2 = road.line[0].lerp(road.line[1], 0.5)
		if bridges.any(func(b: Dictionary) -> bool: return _distance(point, b.line) < 12.0):
			continue
		if absf(_hit(space, point, 1.0) - CityBuilder.ROAD_HEIGHT) > 0.01:
			wrong.append("way/%d" % road.id)
	equal(wrong, PackedStringArray(), "roads that are not at street level")

	for bridge: Dictionary in bridges:
		var middle: Vector2 = bridge.line[bridge.line.size() / 2]
		check(absf(_hit(space, middle, 50.0) - FlyoverMaker.DECK_METRES) < 0.05, "flyover deck is solid")
		check(absf(_hit(space, middle, 3.0)) < 0.2, "street continues under the flyover")
		for end: Vector2 in [bridge.line[0], bridge.line[-1]]:
			check(absf(_hit(space, end, 50.0) - CityBuilder.ROAD_HEIGHT) < 0.15, "flyover meets the street at %s" % end)

	check(absf(_hit(space, CityBuilder.MINAR, 100.0) - 48.0) < 0.2, "Shaheed Minar stands, %.1f m tall" % _hit(space, CityBuilder.MINAR, 100.0))

	var open: PackedStringArray = []
	for building in city.buildings.slice(0, 500):
		if building.kind == "roof":
			continue
		# A shot at each wall, from half a metre outside it
		var a: Vector2 = building.outline[0]
		var b: Vector2 = building.outline[1]
		var out := (b - a).normalized().orthogonal() * 0.5
		var from := a.lerp(b, 0.45) + out # Off centre: a ray exactly along the joint of two triangles can miss both
		var to := a.lerp(b, 0.45) - out
		var shot := PhysicsRayQueryParameters3D.create(Vector3(from.x, 1.5, from.y), Vector3(to.x, 1.5, to.y), CityBuilder.WORLD_LAYER)
		shot.hit_back_faces = false
		if space.intersect_ray(shot).is_empty():
			open.append("way/%d, wall of %.3f m" % [building.id, a.distance_to(b)])
	equal(open, PackedStringArray(), "walls that let a shot through")
	saved.free()


func test_flyover_pillars_leave_the_lanes_free() -> void:
	var plan := StreetPlan.new()
	for road in city.roads:
		if not road.bridge and not road.tunnel:
			plan.add_road(road)
	for road in city.roads:
		if not road.bridge:
			continue
		var pillars := FlyoverMaker.new(road.line, CityBuilder.ROAD_HEIGHT).pillars(plan)
		check(pillars.size() > 10, "only %d pillars" % pillars.size())
		var longest := 0
		for i in range(1, pillars.size()):
			longest = maxi(longest, pillars[i] - pillars[i - 1])
		check(longest * FlyoverMaker.STEP <= 80.0, "%.0f m without a pillar" % (longest * FlyoverMaker.STEP))


func test_trees_and_lamps_stand_only_where_there_is_room() -> void:
	var plan := StreetPlan.new()
	for road in city.roads:
		if not road.bridge and not road.tunnel:
			plan.add_road(road)
	var planter := StreetPlanter.new(city, OpenSpace.new(city, plan))
	planter.plant(CityBuilder.lawns_of(city), [])
	check(planter.lamps.size() > 1000, "only %d lamps" % planter.lamps.size())
	var boxes := city.buildings.map(func(b: Dictionary) -> Rect2: return StreetPlan.box_of(b.outline))
	var things := planter.lamps + planter.trees
	for n in range(0, things.size(), 7):
		var at: Vector2 = things[n].at
		check(not plan.is_carriageway(at), "something stands in a lane at %s" % at)
		for i in boxes.size():
			if boxes[i].has_point(at) and Geometry2D.is_point_in_polygon(at, city.buildings[i].outline):
				check(false, "something stands inside a building at %s" % at)


func test_the_maidan_is_grass_and_the_market_is_not() -> void:
	var lawns := CityBuilder.lawns_of(city)
	var is_lawn := func(at: Vector2) -> bool: return lawns.any(func(l: PackedVector2Array) -> bool: return Geometry2D.is_point_in_polygon(at, l))
	check(is_lawn.call(Vector2(-300, 200)), "the Maidan")
	check(is_lawn.call(CityBuilder.MINAR + Vector2(20, 0)), "around Shaheed Minar")
	check(not is_lawn.call(Vector2(160, 0)), "New Market")


func test_viewer_opens_on_chowringhee_road() -> void:
	var viewer: Node3D = load("res://dev/city_check.tscn").instantiate()
	tree.root.add_child(viewer)
	await tree.process_frame
	check(viewer.get_node("Overlay").text.begins_with("Chowringhee Road"), "names the street")
	equal(viewer.get_node("Credit").text, "© OpenStreetMap contributors", "map credit")
	viewer.free()


func _summary(root: Node3D) -> Dictionary:
	var result := {}
	for node: CollisionShape3D in root.find_children("*", "CollisionShape3D", true, false):
		var faces: PackedVector3Array = node.shape.get_faces()
		result["%s/%s" % [node.get_parent().get_parent().name, node.name]] = hash(faces)
	for node: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		result["%s/%s" % [node.get_parent().name, node.name]] = node.mesh.get_faces().size()
	for node: MultiMeshInstance3D in root.find_children("*", "MultiMeshInstance3D", true, false):
		result["%s/%s" % [node.get_parent().name, node.name]] = hash(node.multimesh.buffer)
	return result


## Height of the first surface under `point`, looking down from `from`.
func _hit(space: PhysicsDirectSpaceState3D, point: Vector2, from: float) -> float:
	var ray := PhysicsRayQueryParameters3D.create(Vector3(point.x, from, point.y), Vector3(point.x, -5, point.y), CityBuilder.WORLD_LAYER)
	ray.hit_back_faces = false
	var hit := space.intersect_ray(ray)
	return hit.position.y if hit else -INF


func _distance(point: Vector2, line: PackedVector2Array) -> float:
	var best := INF
	for i in line.size() - 1:
		best = minf(best, point.distance_to(Geometry2D.get_closest_point_to_segment(point, line[i], line[i + 1])))
	return best
