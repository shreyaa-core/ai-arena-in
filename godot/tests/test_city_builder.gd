extends TestCase
## The builder on small made-up streets and buildings, where the answer is known.

const SQUARE: PackedVector2Array = [Vector2(20, 20), Vector2(40, 20), Vector2(40, 40), Vector2(20, 40)]


func test_ground_is_divided_without_gaps_or_overlaps() -> void:
	var plan := StreetPlan.new()
	plan.add_road(_road([Vector2(-50, 90), Vector2(250, 110)], "primary"))
	plan.add_road(_road([Vector2(60, -20), Vector2(70, 220)], "residential"))
	plan.add_road(_road([Vector2(120, 30), Vector2(170, 30), Vector2(170, 70), Vector2(120, 70), Vector2(120, 30)], "service")) # A loop
	plan.add_road(_road([Vector2(20, 150), Vector2(40, 170)], "footway"))
	var parts := plan.divide(Rect2(0, 0, 200, 200))
	var rng := RandomNumberGenerator.new()
	rng.seed = 1
	for i in 3000:
		var point := Vector2(rng.randf_range(0, 200), rng.randf_range(0, 200))
		var covered := 0
		var on_edge := false
		for kind: String in parts:
			for shape: PackedVector2Array in parts[kind]:
				covered += int(Geometry2D.is_point_in_polygon(point, shape))
				for j in shape.size():
					on_edge = on_edge or point.distance_to(Geometry2D.get_closest_point_to_segment(point, shape[j - 1], shape[j])) < 0.001
		if covered != 1 and not on_edge:
			check(false, "%s is covered %d times" % [point, covered])
	check(_within(parts.road, Vector2(100, 100)), "road on the centre line")
	check(_within(parts.pavement, Vector2(100, 107)), "pavement beside the road")
	check(_within(parts.ground, Vector2(145, 50)), "open ground inside the loop")
	check(_within(parts.pavement, Vector2(30, 160)), "footway")


func test_mapped_sizes_are_kept_and_guesses_repeat() -> void:
	equal(BuildingMaker.height_of(_building(1, 23.0, 0)), 23.0, "mapped height")
	equal(BuildingMaker.floors_of(_building(1, 0.0, 9)), 9, "mapped floors")
	var heights := {}
	for id in 40:
		var guess := BuildingMaker.height_of(_building(id, 0.0, 0))
		equal(BuildingMaker.height_of(_building(id, 0.0, 0)), guess, "same guess twice")
		check(guess >= 3.0 and guess <= 25.0, "a believable guess: %s" % guess)
		heights[guess] = true
	check(heights.size() > 1, "guesses differ between buildings")


func test_walls_and_roof_face_outwards() -> void:
	var part := MeshPart.new()
	BuildingMaker.add(part, _building(1, 10.0, 0), Vector2.ZERO)
	var faces := part.faces()
	var walls := 0
	var roofs := 0
	for i in range(0, faces.size(), 3):
		var middle := (faces[i] + faces[i + 1] + faces[i + 2]) / 3.0
		if middle.y > 10.01: # Parapet and roof top, seen from all sides
			continue
		check(_front(faces, i).dot(middle - Vector3(30, 5, 30)) > 0.0, "triangle %d faces inwards" % (i / 3))
		walls += int(middle.y < 9.9)
		roofs += int(middle.y > 9.9)
	equal(walls, 4 * 2 * 2, "wall triangles: street front and floors above on each side")
	equal(roofs, 2, "roof triangles")


func test_awnings_do_not_stop_anything() -> void:
	var part := MeshPart.new()
	part.box(Vector3.ZERO, Vector3.ONE, Vector2.DOWN, Color.WHITE)
	var solid := part.faces().size()
	part.solid = false
	part.box(Vector3.ZERO, Vector3.ONE, Vector2.DOWN, Color.WHITE)
	equal(part.faces().size(), solid, "collision points")
	var mesh := ArrayMesh.new()
	part.add_to(mesh, null)
	equal(mesh.get_faces().size(), solid * 2, "drawn points")


func test_kerbs_face_the_road() -> void:
	var city := CityMap.new()
	city.bounds = Rect2(10, 10, 100, 100)
	city.roads.append(_road([Vector2(-50, 100), Vector2(250, 100)], "primary"))
	var builder := CityBuilder.new()
	var root := builder.build(city)
	check(builder.unfilled < 0.5, "ground left unfilled: %s" % builder.unfilled)
	var kerbs := 0
	for node: CollisionShape3D in root.find_children("*", "CollisionShape3D", true, false):
		var centre: Vector3 = node.get_parent().get_parent().position
		var faces: PackedVector3Array = node.shape.get_faces()
		for i in range(0, faces.size(), 3):
			var front := _front(faces, i)
			if absf(front.y) > 0.5:
				check(front.y > 0.0, "ground faces down")
				continue
			if maxf(faces[i].y, maxf(faces[i + 1].y, faces[i + 2].y)) > 0.01:
				continue # Lamp post or tree trunk
			kerbs += 1
			var z := centre.z + faces[i].z
			check(front.z * (100.0 - z) > 0.0, "kerb at z %.1f faces away from the road" % z)
	check(kerbs >= 4, "kerbs on both sides, got %d triangles" % kerbs)
	root.free()


func test_flyover_climbs_gently_from_the_street() -> void:
	var flyover := FlyoverMaker.new([Vector2(0, 0), Vector2(0, 700)], CityBuilder.ROAD_HEIGHT)
	var last := 700 / 6
	equal(flyover.height_at(0), CityBuilder.ROAD_HEIGHT, "start")
	check(absf(flyover.height_at(last / 2) - FlyoverMaker.DECK_METRES) < 0.01, "deck height")
	for i in last:
		var slope := absf(flyover.height_at(i + 1) - flyover.height_at(i)) / FlyoverMaker.STEP
		check(slope < 0.08, "slope of %.0f%% at step %d" % [slope * 100.0, i])


func test_lawns_are_cut_from_open_ground_only() -> void:
	var plan := StreetPlan.new()
	plan.add_road(_road([Vector2(-50, 100), Vector2(250, 100)], "primary"))
	var lawns: Array[PackedVector2Array] = [PackedVector2Array([Vector2(50, 50), Vector2(150, 50), Vector2(150, 150), Vector2(50, 150)])]
	var parts := plan.divide(Rect2(0, 0, 200, 200), lawns)
	check(_within(parts.grass, Vector2(100, 60)), "lawn is grass")
	check(not _within(parts.ground, Vector2(100, 60)), "lawn is not bare earth too")
	check(_within(parts.road, Vector2(100, 100)), "the road through it stays a road")
	check(_within(parts.ground, Vector2(20, 20)), "outside stays bare")


func test_surfaces_are_told_apart_and_repeat_without_seams() -> void:
	for layer in Surface.GRASS + 1:
		equal(Surface.layer_of(Surface.tint(Color.RED, layer)), layer, "picture number")
	equal(Surface.layer_of(Color.WHITE), Surface.CONCRETE, "plain colours")
	for layer: int in Surface.METRES:
		equal(fmod(CityBuilder.BLOCK, Surface.METRES[layer]), 0.0, "repeats of picture %d that do not fit a block" % layer)
	var pictures: TextureLayered = CityBuilder.CITY_MATERIAL.get_shader_parameter("pictures")
	check(pictures.get_layers() > Surface.GRASS, "only %d pictures" % pictures.get_layers())
	check(pictures.has_mipmaps(), "pictures shimmer in the distance without mipmaps")


func test_trees_are_one_unit_tall_and_cheap_far_away() -> void:
	for species: TreeMaker.Species in TreeMaker.Species.values():
		var name: String = TreeMaker.Species.keys()[species]
		var near := TreeMaker.mesh(species, true)
		var far := TreeMaker.mesh(species, false)
		for mesh: ArrayMesh in [near, far]:
			check(absf(mesh.get_aabb().end.y - 1.0) < 0.16, "%s is %.2f tall" % [name, mesh.get_aabb().end.y])
			check(mesh.get_aabb().position.y < 0.0, "%s hovers" % name)
		check(near.get_faces().size() / 3 < 1500, "%s: %d triangles near" % [name, near.get_faces().size() / 3])
		check(far.get_faces().size() / 3 < 220, "%s: %d triangles far" % [name, far.get_faces().size() / 3])


## The direction a triangle is seen from.
func _front(faces: PackedVector3Array, i: int) -> Vector3:
	return -(faces[i + 1] - faces[i]).cross(faces[i + 2] - faces[i]).normalized()


func _within(shapes: Array, point: Vector2) -> bool:
	return shapes.any(func(shape: PackedVector2Array) -> bool: return Geometry2D.is_point_in_polygon(point, shape))


func _road(line: PackedVector2Array, kind: String) -> Dictionary:
	return {"id": 1, "name": "", "kind": kind, "width": 0.0, "lanes": 0, "oneway": false, "bridge": false, "tunnel": false, "layer": 0, "line": line}


func _building(id: int, height: float, levels: int) -> Dictionary:
	return {"id": id, "name": "", "kind": "yes", "height": height, "levels": levels, "outline": SQUARE}
