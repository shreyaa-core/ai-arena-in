extends OnlineCase
## Playing together: moving, shooting, coming back and driving.

const PORT := 4977


func test_moving_is_the_same_on_both_sides() -> void:
	await _open(PORT)
	var a := await _join("Asha")
	var b := await _join("Bela")
	equal(server.person_count(), 2, "people")
	equal([a.client.fighters.size(), b.client.fighters.size()], [2, 2], "each sees both")
	a.input.move = Vector2(0, -1)
	a.input.sprint = true
	await _seconds(0.7)
	a.input.jump = true
	await _seconds(0.3)
	a.input.jump = false
	a.input.yaw = 1.0
	await _seconds(0.7)
	a.input = PlayerInput.new()
	await _seconds(0.6)
	var there := _on_server(a)
	check(a.me.global_position.distance_to(there.global_position) < 0.03, "%.3f m apart" % a.me.global_position.distance_to(there.global_position))
	equal(a.client.corrections, 0, "corrections, with nothing in the way")
	var seen: Fighter = b.client.fighters[a.client.id]
	check(seen.global_position.distance_to(there.global_position) < 0.03, "the other person sees me there too")
	equal([seen.title, seen.person], ["Asha", "leo"], "name and looks")
	a.client.leave()
	await _seconds(0.4)
	equal([server.fighters.size(), b.client.fighters.size()], [1, 1], "gone after leaving")
	_close()


func test_shots_count_where_the_shooter_saw_the_target() -> void:
	await _open(PORT + 1, true)
	var a := await _join("Asha", 0.2) # A slow connection
	var b := await _join("Bela")
	equal(server.garage.cars.size(), 1, "a car is around too")
	_put(a, Vector3(0, 0.05, 0), 0.0)
	_put(b, Vector3(-6, 0.05, -18), 0.0)
	_on_server(b).health.safe_left = 0.0
	await _seconds(0.7)
	var seen: Fighter = a.client.fighters[b.client.id]
	b.input.move = Vector2(1, 0) # Runs across the line of fire
	var struck := [0]
	a.me.struck.connect(func(_who: Fighter, _amount: float, _head: bool) -> void: struck[0] += 1)
	a.input.aim = true
	var apart := 0.0
	for i in 110: # Follows what is on the screen, without aiming ahead
		_aim(a, seen.global_position + Vector3.UP * 1.15)
		a.input.fire = i > 40 and i % 12 < 3
		apart = maxf(apart, seen.global_position.distance_to(_on_server(b).global_position))
		await tree.physics_frame
	a.input.fire = false
	await _seconds(0.5)
	check(apart > 0.8, "on a slow connection the target is really %.1f m further" % apart)
	check(struck[0] >= 3, "%d hits on a running target" % struck[0])
	check(_on_server(b).health.health < 100.0, "the server takes the health")
	check(absf(b.me.health.health - _on_server(b).health.health) < 0.01, "and tells the victim")
	equal(a.me.arsenal.state().slice(4), _on_server(a).arsenal.state().slice(4), "both count the same rounds")
	_close()


func test_eliminated_and_back() -> void:
	await _open(PORT + 2)
	var a := await _join("Asha")
	var b := await _join("Bela")
	var told: Array[String] = []
	for game: Game in [a, b]:
		game.client.skirmish.eliminated.connect(func(victim: Fighter, by: Fighter) -> void:
			told.append("%s>%s" % [by.title if by else "-", victim.title]))
	var victim := _on_server(b)
	victim.health.safe_left = 0.0
	victim.lose(500.0, _on_server(a), Vector3.ZERO)
	await _seconds(0.4)
	equal(told, ["Asha>Bela", "Asha>Bela"], "both games hear of it")
	check(not b.me.health.alive(), "out")
	equal(a.client.skirmish.eliminations[a.me], 1, "the score")
	var c := await _join("Chand") # Someone who comes later
	equal(c.client.skirmish.eliminations[c.client.fighters[a.client.id]], 1, "the score, told later")
	check(not c.client.fighters[b.client.id].health.alive(), "and who is out")
	var place := b.me.global_position
	b.input.move = Vector2(0, -1)
	await _seconds(0.4)
	check(place.distance_to(b.me.global_position) < 0.1, "cannot walk while out")
	b.input = PlayerInput.new()
	server.skirmish._waiting[victim] = 0.05
	await _seconds(0.4)
	check(b.me.health.alive() and a.client.fighters[b.client.id].health.alive(), "back in both games")
	check(b.me.global_position.distance_to(victim.global_position) < 0.05, "at the same place")
	_close()


func test_driving_together() -> void:
	await _open(PORT + 3, true)
	var a := await _join("Asha", 0.1)
	var b := await _join("Bela")
	equal(a.client.garage.cars.size(), 1, "the parked car")
	_put(a, server.garage.cars[0].global_position + Vector3(1.9, 0.05, 0), 0.0)
	await _seconds(0.3)
	a.input.interact = true
	await _seconds(0.4)
	a.input.interact = false
	equal(a.me.car, a.client.garage.cars[0], "sits in it")
	var seen: Fighter = b.client.fighters[a.client.id]
	equal(seen.car, b.client.garage.cars[0], "the other game shows that")
	check(not seen.visible, "with nobody standing beside it")
	var from := a.me.car.global_position if a.me.car else Vector3.ZERO
	var before := a.client.corrections
	a.input.move = Vector2(0.3, -1)
	await _seconds(1.6)
	a.input.move = Vector2(0, 1)
	while a.me.car and a.me.car.speed() > 0.5:
		await tree.physics_frame
	a.input = PlayerInput.new()
	await _seconds(0.7)
	check(a.client.corrections - before <= 2, "%d corrections while driving" % (a.client.corrections - before))
	var places := [server.garage.cars[0].global_position, a.client.garage.cars[0].global_position, b.client.garage.cars[0].global_position]
	check(from.distance_to(places[0]) > 7.0, "drove %.0f m" % from.distance_to(places[0]))
	check(places[0].distance_to(places[1]) < 0.15 and places[0].distance_to(places[2]) < 0.15, "the same place everywhere: %s" % [places])
	a.input.interact = true
	await _seconds(0.4)
	check(a.me.car == null and a.me.visible and seen.visible, "gets out in both games")
	_close()
