extends OnlineCase
## Rounds, things to pick up and health kits, as the games at the other end see them.

const PORT := 4990


func test_a_round_seen_from_both_ends() -> void:
	await _open(PORT, false, 3, true)
	var a := await _join("Asha")
	equal([a.client.rounds.is_on, a.client.rounds.phase, a.client.fighters.size()], [true, Round.Phase.WAITING, 1], "people gather, opponents come later")
	check(absf(a.client.rounds.seconds_left() - server.rounds.seconds_left()) < 0.2 and a.client.rounds.seconds_left() > 15.0, "knows when it starts: %.1f" % a.client.rounds.seconds_left())
	var b := await _join("Bela", 0.1)
	_start_round()
	await _seconds(0.5)
	equal([a.client.fighters.size(), b.client.fighters.size()], [5, 5], "opponents fill up")
	for game: Game in [a, b]:
		equal([game.client.rounds.phase, game.me.arsenal.gun().label, game.me.health.shield], [Round.Phase.PLAYING, "Pistol", 0.0], "starts with a pistol")
		equal(game.client.loot.items.keys(), server.loot.items.keys(), "sees the same things")
		equal(game.client.rounds.zone.centres, server.rounds.zone.centres, "and the same zone")
		check(game.me.global_position.distance_to(_on_server(game).global_position) < 0.05, "at the same place")

	_still_opponents()
	var gun := server.loot.add(Loot.Kind.GUN, 1, _on_server(a).global_position)
	var kit := server.loot.add(Loot.Kind.MEDKIT, 0, _on_server(a).global_position)
	await _seconds(0.4)
	equal([a.me.arsenal.gun().label, a.me.arsenal.medkits], ["SMG", 1], "picks up")
	check(not b.client.loot.items.has(gun.id) and not b.client.loot.items.has(kit.id), "gone for the others too")
	equal(b.client.fighters[a.client.id].arsenal.current, 1, "who see the new gun")
	_on_server(a).health.health = 30.0
	var healed := [0]
	b.client.fighters[a.client.id].healed.connect(func() -> void: healed[0] += 1)
	a.input.heal = true
	await _seconds(0.4)
	a.input.heal = false
	equal([a.me.health.health, a.me.arsenal.medkits, healed[0]], [70.0, 0, 1], "uses the kit, once")

	# Someone comes too late and watches
	var c := await _join("Chand")
	equal([c.me.health.alive(), c.client.rounds.phase, c.client.rounds.alive().size()], [false, Round.Phase.PLAYING, server.rounds.alive().size()], "watches")
	check(c.client.loot.items.size() == server.loot.items.size() and not a.client.fighters[c.client.id].visible, "sees everything, seen by nobody")

	var bela := _on_server(b)
	bela.health.safe_left = 0.0
	bela.lose(500.0, _on_server(a), Vector3.ZERO)
	await _seconds(0.4)
	equal([b.client.rounds.place_of(b.me), a.client.skirmish.eliminations[a.me]], [server.rounds.place_of(bela), 1], "the place, told at once")
	check(b.client.rounds.place_of(b.me) > 1 and a.client.loot.items.size() == server.loot.items.size(), "and what was dropped")
	for fighter: Fighter in server.skirmish.fighters:
		if fighter != _on_server(a) and fighter.health.alive():
			fighter.health.safe_left = 0.0
			fighter.lose(500.0, null, Vector3.ZERO)
	await _seconds(0.4)
	for game: Game in [a, b, c]:
		equal([game.client.rounds.phase, game.client.rounds.results[0].title, game.client.rounds.results[0].eliminations], [Round.Phase.OVER, "Asha", 1], "everyone hears who won")
	equal(a.client.rounds.place_of(a.me), 1, "first")
	server.rounds.until = server.rounds.now
	await _seconds(0.5)
	for game: Game in [a, b, c]:
		equal([game.client.rounds.phase, game.me.health.alive(), game.client.fighters.size(), game.client.loot.items.size()], [Round.Phase.WAITING, true, 3, 0], "all are back")
	_start_round()
	await _seconds(0.4)
	equal([c.me.health.alive(), c.client.rounds.phase, a.client.skirmish.eliminations[a.me]], [true, Round.Phase.PLAYING, 0], "and the late one plays the next round")
	_close()


func test_tickets() -> void:
	await _open(PORT + 1)
	server.secret = "a secret"
	var none := await _join("Nobody")
	check(not none.client.is_in and none.why_ended.contains("ticket"), "no ticket: %s" % none.why_ended)
	var used := {}
	var good := Ticket.make("a secret", 7)
	check(not Ticket.is_good(good, "a secret", 8, used), "not for another match")
	check(not Ticket.is_good(good, "another", 7, used), "not signed by another matchmaker")
	check(not Ticket.is_good(good.replace("7.", "7.9"), "a secret", 7, used), "not changed")
	check(Ticket.is_good(good, "a secret", 7, used), "good")
	check(not Ticket.is_good(good, "a secret", 7, used), "but only once")
	for nonsense: String in ["", "...", "7.1.2.3", "7.x.y.z"]:
		check(not Ticket.is_good(nonsense, "a secret", 7, used), "'%s' is no ticket" % nonsense)
	_close()


func _start_round() -> void:
	server.rounds.until = server.rounds.now


## So that only what the test does happens.
func _still_opponents() -> void:
	for mind: PracticeOpponent in server._minds.values():
		mind.set_physics_process(false)
