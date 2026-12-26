extends TestCase
## The imported district itself: complete, usable, and laid out like the real one.

const Importer := preload("res://map/import_city.gd")

var city: CityMap = load("res://map/kolkata.res")


func test_is_up_to_date_with_the_map_file() -> void:
	var source := ProjectSettings.globalize_path(Importer.SOURCE).simplify_path()
	equal(city.source_md5, FileAccess.get_md5(source), "run map/import_city.gd again; fingerprint")
	var geojson: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(source))
	equal(city.feature_count(), geojson.features.size(), "features")


func test_every_shape_can_be_built() -> void:
	for list: Array[Dictionary] in [city.buildings, city.areas]:
		for entry in list:
			if Geometry2D.triangulate_polygon(entry.outline).is_empty() or Geometry2D.is_polygon_clockwise(entry.outline):
				check(false, "way/%d has a bad outline" % entry.id)
	for road in city.roads:
		if road.line.size() < 2:
			check(false, "way/%d has no length" % road.id)


func test_streets_are_where_they_should_be() -> void:
	# Checked against the street map of Kolkata
	check(_middle("Park Street").y > 400.0, "Park Street is in the south: %s" % _middle("Park Street"))
	check(_middle("Lenin Sarani").y < -300.0, "Lenin Sarani is in the north: %s" % _middle("Lenin Sarani"))
	var chowringhee := _nearest("Chowringhee Road", Vector2.ZERO)
	check(chowringhee < 15.0, "Chowringhee Road passes the origin, %.0f m away" % chowringhee)
	check(_middle("Rafi Ahmad Kidwai Road").x > 400.0, "Rafi Ahmad Kidwai Road is in the east")


func test_the_only_bridge_is_the_park_street_flyover() -> void:
	var bridges := city.roads.filter(func(r: Dictionary) -> bool: return r.bridge)
	equal(bridges.map(func(r: Dictionary) -> String: return r.name), ["Park Street Flyover", "Park Street Flyover"], "bridges, one each way")


func test_viewer_opens_and_names_what_is_there() -> void:
	var viewer: Node2D = load("res://dev/map_check.tscn").instantiate()
	tree.root.add_child(viewer)
	await tree.process_frame
	check(viewer.describe(_point_on("Park Street")).begins_with("Park Street"), "finds Park Street")
	equal(viewer.get_node("Screen/Credit").text, "© OpenStreetMap contributors", "map credit")
	viewer.free()


func _pieces(street: String) -> Array[Dictionary]:
	return city.roads.filter(func(r: Dictionary) -> bool: return r.name == street)


func _middle(street: String) -> Vector2:
	var sum := Vector2.ZERO
	var count := 0
	for road in _pieces(street):
		for point: Vector2 in road.line:
			sum += point
			count += 1
	return sum / maxi(count, 1)


func _nearest(street: String, to: Vector2) -> float:
	var best := INF
	for road in _pieces(street):
		for i in road.line.size() - 1:
			best = minf(best, to.distance_to(Geometry2D.get_closest_point_to_segment(to, road.line[i], road.line[i + 1])))
	return best


func _point_on(street: String) -> Vector2:
	var road := _pieces(street)[0]
	return road.line[0].lerp(road.line[1], 0.5)
