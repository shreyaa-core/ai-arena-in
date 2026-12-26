extends TestCase
## What someone sees during a round in the real city: the display, the map, things in
## the streets, the edge of the zone, and the others once one is out.


func test_a_round_on_the_screen() -> void:
	var view := SubViewport.new() # The server gets a world of its own
	view.own_world_3d = true
	tree.root.add_child(view)
	var server := MatchServer.new()
	server.city = load("res://map/kolkata.res")
	server.opponent_count = 3
	server.plays_rounds = true
	view.add_child(load("res://map/kolkata_city.scn").instantiate())
	view.add_child(server)
	equal(await server.open(4872, "127.0.0.1"), OK, "opens")
	var settings := tree.root.get_node("Settings")
	var before: String = settings.match_address
	settings.match_address = "127.0.0.1:4872" # Not saved
	var scene: Node3D = load("res://net/online_match.tscn").instantiate()
	tree.root.add_child(scene)
	var input := PlayerInput.new()
	for i in 240:
		if scene.client.is_in:
			break
		await tree.physics_frame
	scene.client.read_input = func() -> PlayerInput: return input
	await _seconds(0.3)
	var hud: Hud = scene.get_node("Hud")
	var text := func(which: String) -> String: return hud.get_node("%" + which).text
	check(text.call("Round").contains("round starts in") and text.call("Round").contains("1 person"), "waiting: %s" % text.call("Round"))
	check(not scene.get_node("ZoneView").visible, "no zone yet")

	server.rounds.until = server.rounds.now
	await _seconds(0.5)
	for mind: PracticeOpponent in server._minds.values():
		mind.set_physics_process(false)
	check(text.call("Round").begins_with("4 left"), "playing: %s" % text.call("Round"))
	check(text.call("Gun").contains("Pistol") and text.call("Guns") == "", "only a pistol")
	equal(scene.get_node("LootView")._shown.size(), server.loot.items.size(), "everything is shown")
	var wall: Node3D = scene.get_node("ZoneView")
	check(wall.visible and absf(wall.scale.x - 250.0) < 0.1, "the edge is %.0f m wide" % wall.scale.x)
	var me: Fighter = server.fighters[scene.client.id]
	server.loot.add(Loot.Kind.GUN, 2, me.global_position)
	await _seconds(0.3)
	check(text.call("Gun").contains("Shotgun") and text.call("Guns").contains("Pistol") and text.call("Feed").contains("+ Shotgun"), "a gun was found")

	var map: StreetMap = hud.get_node("Map")
	var key := InputEventAction.new()
	key.action = "map"
	key.pressed = true
	hud._unhandled_input(key)
	check(map.is_large and map.size.y > 400.0, "M opens the large map")
	hud._unhandled_input(key)
	check(not map.is_large and map.size.y < 250.0, "and closes it")

	me.place(Transform3D(Basis(), Vector3(server.middle.x, 0.1, server.middle.y + 280.0)))
	await _seconds(0.8)
	check(text.call("Round").contains("Outside"), "outside: %s" % text.call("Round"))
	server.rounds.is_person = func(_fighter: Fighter) -> bool: return true # So that it goes on
	me.health.safe_left = 0.0
	me.lose(500.0, null, Vector3.ZERO)
	await _seconds(0.5)
	check(text.call("Message").contains("You finished 4th"), "out: %s" % text.call("Message"))
	await _seconds(Watcher.AFTER)
	var watcher: Watcher = scene.get_node("Watcher")
	check(watcher.whom != null and scene.rig.target == watcher.whom and map.who == watcher.whom, "watches someone")
	var first := watcher.whom
	watcher.watch_next()
	check(watcher.whom != first, "and someone else after a click")
	for id: int in server.fighters:
		if server.fighters[id] != me and server.rounds.alive().size() > 1:
			server.fighters[id].health.safe_left = 0.0
			server.fighters[id].lose(500.0, null, Vector3.ZERO)
	await _seconds(0.6)
	check(text.call("Results").contains("wins") and text.call("Results").contains("4.  You"), "results: %s" % text.call("Results"))
	server.rounds.until = server.rounds.now
	await _seconds(0.5)
	check(scene.rig.target == scene.me and watcher.whom == null and scene.me.visible, "back to one's own view")
	equal(scene.get_node("LootView")._shown.size(), 0, "nothing lies about")
	server.close()
	settings.match_address = before
	scene.free()
	view.free()


func test_places_in_words() -> void:
	equal([1, 2, 3, 4, 10, 11, 12, 13, 21].map(Hud.ordinal), ["1st", "2nd", "3rd", "4th", "10th", "11th", "12th", "13th", "21st"], "places")


func _seconds(count: float) -> void:
	for i in roundi(count * 60.0):
		await tree.physics_frame
	await tree.process_frame
