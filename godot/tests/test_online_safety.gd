extends OnlineCase
## What the server does not let anyone do, and what it survives.

const PORT := 4977


func test_the_server_has_the_last_word() -> void:
	await _open(PORT + 4)
	var a := await _join("Asha", 0.1)
	_put(a, Vector3(0, 0.05, 0), 0.0)
	await _seconds(0.4)
	a.me.global_position.x += 12.0 # A changed game moves itself
	await _seconds(0.5)
	check(absf(a.me.global_position.x) < 0.1, "put back to %.1f" % a.me.global_position.x)
	a.me.arsenal.loaded[0] = 9999
	a.me.health.health = 9999.0
	await _seconds(0.4)
	equal([a.me.arsenal.loaded[0], a.me.health.health], [30, 100.0], "and cannot give itself rounds or health")

	# Sends four times as many orders as time allows
	a.client.set_physics_process(false)
	var start := _on_server(a).global_position
	var number := a.client._number
	var run := PlayerInput.new()
	run.move = Vector2(0, -1)
	for i in 60:
		var orders: Array[Wire.Order] = []
		for k in 4:
			number += 1
			var order := Wire.Order.new()
			order.number = number
			order.input = run
			orders.append(order)
		a.client._line.set_target_peer(1)
		a.client._line.put_packet(Wire.inputs(orders))
		a.client._line.poll()
		await tree.physics_frame
	var fair := Player.RUN * 60.0 / 60.0 + Player.RUN * MatchServer.PATIENCE / 60.0
	var went := start.distance_to(_on_server(a).global_position)
	check(went > 3.0 and went < fair + 0.6, "went %.1f m in a second, %.1f is fair" % [went, fair])
	_close()


func test_catches_up_after_a_freeze() -> void:
	await _open(PORT + 7)
	var a := await _join("Asha")
	a.input.move = Vector2(0, -1)
	await _seconds(0.3)
	a.client.set_physics_process(false) # The game freezes for most of a second
	await _seconds(0.7)
	for i in 16: # and then hurries, as Godot does
		a.client._physics_process(1.0 / 60.0)
	a.client.set_physics_process(true)
	await _seconds(0.5)
	var person: MatchServer.Person = server.people.values()[0]
	check(person.queue.size() <= 4, "%d orders still wait, which is a lasting delay" % person.queue.size())
	a.input = PlayerInput.new()
	await _seconds(0.5)
	check(a.me.global_position.distance_to(_on_server(a).global_position) < 0.05, "the same place again")
	_close()


func test_nonsense_and_strangers() -> void:
	await _open(PORT + 5)
	var a := await _join("Asha")
	var chance := RandomNumberGenerator.new()
	chance.seed = 1
	for i in 300:
		var bytes: PackedByteArray = []
		for k in chance.randi_range(0, 60):
			bytes.append(chance.randi() & 255)
		if bytes and i % 2:
			bytes[0] = 1 + i % 3
		a.client._line.set_target_peer(1)
		a.client._line.put_packet(bytes)
	await _seconds(0.5)
	check(server.fighters.size() == 1, "one fighter, whatever arrives")
	check(_on_server(a).global_position.is_finite(), "who still is somewhere")

	var old := await _join("Old", 0.0, 77)
	check(not old.client.is_in and old.why_ended.contains("version"), "another version is told so: %s" % old.why_ended)
	var strange := await _join("  \u0007Very long name that goes on and on ")
	equal(_on_server(strange).title, "Very long name t", "names are cleaned")
	_close()


func test_ten_at_most_and_opponents_make_room() -> void:
	await _open(PORT + 6, false, 9)
	equal(server.fighters.size(), 9, "practice opponents")
	var games: Array[Game] = []
	for i in 3:
		games.append(await _join("P%d" % i))
	equal([server.fighters.size(), server.person_count()], [10, 3], "opponents leave for people")
	equal(games[2].client.fighters.size(), 10, "all are seen")
	games[0].client.leave()
	await _seconds(0.4)
	equal([server.fighters.size(), server.person_count()], [10, 2], "and return when people leave")
	server.opponent_count = 0
	for i in 8:
		games.append(await _join("Q%d" % i))
	equal(server.person_count(), 10, "ten people")
	var eleventh := await _join("Late")
	check(not eleventh.client.is_in and eleventh.why_ended.contains("full"), "the eleventh is told: %s" % eleventh.why_ended)
	_close()
