extends TestCase
## The importer on small made-up files, where every right answer is known.

const LON := 88.35064
const LAT := 22.5596


func test_distances_match_the_real_globe() -> void:
	var importer := GeoJsonImporter.new()
	importer.run({}, LON, LAT)
	equal(importer.project(LON, LAT), Vector2.ZERO, "origin")
	# True distances by Vincenty's formula, worked out separately
	for known: Array in [[88.33868, 22.54524, 2010.49], [88.37010, 22.58055, 3063.92], [88.37010, 22.54524, 2556.39]]:
		var metres := importer.project(known[0], known[1]).length()
		check(absf(metres - known[2]) < 0.5, "expected %.2f m, got %.2f m" % [known[2], metres])
	check(importer.project(LON + 0.001, LAT).x > 0.0, "east is +x")
	check(importer.project(LON, LAT + 0.001).y < 0.0, "north is -y")


func test_buildings_keep_known_heights_and_leave_the_rest_unknown() -> void:
	var city := _import([
		_square(1, {"building": "yes", "height": "12.5 m", "name": "ক", "name:en": "A"}),
		_square(2, {"building": "hotel", "building:levels": "7", "name": "B"}),
		_square(3, {"building": "yes", "height": "tall", "building:levels": "0"}),
	])
	equal(city.buildings.map(func(b: Dictionary) -> float: return b.height), [12.5, 0.0, 0.0], "heights")
	equal(city.buildings.map(func(b: Dictionary) -> int: return b.levels), [0, 7, 0], "floors")
	equal(city.buildings.map(func(b: Dictionary) -> String: return b.name), ["A", "B", ""], "names")
	equal(city.buildings[1].kind, "hotel", "kind")
	equal(city.buildings[0].id, 1, "id")


func test_outlines_are_open_and_all_run_the_same_way() -> void:
	var clockwise := _square(1, {"building": "yes"})
	var other := _square(2, {"building": "yes"})
	other.geometry.coordinates[0].reverse()
	for building in _import([clockwise, other]).buildings:
		equal(building.outline.size(), 4, "corners")
		check(not Geometry2D.is_polygon_clockwise(building.outline), "direction")


func test_only_bridges_and_tunnels_leave_the_ground() -> void:
	var city := _import([
		_road(1, {"highway": "primary", "layer": "1", "bridge": "yes", "oneway": "yes", "lanes": "4", "width": "10"}),
		_road(2, {"highway": "service", "layer": "-1", "tunnel": "yes"}),
		_road(3, {"highway": "service", "tunnel": "building_passage"}),
		_road(4, {"highway": "residential", "layer": "1"}),
	])
	equal(city.roads.map(func(r: Dictionary) -> int: return r.layer), [1, -1, 0, 1], "layers")
	equal(city.roads.map(func(r: Dictionary) -> bool: return r.bridge), [true, false, false, false], "bridges")
	equal(city.roads.map(func(r: Dictionary) -> bool: return r.tunnel), [false, true, false, false], "tunnels")
	equal([city.roads[0].oneway, city.roads[0].lanes, city.roads[0].width], [true, 4, 10.0], "primary road")


func test_areas_and_drains_are_sorted_by_kind() -> void:
	var city := _import([
		_square(1, {"leisure": "park", "landuse": "grass"}),
		_square(2, {"landuse": "residential"}),
		_square(3, {"highway": "pedestrian"}),
		_road(4, {"waterway": "drain"}),
	])
	equal(city.areas.map(func(a: Dictionary) -> String: return a.kind), ["park", "residential", "plaza"], "areas")
	equal(city.waterways.size(), 1, "drains")


func test_unusable_features_are_reported_not_lost() -> void:
	var importer := GeoJsonImporter.new()
	var holed := _square(1, {"building": "yes"})
	holed.geometry.coordinates.append(holed.geometry.coordinates[0])
	var flat := _square(2, {"building": "yes"})
	flat.geometry.coordinates = [[[LON, LAT], [LON + 0.001, LAT], [LON, LAT]]]
	var features := [holed, flat, _square(3, {"natural": "water"}), _road(4, {"railway": "tram"}),
		{"id": "node/5", "properties": {}, "geometry": {"type": "Point", "coordinates": [LON, LAT]}}]
	var city := importer.run({"features": features}, LON, LAT)
	equal(city.feature_count(), 0, "imported")
	equal(importer.skipped.size(), 5, "reported")
	check(importer.skipped[0].begins_with("way/1: "), "says which one: %s" % importer.skipped[0])


func _import(features: Array) -> CityMap:
	return GeoJsonImporter.new().run({"features": features}, LON, LAT)


func _square(id: int, tags: Dictionary) -> Dictionary:
	var d := 0.0002
	return {"id": "way/%d" % id, "properties": tags, "geometry": {"type": "Polygon", "coordinates": [
		[[LON, LAT], [LON + d, LAT], [LON + d, LAT + d], [LON, LAT + d], [LON, LAT]],
	]}}


func _road(id: int, tags: Dictionary) -> Dictionary:
	return {"id": "way/%d" % id, "properties": tags,
		"geometry": {"type": "LineString", "coordinates": [[LON, LAT], [LON + 0.001, LAT]]}}
