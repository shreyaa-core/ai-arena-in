extends OnlineCase
## Who someone is, and what the website hears about a round.

const PORT := 5050
const SECRET := "a shared secret"
const ASHA := "5b0e7f0e-0000-4000-8000-000000000001"
# Made by the website. tests/server/city-game.test.js checks the very same texts
const PASS := "eyJpZCI6IjViMGU3ZjBlLTAwMDAtNDAwMC04MDAwLTAwMDAwMDAwMDAwMSIsIm5hbWUiOiJBc2hhIFLDonkg4pyoIiwidW50aWwiOjQwMDAwNDMyMDB9.cb50415544bd60ccc061639c4a3547e607386a35b084909e085232d0455cb99a"
const SIGNED := "7dc4a2fc9358dd02c179826aeb4cdd3c070eeaa727712088c5282eb490be1939"


func test_reads_what_the_website_signed() -> void:
	equal(PlayerPass.read(PASS, SECRET), {"id": ASHA, "name": "Asha Rây ✨"}, "good")
	equal(PlayerPass.signature(SECRET, "result", '1700000000.{"a":1}'.to_utf8_buffer()), SIGNED, "the same signature")
	equal(PlayerPass.read(PASS, "another"), {}, "signed by someone else")
	equal(PlayerPass.read(PASS, ""), {}, "no sign-in here")
	equal(PlayerPass.read(_pass(ASHA, "Asha", -5), SECRET), {}, "too old")
	for nonsense: String in ["", ".", "a.b", PASS + "0", "x" + PASS, PASS.repeat(9)]:
		equal(PlayerPass.read(nonsense, SECRET), {}, "'%s' is no pass" % nonsense.left(20))


func test_members_guests_and_results() -> void:
	await _open(PORT, false, 2, true)
	server.pass_secret = SECRET
	var website := _Website.new()
	website.answers = [500, 200] # Fails at first
	tree.root.add_child(website)
	server.post = ResultPost.new()
	server.post.secret = SECRET
	server.post.website = "http://127.0.0.1:%d" % website.open(PORT + 1)
	server.post.pauses = [0.1, 0.1] as Array[float]
	server.add_child(server.post)

	var guest := await _join("Asha")
	equal(_on_server(guest).title, "Asha (guest)", "nobody can use a name without a pass")
	var asha := await _join("Someone", 0.0, 0, null, _pass(ASHA, "Asha"))
	equal([_on_server(asha).title, _on_server(asha).account], ["Asha", ASHA], "the name the website knows")
	var bela := await _join("Bela", 0.0, 0, null, _pass("bela-id", "Bela"))
	var again := await _join("Asha", 0.0, 0, null, _pass(ASHA, "Asha"))
	await _seconds(0.4)
	equal([server.person_count(), asha.why_ended != "", again.why_ended], [3, true, ""], "one account plays once")

	server.rounds.until = server.rounds.now
	await _seconds(0.5)
	for mind: PracticeOpponent in server._minds.values():
		mind.set_physics_process(false)
	server.skirmish.eliminations[_on_server(bela)] = 2
	bela.client.leave()
	await _seconds(0.5)
	for fighter: Fighter in server.skirmish.fighters:
		if fighter != _on_server(again) and fighter.health.alive():
			fighter.health.safe_left = 0.0
			fighter.lose(500.0, null, Vector3.ZERO)
	for i in 300:
		if website.heard.size() >= 2 and not server.post.is_busy():
			break
		await tree.physics_frame
	equal([website.heard.size(), server.post.is_busy()], [2, false], "tries again until the website has it, then stops")
	if website.heard.size() == 2:
		equal(website.heard[0].body, website.heard[1].body, "the same round both times")
		var sent: Dictionary = website.heard[1]
		equal(sent.signature, PlayerPass.signature(SECRET, "result", ("%s.%s" % [sent.time, sent.body]).to_utf8_buffer()), "signed")
		var round_: Dictionary = JSON.parse_string(sent.body)
		equal(round_.fighters, 5.0, "how many fought")
		equal(round_.players.map(func(one: Dictionary) -> Array: return [one.id, one.place, one.eliminations]), [[ASHA, 1.0, 0.0], ["bela-id", 5.0, 2.0]], "members only, also those who left")
	website.free()
	_close()


func test_nothing_to_send() -> void:
	var post := ResultPost.new()
	var alone: Array[Dictionary] = [{"account": ASHA, "place": 1, "eliminations": 0, "seconds": 1.0}]
	post.send(alone, 1.0)
	check(not post.is_busy(), "alone is no contest")
	var guests: Array[Dictionary] = [{"account": "", "place": 1, "eliminations": 0, "seconds": 1.0}, {"account": "", "place": 2, "eliminations": 0, "seconds": 1.0}]
	post.send(guests, 1.0)
	check(not post.is_busy(), "no accounts")
	post.free()


func _pass(id: String, title: String, seconds := 60) -> String:
	var said := JSON.stringify({"id": id, "name": title, "until": int(Time.get_unix_time_from_system()) + seconds})
	var text := Marshalls.utf8_to_base64(said).replace("+", "-").replace("/", "_").trim_suffix("=").trim_suffix("=")
	return "%s.%s" % [text, PlayerPass.signature(SECRET, "pass", text.to_utf8_buffer())]


## Hears results and answers with the numbers in `answers`.
class _Website:
	extends Node
	var answers: Array[int] = []
	var heard: Array[Dictionary] = []
	var _door := TCPServer.new()
	var _line: StreamPeerTCP
	var _text := ""

	func open(port: int) -> int:
		_door.listen(port, "127.0.0.1")
		return port

	func _process(_delta: float) -> void:
		if _door.is_connection_available():
			_line = _door.take_connection()
			_text = ""
		if not _line:
			return
		_line.poll()
		if _line.get_available_bytes():
			_text += _line.get_utf8_string(_line.get_available_bytes())
		var parts := _text.split("\r\n\r\n")
		if parts.size() < 2 or parts[1].length() < _header(parts[0], "content-length").to_int():
			return
		heard.append({"time": _header(parts[0], "x-city-time"), "signature": _header(parts[0], "x-city-signature"), "body": parts[1]})
		_line.put_data(("HTTP/1.1 %d X\r\nContent-Length: 2\r\nConnection: close\r\n\r\n{}" % answers.pop_front()).to_utf8_buffer())
		_line = null

	func _header(head: String, name_: String) -> String:
		for line in head.split("\r\n"):
			if line.to_lower().begins_with(name_ + ":"):
				return line.get_slice(":", 1).strip_edges()
		return ""
