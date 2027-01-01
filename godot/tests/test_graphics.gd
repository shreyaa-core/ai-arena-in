extends TestCase
## Day and evening, the lamps that shine, particles, the water tank and street furniture.

const CITY := "res://map/kolkata_city.scn"


func test_day_and_evening() -> void:
	var before := Settings.evening
	var quality := Settings.quality
	var scene := Node3D.new()
	var city: Node3D = load(CITY).instantiate()
	var daylight: Daylight = load("res://map/daylight.tscn").instantiate()
	var camera := Camera3D.new()
	scene.add_child(city)
	scene.add_child(daylight)
	scene.add_child(camera)
	tree.root.add_child(scene)
	camera.make_current()
	var environment: Environment = daylight.get_node("WorldEnvironment").environment
	var lamps: MultiMeshInstance3D = tree.get_first_node_in_group("street_lamps")
	camera.global_position = lamps.global_transform * lamps.multimesh.get_instance_transform(0) * Vector3(0, 2, 0)
	for level: Settings.Quality in Settings.PRESETS:
		for evening: bool in [true, false]:
			Settings.quality = level
			Settings.evening = evening
			Settings.quality_changed.emit(level)
			for i in 3:
				await tree.process_frame
			var lights := daylight.find_children("*", "OmniLight3D", true, false)
			equal(lights.size(), Settings.PRESETS[level].lamps if evening else 0, "lamps that shine")
			if lights:
				check(lights.any(func(l: OmniLight3D) -> bool: return l.light_energy > 1.0), "the nearest lamp shines")
			for pool in tree.get_nodes_in_group("evening_only"):
				equal(pool.visible, evening, "light on the ground")
			check(environment.glow_enabled and environment.adjustment_enabled, "bloom and colour grading")
			check(daylight.sun.light_energy > 0.0, "the sun shines")
	scene.free()
	Settings.evening = before
	Settings.quality = quality


func test_evening_is_remembered() -> void:
	var file := "user://test_evening.cfg"
	for value: bool in [false, true]:
		var settings: Node = load("res://core/settings.gd").new()
		tree.root.add_child(settings)
		settings.load_from(file)
		settings.set_evening(value)
		settings.free()
		var again: Node = load("res://core/settings.gd").new()
		tree.root.add_child(again)
		again.load_from(file)
		equal(again.evening, value, "evening after restart")
		again.free()
	DirAccess.remove_absolute(file)


func test_tank_and_street_furniture() -> void:
	var city: Node3D = load(CITY).instantiate()
	tree.root.add_child(city)
	for i in 2:
		await tree.physics_frame
	var space := city.get_world_3d().direct_space_state
	var corner := TankMaker.OUTLINE.position
	check(absf(_height(space, corner + Vector2(0.5, 20)) - 0.0) < 0.1, "stone edge at ground level")
	check(absf(_height(space, corner + Vector2(12, 20)) - TankMaker.FLOOR) < 0.02, "solid tank floor")
	check(TankMaker.LEVEL > TankMaker.FLOOR and TankMaker.LEVEL < 0.0, "water between floor and edge")

	var map: CityMap = load("res://map/kolkata.res")
	var count := 0
	var in_the_way: PackedStringArray = []
	for node: MultiMeshInstance3D in city.find_children("*", "MultiMeshInstance3D", true, false):
		if not node.name.begins_with("Props_"):
			continue
		var numbers := node.multimesh.get_buffer() # Without a screen, only this has the places
		var each := numbers.size() / node.multimesh.instance_count
		for i in node.multimesh.instance_count:
			count += 1
			var at := node.global_transform * Vector3(numbers[i * each + 3], numbers[i * each + 7], numbers[i * each + 11])
			var flat := Vector2(at.x, at.z)
			if TankMaker.OUTLINE.has_point(flat):
				in_the_way.append("in the tank at %s" % flat)
			if _height(space, flat) > 3.5:
				in_the_way.append("under something at %s" % flat)
			if i % 4 == 0: # A sample, as every road is looked at
				for road in map.roads:
					if not road.tunnel and not road.bridge and not road.kind in StreetPlan.FOOT_KINDS and _distance(flat, road.line) < StreetPlan.carriageway_width(road) / 2.0:
						in_the_way.append("on a %s at %s" % [road.kind, flat])
	check(count > 2000, "%d pieces of street furniture" % count)
	equal(in_the_way, PackedStringArray(), "street furniture")
	city.free()


func test_particles_are_used_again() -> void:
	var bursts := Bursts.new()
	tree.root.add_child(bursts)
	var systems := bursts.get_child_count()
	for i in 40:
		bursts.throw(Bursts.Kind.SPARKS, Vector3.ZERO, Vector3.UP)
		bursts.throw(Bursts.Kind.CHIPS, Vector3.ZERO, Vector3.RIGHT)
	equal(bursts.get_child_count(), systems, "particle systems")
	bursts.free()


func _distance(point: Vector2, line: PackedVector2Array) -> float:
	var nearest := INF
	for i in line.size() - 1:
		nearest = minf(nearest, point.distance_to(Geometry2D.get_closest_point_to_segment(point, line[i], line[i + 1])))
	return nearest


func _height(space: PhysicsDirectSpaceState3D, at: Vector2) -> float:
	var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(at.x, 30, at.y), Vector3(at.x, -5, at.y)))
	return hit.position.y if hit else -99.0
