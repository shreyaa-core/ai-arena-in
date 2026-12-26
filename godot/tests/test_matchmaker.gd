extends OnlineCase
## The matchmaker sends people to matches, here inside the same program.

const PORT := 4940

var maker: Matchmaker
var servers := {} # Port -> MatchServer


func test_people_end_up_in_a_match() -> void:
	_open_maker(2)
	_port = PORT
	var a := await _join("Asha")
	equal([maker.matches.size(), servers.size()], [1, 1], "a match was started")
	check(a.client._address.ends_with(":%d" % (PORT + 1)), "and joined at %s" % a.client._address)
	var b := await _join("Bela")
	equal([servers[PORT + 1].person_count(), servers.size()], [2, 1], "the next one joins the same match")
	await _seconds(0.3)
	equal([maker.matches[0].people, maker.matches[0].kept.size()], [2, 0], "the matchmaker knows both arrived")

	servers[PORT + 1].rounds.until = servers[PORT + 1].rounds.now # A round begins
	await _seconds(0.3)
	var c := await _join("Chand")
	equal([servers.size(), servers[PORT + 2].person_count()], [2, 1], "no waiting for the round to end: a second match")
	for one: MatchServer in servers.values():
		one.rounds.until = one.rounds.now
	await _seconds(0.3)
	var d := await _join("Dev")
	equal([servers.size(), d.client.is_in, d.me.health.alive()], [2, true, false], "with no more matches allowed one watches until the next round")

	for one in maker.matches: # As if ten people were in each
		one.people = 10
	for one: MatchServer in servers.values():
		one.get_node("Reporter").set_physics_process(false)
	var said: Array[String] = []
	var e := await _join("Esha", 0.0, 0, said)
	check(not e.client.is_in and said and said[0].contains("number 1"), "a line when all is full: %s" % [said])
	maker.matches[0].people = 3
	await _seconds(1.0)
	check(e.client.is_in, "and in as soon as there is a seat")
	for game: Game in [a, b, c, d, e]:
		equal(game.why_ended, "", "nobody was thrown out")
	_close_maker()


func test_matches_that_end_or_never_start() -> void:
	_open_maker(1)
	_port = PORT + 10
	var first := await _join("Asha")
	check(first.client.is_in, "in")
	var gone: MatchServer = servers[_port + 1]
	gone.close()
	gone.get_node("Reporter").free()
	await _seconds(0.5)
	equal(maker.matches.size(), 0, "an ended match is forgotten")
	check(first.why_ended.contains("lost"), "and its people know: %s" % first.why_ended)

	maker.start_match = func(_new_port: int) -> int: return -1 # Does not start
	var said: Array[String] = []
	var waiting := await _join("Bela", 0.0, 0, said)
	check(not waiting.client.is_in and said and said[0].contains("Starting"), "says why one waits: %s" % [said])
	maker.matches[0].age = Matchmaker.STARTS_WITHIN
	maker.start_match = _start_here
	maker.first_port = _port + 5
	await _seconds(1.5)
	check(waiting.client.is_in, "another match is started instead")

	var stranger := WebSocketMultiplayerPeer.new() # Pretends to be a match
	stranger.create_client("ws://%s:%d" % [HERE, _port])
	for i in 60:
		stranger.poll()
		await tree.physics_frame
	var out := Wire.begin(Wire.ToServer.REPORT)
	out.put_utf8_string(Ticket.make("guessed", _port + 5))
	out.put_u16(0)
	stranger.set_target_peer(1)
	stranger.put_packet(out.data_array)
	stranger.poll()
	var peer := maker.matches[0].peer
	await _seconds(0.3)
	equal([maker.matches.size(), maker.matches[0].peer], [1, peer], "strangers cannot report")
	stranger.close()
	_close_maker()


func test_addresses_of_matches() -> void:
	for pair: Array in [["ws://127.0.0.1:4190", "ws://127.0.0.1:4193"], ["wss://example.org/play", "wss://example.org:4193/play"]]:
		equal(MatchClient.with_port(pair[0], 4193), pair[1], "port changed")


func _open_maker(most: int) -> void:
	maker = Matchmaker.new()
	maker.most_matches = most
	maker.start_match = _start_here
	tree.root.add_child(maker)
	var port := PORT if most == 2 else PORT + 10
	maker.first_port = port + 1
	equal(maker.open(port, HERE), OK, "opens")


## A match in this program instead of one of its own.
func _start_here(port: int) -> int:
	_open_match(port)
	return -1


func _open_match(port: int) -> void:
	await _open(port, false, 1, true)
	server.secret = maker.secret
	servers[port] = server
	var reporter := MatchReporter.new()
	reporter.name = "Reporter"
	reporter.server = server
	reporter.match_port = port
	reporter.matchmaker_port = _maker_port()
	reporter.secret = maker.secret
	server.add_child(reporter)
	_port = _maker_port()


func _maker_port() -> int:
	return maker.first_port - 1 if maker.first_port < PORT + 15 else PORT + 10


func _close_maker() -> void:
	for one: MatchServer in servers.values():
		one.close()
	maker.close()
	maker.free()
	_close()
