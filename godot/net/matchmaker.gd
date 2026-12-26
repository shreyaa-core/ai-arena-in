class_name Matchmaker
extends Node
## Finds a match for everyone who asks: one where people are gathering, else a new one,
## else a place to watch until the next round. Each match is a program of its own.
##
## Games talk to it as they would to a match. The answer is GO, with the port of the
## match and a ticket for a seat, or QUEUE, with what they are waiting for.

signal told(text: String) ## Something for the log

const STARTS_WITHIN := 30.0 # Seconds until a new match must have reported
const KEEPS_SEAT := 20.0 # Seconds for which a seat is kept for someone on the way
const TELL_EVERY := 2.0
const HELLO_SECONDS := 10.0
const LINGER := 2.0 # Seconds before hanging up, so that the last message arrives


class Match:
	var port := 0
	var pid := -1
	var peer := 0 ## 0 until it has reported
	var people := 0
	var phase := Round.Phase.WAITING
	var kept: PackedFloat32Array = [] ## Until when seats are kept
	var age := 0.0

	func seats() -> int:
		return Wire.MAX_FIGHTERS - people - kept.size() if peer else 0


class Guest:
	var peer := 0
	var age := 0.0
	var asked := false
	var served := false


## Matches at the same time, at most. Each needs about half a processor core and 250 MB.
var most_matches := 4
var first_port := Wire.PORT + 1
## Where games reach a match, if not at the same address with another port. "{port}"
## stands for the port: "wss://play.example.org/{port}".
var public_address := ""
## Starts a match on a port and returns its process id, or -1.
var start_match: Callable
var secret := Crypto.new().generate_random_bytes(32).hex_encode()

var matches: Array[Match] = []
var guests := {} # Peer -> Guest, in the order they came

var _line := WebSocketMultiplayerPeer.new()
var _time := 0.0
var _tell := 0.0


func open(port := Wire.PORT, address := "*") -> Error:
	_line.inbound_buffer_size = 4096
	_line.peer_connected.connect(func(peer: int) -> void:
		guests[peer] = Guest.new()
		guests[peer].peer = peer)
	_line.peer_disconnected.connect(_on_disconnected)
	return _line.create_server(port, address)


func close() -> void:
	set_physics_process(false)
	_line.close()


func _physics_process(delta: float) -> void:
	_time += delta
	_line.poll()
	while _line.get_available_packet_count() > 0:
		var peer := _line.get_packet_peer()
		_read(peer, _line.get_packet())
	for one: Match in matches.duplicate():
		one.age += delta
		while one.kept and one.kept[0] < _time:
			one.kept.remove_at(0)
		if not one.peer and one.age > STARTS_WITHIN:
			told.emit("The match on port %d did not start" % one.port)
			if one.pid > 0:
				OS.kill(one.pid)
			matches.erase(one)
	for guest: Guest in guests.values():
		guest.age += delta
		if guest.age > (LINGER if guest.served else HELLO_SECONDS) and (guest.served or not guest.asked):
			_line.disconnect_peer(guest.peer)
	_serve()
	_tell -= delta
	if _tell <= 0.0:
		_tell = TELL_EVERY
		_tell_queue()


func _read(peer: int, bytes: PackedByteArray) -> void:
	if bytes.is_empty() or bytes.size() > Wire.LARGEST_FROM_GAME:
		return
	var from := Wire.open(bytes)
	match from.get_u8():
		Wire.ToServer.HELLO:
			var guest: Guest = guests.get(peer)
			if not guest or guest.asked or bytes.size() < 3:
				return
			guest.asked = true
			guest.age = 0.0
			var version := from.get_u16()
			if version != Wire.VERSION:
				var out := Wire.begin(Wire.ToGame.REFUSED)
				out.put_utf8_string(Wire.wrong_version(version))
				_send(peer, out)
				guest.served = true
			else:
				_tell = 0.0
		Wire.ToServer.REPORT:
			_take_report(peer, from)


func _take_report(peer: int, from: StreamPeerBuffer) -> void:
	var ticket := Wire.read_text(from, 128)
	if from.get_available_bytes() < 2:
		return
	for one in matches:
		if Ticket.is_good(ticket, secret, one.port, {}):
			if one.peer != peer:
				guests.erase(peer)
				one.peer = peer
				told.emit("Match on port %d is open" % one.port)
			var people := from.get_u8()
			for i in mini(people - one.people, one.kept.size()): # They arrived
				one.kept.remove_at(0)
			one.people = people
			one.phase = mini(from.get_u8(), Round.Phase.OVER) as Round.Phase
			return


func _serve() -> void:
	for guest: Guest in guests.values():
		if not guest.asked or guest.served:
			continue
		var one := _best_match()
		if not one:
			_start_another()
			return
		one.kept.append(_time + KEEPS_SEAT)
		var out := Wire.begin(Wire.ToGame.GO)
		out.put_u16(one.port)
		out.put_utf8_string(public_address)
		out.put_utf8_string(Ticket.make(secret, one.port))
		_send(guest.peer, out)
		guest.served = true
		guest.age = 0.0
		told.emit("Someone goes to port %d, %d seats left" % [one.port, one.seats()])


## The fullest match where people gather. Watching a round comes last, and only when no
## further match can be started or is about to open.
func _best_match() -> Match:
	var best: Match
	var best_worth := 0
	var none_to_come := matches.size() >= most_matches and matches.all(func(one: Match) -> bool: return one.peer != 0)
	for one in matches:
		if one.seats() <= 0:
			continue
		var worth := 100 + one.people + one.kept.size()
		if one.phase == Round.Phase.PLAYING:
			if not none_to_come:
				continue
			worth -= 90
		if worth > best_worth:
			best = one
			best_worth = worth
	return best


func _start_another() -> void:
	if matches.size() >= most_matches or matches.any(func(one: Match) -> bool: return one.peer == 0):
		return
	var one := Match.new()
	one.port = first_port
	while matches.any(func(other: Match) -> bool: return other.port == one.port):
		one.port += 1
	one.pid = start_match.call(one.port)
	matches.append(one)
	told.emit("Starting a match on port %d" % one.port)


func _tell_queue() -> void:
	var starting := matches.any(func(one: Match) -> bool: return one.peer == 0)
	var place := 0
	for guest: Guest in guests.values():
		if guest.asked and not guest.served:
			place += 1
			var out := Wire.begin(Wire.ToGame.QUEUE)
			out.put_utf8_string("Starting a new match…" if starting else "All matches are full. You are number %d in line…" % place)
			_send(guest.peer, out)


func _on_disconnected(peer: int) -> void:
	guests.erase(peer)
	for one: Match in matches.duplicate():
		if one.peer == peer:
			matches.erase(one)
			told.emit("Match on port %d has ended" % one.port)


func _send(peer: int, out: StreamPeerBuffer) -> void:
	_line.set_target_peer(peer)
	_line.put_packet(out.data_array)
