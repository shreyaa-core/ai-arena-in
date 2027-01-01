extends TestCase
## The menu, the graphics test and the walk through the city open and do their job.


func test_menu_offers_every_quality_level() -> void:
	var menu: Control = load("res://ui/main_menu.tscn").instantiate()
	tree.root.add_child(menu)
	var options: OptionButton = menu.get_node("%Quality")
	equal(options.item_count, 3, "quality choices")
	equal(options.get_selected_id(), tree.root.get_node("Settings").quality, "selected quality")
	var people: OptionButton = menu.get_node("%Character")
	equal(people.item_count, Character.PEOPLE.size(), "characters")
	equal(people.get_item_text(people.selected), Character.PEOPLE[_chosen()].label, "selected character")
	equal(menu.get_node("%LookSpeed").value, tree.root.get_node("Settings").look_speed, "mouse speed")
	menu.free()


func test_graphics_test_builds_a_city_sized_load() -> void:
	var scene: Node3D = load("res://dev/render_check.tscn").instantiate()
	tree.root.add_child(scene)
	var blocks := 0
	for child in scene.get_children():
		if child is MultiMeshInstance3D:
			blocks += child.multimesh.instance_count
	equal(blocks, 68 * 68, "blocks")
	await tree.process_frame
	check(scene.get_node("Overlay").text.contains("FPS"), "overlay shows the frame rate")
	scene.free()


func test_walking_through_the_real_city() -> void:
	var scene: Node3D = load("res://dev/walk_check.tscn").instantiate()
	tree.root.add_child(scene)
	var player: Player = scene.get_node("Player")
	player.listens_to_keys = false
	await tree.physics_frame
	await tree.physics_frame
	equal(player.character.person, _chosen(), "character")
	check(scene.get_node("Overlay").text.contains("Chowringhee"), "overlay names the street")

	var chance := RandomNumberGenerator.new()
	chance.seed = 5
	for place: String in scene.PLACES:
		scene.go_to(place)
		var input := PlayerInput.new()
		input.move = Vector2(0, -1)
		input.sprint = true
		var walked := 0.0
		for second in 40: # Runs about, turning now and then, also into walls, kerbs and lamp posts
			input.yaw += chance.randf_range(-1.2, 1.2)
			input.jump = chance.randf() < 0.3
			var from := player.position
			for i in 60:
				player.step(input, 1.0 / 60.0)
			walked += from.distance_to(player.position)
			check(player.position.y > -0.15, "%s: fell through the ground at %s" % [place, player.position])
		check(walked > 120.0, "%s: got only %.0f m in 40 seconds" % [place, walked])
	scene.free()


func _in_a_building(city: CityMap, place: Vector3) -> bool:
	var point := Vector2(place.x, place.z)
	return city.buildings.any(func(building: Dictionary) -> bool:
		return building.outline[0].distance_to(point) < 200.0 and Geometry2D.is_point_in_polygon(point, building.outline))


func _chosen() -> String:
	var saved: String = tree.root.get_node("Settings").character
	return saved if Character.PEOPLE.has(saved) else Character.DEFAULT


func test_fight_against_ten_in_the_real_city() -> void:
	var scene: Node3D = load("res://dev/combat_check.tscn").instantiate()
	tree.root.add_child(scene)
	scene.me.listens_to_keys = false
	for i in 4:
		await tree.physics_frame
	for number in [4, 5, 6, 7, 8]:
		scene._add_opponent(number)
	equal(scene.skirmish.fighters.size(), 10, "fighters")
	for fighter: Fighter in scene.opponents:
		check(absf(fighter.position.y) < 0.3, "%s appeared at %s, not on a street" % [fighter.title, fighter.position])
	var out := [0]
	scene.skirmish.eliminated.connect(func(_victim: Fighter, _by: Fighter) -> void: out[0] += 1)
	var minds := scene.find_children("*", "PracticeOpponent", false, false)
	for mind: PracticeOpponent in minds:
		mind.set_physics_process(false)
	for i in 60 * 90:
		for mind: PracticeOpponent in minds:
			mind._physics_process(1.0 / 60.0)
		scene.skirmish._physics_process(1.0 / 60.0)
		if i % 15 == 0:
			await tree.process_frame
		if out[0] >= 3 and i > 60 * 30:
			break
	check(out[0] >= 3, "only %d eliminations in 90 seconds" % out[0])
	for fighter: Fighter in scene.skirmish.fighters:
		check(fighter.position.y > -0.3, "%s fell through the ground at %s" % [fighter.title, fighter.position])
	check(scene.get_node("Hud").get_node("%Ammunition").text.contains("/"), "the screen shows the rounds left")
	scene.free()


func test_driving_through_the_real_city() -> void:
	var scene: Node3D = load("res://dev/drive_check.tscn").instantiate()
	tree.root.add_child(scene)
	var me: Fighter = scene.me
	me.listens_to_keys = false
	for i in 4:
		await tree.physics_frame
	var garage: Garage = scene.garage
	equal(garage.cars.size(), 16, "parked cars")
	var nearest := INF
	for car in garage.cars:
		car.set_physics_process(false)
		nearest = minf(nearest, car.global_position.distance_to(me.global_position))
		var before := car.global_position
		for i in 90:
			car.step(1.0 / 60.0)
		check(car.is_resting(), "a parked car rests, but moves at %.2f m/s" % car.velocity.length())
		check(before.distance_to(car.global_position) < 0.1, "parked in something: moved %.2f m from %s" % [before.distance_to(car.global_position), before])
	check(nearest < 35.0, "the nearest car is %.0f m away" % nearest)

	var chance := RandomNumberGenerator.new()
	chance.seed = 3
	for number in 4:
		var car := garage.cars[number]
		me.get_in(car)
		var input := PlayerInput.new()
		var driven := 0.0
		for second in 30: # Drives about badly: into walls, over pavements, backing out again
			input.move = Vector2(chance.randf_range(-1, 1), -1.0 if chance.randf() < 0.75 else 1.0)
			input.jump = chance.randf() < 0.1
			car.strength = car.model.strength
			me.health.restore()
			for i in 60:
				var was := car.global_position
				me.step(input, 1.0 / 60.0) # Steps the car too
				driven += was.distance_to(car.global_position)
				if was.distance_to(car.global_position) > 1.2:
					check(false, "jumped %.1f m at %s" % [was.distance_to(car.global_position), was])
			var in_tank := TankMaker.OUTLINE.has_point(Vector2(car.global_position.x, car.global_position.z))
			check(car.global_position.y > (TankMaker.FLOOR if in_tank else 0.0) - 0.3 and car.global_position.y < 6.5, "%s left the ground at %s" % [car.model.label, car.global_position])
			check(not _in_a_building(scene.city, car.global_position), "%s is inside a building at %s" % [car.model.label, car.global_position])
		check(driven > 60.0, "%s got only %.0f m in 30 seconds" % [car.model.label, driven])
		garage.let_out(me)
		check(me.global_position.y > TankMaker.FLOOR - 0.1, "got out below the ground at %s" % me.global_position)
	scene.free()


func test_joining_a_match_in_the_real_city() -> void:
	var view := SubViewport.new() # The server gets a world of its own
	view.own_world_3d = true
	tree.root.add_child(view)
	var server := MatchServer.new()
	server.city = load("res://map/kolkata.res")
	server.opponent_count = 3
	view.add_child(load("res://map/kolkata_city.scn").instantiate())
	view.add_child(server)
	equal(await server.open(4870, "127.0.0.1"), OK, "opens")
	var settings := tree.root.get_node("Settings")
	var before: String = settings.match_address
	settings.match_address = "127.0.0.1:4870" # Not saved
	var scene: Node3D = load("res://net/online_match.tscn").instantiate()
	tree.root.add_child(scene)
	check(scene.get_node("Notice").text.begins_with("Joining"), "says what it is doing")
	for i in 240:
		if scene.client.is_in:
			break
		await tree.physics_frame
	for i in 90:
		await tree.physics_frame
	check(scene.client.is_in, "is in")
	equal([scene.client.fighters.size(), scene.get_node("Garage").cars.size()], [4, 10], "fighters and cars")
	var there: Fighter = server.fighters[scene.client.id]
	check(there.global_position.distance_to(scene.me.global_position) < 0.05, "the same place on both sides")
	check(scene.get_node("Overlay").text.contains("4 in the match"), "the screen says how many there are")
	server.close()
	for i in 30:
		await tree.physics_frame
	check(scene.get_node("Notice").text.contains("lost"), "says when the connection is lost")
	settings.match_address = before
	scene.free()
	view.free()
