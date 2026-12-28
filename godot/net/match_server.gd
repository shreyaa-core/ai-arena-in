class_name MatchServer
extends Node3D
## Runs one match for up to ten people and decides everything in it: where everyone is,
## what shots strike, who is out. Games only send which keys are held.
##
## Fighters, cars and rules are the same code as in the game itself; this adds the
## people at the other end of the line.

signal told(text: String) ## Something for the log

const RADIUS := 130.0
const RADIUS_OF_ROUNDS := 215.0
const PATIENCE := 20 # Orders a person may be behind and catch up on
const FASTEST := 1.02 # Orders per tick. A little over 1, as no two clocks agree
const LONGEST_QUEUE := 90
const SILENT_AFTER := 20 # Ticks without orders before someone stands still
const HELLO_SECONDS := 10.0
const OPPONENTS: PackedStringArray = ["Arjun", "Mira", "Rohan", "Tara", "Kabir", "Isha", "Neel", "Riya", "Sana", "Dev"]
const GONE_SECONDS := 15.0


## Someone at the other end of the line.
class Person:
	var peer := 0
	var id := Wire.NOBODY ## NOBODY until they said hello
	var fighter: Fighter
	var queue: Array[Wire.Order] = []
	var answered := 0
	var may_do := 0.0
	var quiet := 0 ## Ticks since the last order
	var refused := false
	var last := PlayerInput.new()


@export var city: CityMap
@export var middle := Vector2(-4, -60)
@export var car_count := 10
## Practice opponents to have while there is room. They leave when people need the place.
@export var opponent_count := 0
## One round after another with a winner each, instead of a fight without an end.
@export var plays_rounds := false
## Lets in only those with a ticket signed with this, if set.
var secret := ""
## Knows people with a pass signed with this; the others are marked as guests.
var pass_secret := ""
## Where the results of rounds go, if anywhere.
var post: ResultPost

var tick := 0
var skirmish := Skirmish.new()
var garage := Garage.new()
var loot := Loot.new()
var rounds := Round.new()
var people := {} # Peer -> Person
var fighters := {} # Id -> Fighter

var _line := WebSocketMultiplayerPeer.new()
var _minds := {} # Id -> PracticeOpponent
var _paths: WalkingMap
var _port := 0
var _used_tickets := {}
var _round_began := 0.0
var _rewind := Rewind.new()
var _sent_cars: Array[PackedByteArray] = []
var _ready_to_play := false


func _ready() -> void:
	add_child(skirmish)
	add_child(garage)
	add_child(loot)
	add_child(rounds)
	rounds.set_up(skirmish, garage, loot) # Hears first who is out, so the place is known below
	skirmish.eliminated.connect(_on_eliminated)
	skirmish.came_back.connect(_on_came_back)
	garage.exploded.connect(func(car: Car) -> void:
		var out := _event(Wire.ToGame.EXPLODED)
		out.put_u8(garage.cars.find(car))
		_send_all(out))
	rounds.is_person = func(fighter: Fighter) -> bool: return not _minds.has(fighters.find_key(fighter))
	rounds.seats = Wire.MAX_FIGHTERS
	rounds.filling.connect(_balance_opponents)
	rounds.changed.connect(_on_round_changed)
	loot.scattered.connect(func() -> void: _send_all(_everything_lying_about()))
	loot.cleared.connect(func() -> void: _send_all(_everything_lying_about()))
	loot.appeared.connect(_on_appeared)
	loot.taken.connect(_on_taken)
	_line.peer_connected.connect(_on_connected)
	_line.peer_disconnected.connect(_on_disconnected)


## Lets people in. `address` limits it to one network card: "127.0.0.1" is this computer only.
func open(port := Wire.PORT, address := "*") -> Error:
	_line.inbound_buffer_size = 16384
	_line.max_queued_packets = 256
	_port = port
	var radius := RADIUS_OF_ROUNDS if plays_rounds else RADIUS
	var error := _line.create_server(port, address)
	if error != OK:
		return error
	skirmish.set_up(city, middle, radius)
	loot.set_up(city, middle, radius, skirmish.fighters)
	rounds.middle = middle
	await get_tree().physics_frame # Until then nothing is solid
	await get_tree().physics_frame
	garage.set_up(city, middle, radius, car_count)
	for number in garage.cars.size():
		var car := garage.cars[number]
		_sent_cars.append(PackedByteArray())
		car.crashed.connect(_on_crashed.bind(car))
	if plays_rounds:
		_paths = WalkingMap.new(get_world_3d().direct_space_state, middle, Zone.RADII[0])
	_ready_to_play = true
	if not plays_rounds: # Otherwise they come when a round starts
		_balance_opponents()
	return OK


func close() -> void:
	set_physics_process(false)
	people.clear() # Nobody is told anything any more
	_line.close()


func person_count() -> int:
	return people.values().filter(func(person: Person) -> bool: return person.fighter != null).size()


func _physics_process(delta: float) -> void:
	if not _ready_to_play:
		_line.poll()
		return
	# Everything below this node has finished the last tick by now
	_remember()
	if tick % Wire.TICKS_PER_SNAPSHOT == 0:
		_send_snapshots()
	tick += 1
	_line.poll()
	while _line.get_available_packet_count() > 0:
		var peer := _line.get_packet_peer()
		_read(peer, _line.get_packet())
	for person: Person in people.values():
		_carry_out(person, delta)
	if plays_rounds:
		rounds.step(float(tick) / Wire.TICKS)


func _read(peer: int, bytes: PackedByteArray) -> void:
	var person: Person = people.get(peer)
	if not person or bytes.is_empty() or bytes.size() > Wire.LARGEST_FROM_GAME:
		return
	var from := Wire.open(bytes)
	match from.get_u8():
		Wire.ToServer.HELLO:
			if not person.fighter and not person.refused and bytes.size() >= 11:
				_welcome(person, from)
		Wire.ToServer.INPUTS:
			for order in Wire.read_inputs(from):
				var newest := person.queue[-1].number if person.queue else person.answered
				if person.fighter and order.number > newest and person.queue.size() < LONGEST_QUEUE:
					person.queue.append(order)


## Orders arrive in clumps. Doing one per tick, and catching up on those that came
## late, moves everyone exactly as far as on their own screen. Nobody gets more steps
## than time has passed, however many they send.
func _carry_out(person: Person, delta: float) -> void:
	if not person.fighter:
		person.quiet += 1
		if person.quiet > HELLO_SECONDS * Wire.TICKS:
			_line.disconnect_peer(person.peer)
		return
	person.may_do = minf(person.may_do + FASTEST, PATIENCE)
	person.quiet += 1
	while person.queue and person.may_do >= 1.0:
		var order: Wire.Order = person.queue.pop_front()
		person.may_do -= 1.0
		person.quiet = 0
		person.answered = order.number
		person.last = order.input
		if order.input.fire:
			_rewind.to(order.seen, tick - 1, person.fighter.hitboxes())
		person.fighter.step(order.input, delta)
		_rewind.to_now()
	if person.quiet > SILENT_AFTER: # Falls, brakes and can be hit, but does nothing
		var nothing := PlayerInput.new()
		nothing.yaw = person.last.yaw
		person.fighter.step(nothing, delta) # Costs nothing: it also gains nothing
	if person.quiet > GONE_SECONDS * Wire.TICKS:
		_line.disconnect_peer(person.peer)


func _welcome(person: Person, from: StreamPeerBuffer) -> void:
	var version := from.get_u16()
	if version != Wire.VERSION:
		_refuse(person, Wire.wrong_version(version))
		return
	if person_count() >= Wire.MAX_FIGHTERS:
		_refuse(person, "The match is full")
		return
	var title := _clean(Wire.read_text(from))
	var who := Wire.read_text(from)
	var ticket := Wire.read_text(from, 128)
	var known := PlayerPass.read(Wire.read_text(from, PlayerPass.LONGEST), pass_secret)
	if secret and not Ticket.is_good(ticket, secret, _port, _used_tickets):
		_refuse(person, "This match needs a ticket from its matchmaker")
		return
	if known:
		title = _clean(known.name)
		_hang_up_on(known.id) # Whoever lost the connection and comes back
	elif pass_secret:
		title += " (guest)"
	if fighters.size() >= Wire.MAX_FIGHTERS:
		_remove_opponent()
	person.id = _free_id()
	person.fighter = _add_fighter(person.id, title, who)
	person.fighter.account = known.get("id", "")
	if plays_rounds:
		rounds.admit(person.fighter)
	person.quiet = 0
	_tell_joined(person.id)

	var out := Wire.begin(Wire.ToGame.WELCOME)
	out.put_u32(tick)
	out.put_u8(person.id)
	out.put_u32(person.fighter.luck())
	out.put_u8(garage.cars.size())
	for car in garage.cars:
		out.put_u8(Garage.KINDS.find(car.model))
		Wire.put_point(out, car.home.origin)
		Wire.put_angle(out, car.home.basis.get_euler().y)
		Wire.put_car(out, car.view())
	out.put_u8(fighters.size())
	for id: int in fighters:
		_put_introduction(out, id)
	_send(person, out)
	if plays_rounds:
		_send(person, _state_of_round())
		_send(person, _everything_lying_about())
	told.emit("%s joined, %d in the match" % [title, person_count()])


## One account plays once in a match.
func _hang_up_on(account: String) -> void:
	for person: Person in people.values():
		if person.fighter and person.fighter.account == account:
			var peer := person.peer
			_on_disconnected(peer)
			_line.disconnect_peer(peer)


func _refuse(person: Person, why: String) -> void:
	var out := Wire.begin(Wire.ToGame.REFUSED)
	out.put_utf8_string(why)
	_send(person, out)
	person.refused = true
	person.quiet = int((HELLO_SECONDS - 1.0) * Wire.TICKS) # Hanging up now would lose the message


func _clean(title: String) -> String:
	var kept := ""
	for letter in title:
		if letter.unicode_at(0) >= 32:
			kept += letter
	kept = kept.strip_edges().left(Wire.NAME_LENGTH)
	return kept if kept else "Player"


func _free_id() -> int:
	for id in Wire.MAX_FIGHTERS:
		if not fighters.has(id):
			return id
	return Wire.NOBODY


func _add_fighter(id: int, title: String, who: String) -> Fighter:
	var fighter: Fighter = preload("res://match/fighter.tscn").instantiate()
	fighter.listens_to_keys = false
	fighter.person = who if Character.PEOPLE.has(who) else Character.DEFAULT
	add_child(fighter)
	fighter.title = title
	fighters[id] = fighter
	skirmish.join(fighter)
	garage.join(fighter)
	fighter.fired.connect(_on_fired.bind(id))
	fighter.struck.connect(_on_struck.bind(id))
	fighter.struck_car.connect(func(_car: Car) -> void: _send_to(id, _event(Wire.ToGame.STRUCK_CAR)))
	fighter.health.hurt.connect(_on_hurt.bind(id))
	fighter.healed.connect(_on_healed.bind(id))
	return fighter


func _remove_fighter(id: int) -> void:
	var fighter: Fighter = fighters[id]
	rounds.dismiss(fighter)
	fighters.erase(id)
	garage.leave(fighter)
	skirmish.leave(fighter)
	fighter.free()
	var out := Wire.begin(Wire.ToGame.LEFT)
	out.put_u8(id)
	_send_all(out)


func _balance_opponents() -> void:
	while _minds.size() < opponent_count and fighters.size() < Wire.MAX_FIGHTERS:
		var id := _free_id()
		var who: String = Character.PEOPLE.keys()[id % Character.PEOPLE.size()]
		var mind := PracticeOpponent.new()
		mind.fighter = _add_fighter(id, "%s (practice)" % OPPONENTS[id], who)
		mind.others = skirmish.fighters
		if plays_rounds:
			mind.the_round = rounds
			mind.loot = loot
			mind.paths = _paths
		add_child(mind)
		_minds[id] = mind
		_tell_joined(id)


## One who is out already, if any.
func _remove_opponent() -> void:
	var id: int = _minds.keys()[-1]
	for other: int in _minds:
		if not fighters[other].health.alive():
			id = other
	_minds[id].free()
	_minds.erase(id)
	_remove_fighter(id)


func _on_connected(peer: int) -> void:
	var person := Person.new()
	person.peer = peer
	people[peer] = person
	if not OS.has_feature("web"):
		_line.get_peer(peer).set_no_delay(true)


func _on_disconnected(peer: int) -> void:
	var person: Person = people.get(peer)
	people.erase(peer)
	if person and person.fighter:
		var title := person.fighter.title
		_remove_fighter(person.id)
		if not plays_rounds:
			_balance_opponents()
		told.emit("%s left, %d in the match" % [title, person_count()])


# What happens, told to everyone it concerns

func _put_introduction(out: StreamPeerBuffer, id: int) -> void:
	var fighter: Fighter = fighters[id]
	out.put_u8(id)
	out.put_utf8_string(fighter.title)
	out.put_utf8_string(fighter.person)
	out.put_u16(skirmish.eliminations[fighter])
	out.put_u8(int(fighter.health.alive()))
	Wire.put_fighter(out, fighter.view(), garage.cars)


func _tell_joined(id: int) -> void:
	var out := Wire.begin(Wire.ToGame.JOINED)
	_put_introduction(out, id)
	for person: Person in people.values():
		if person.fighter and person.id != id:
			_send(person, out)


## Events carry their tick, so games can show them together with the movement.
func _event(kind: Wire.ToGame) -> StreamPeerBuffer:
	var out := Wire.begin(kind)
	out.put_u32(tick)
	return out


func _on_fired(shooter: Fighter, strikes: Array[Gunfire.Strike], id: int) -> void:
	var out := _event(Wire.ToGame.FIRED)
	out.put_u8(id)
	out.put_u8(shooter.arsenal.current)
	Wire.put_strikes(out, strikes)
	for person: Person in people.values():
		if person.fighter and person.id != id: # The shooter saw it already
			_send(person, out)


func _on_struck(victim: Fighter, amount: float, in_the_head: bool, id: int) -> void:
	var out := _event(Wire.ToGame.STRUCK)
	out.put_u8(fighters.find_key(victim))
	out.put_half(amount)
	out.put_u8(int(in_the_head))
	_send_to(id, out)


func _on_hurt(amount: float, from: Vector3, id: int) -> void:
	var out := _event(Wire.ToGame.HURT)
	out.put_u8(id)
	out.put_half(amount)
	Wire.put_point(out, from)
	_send_all(out)


func _on_eliminated(victim: Fighter, by: Fighter) -> void:
	var out := _event(Wire.ToGame.OUT)
	out.put_u8(fighters.find_key(victim))
	out.put_u8(fighters.find_key(by) if by else Wire.NOBODY)
	out.put_u8(rounds.place_of(victim))
	_send_all(out)


func _on_healed(id: int) -> void:
	var out := _event(Wire.ToGame.HEALED)
	out.put_u8(id)
	_send_all(out)


func _on_appeared(item: Loot.Item) -> void:
	if not loot.is_scattering: # Else all are told together
		var out := _event(Wire.ToGame.APPEARED)
		Wire.put_item(out, item)
		_send_all(out)


func _on_taken(item: Loot.Item, by: Fighter) -> void:
	var out := _event(Wire.ToGame.TAKEN)
	out.put_u16(item.id)
	out.put_u8(fighters.find_key(by))
	_send_all(out)


func _on_round_changed() -> void:
	if rounds.phase == Round.Phase.WAITING:
		while _minds:
			_remove_opponent()
	_send_all(_state_of_round())
	match rounds.phase:
		Round.Phase.PLAYING:
			told.emit("A round starts: %d people, %d practice opponents" % [person_count(), _minds.size()])
		Round.Phase.OVER:
			told.emit("%s wins after %d s" % [rounds.results[0].title if rounds.results else "Nobody", rounds.began - _round_began])
			if post:
				post.send(rounds.results, rounds.began - _round_began)
	_round_began = rounds.began


func _state_of_round() -> StreamPeerBuffer:
	var out := _event(Wire.ToGame.ROUND)
	Wire.put_round(out, rounds, fighters)
	return out


func _everything_lying_about() -> StreamPeerBuffer:
	var out := _event(Wire.ToGame.LOOT)
	out.put_u16(loot.items.size())
	for item: Loot.Item in loot.items.values():
		Wire.put_item(out, item)
	return out


func _on_came_back(fighter: Fighter) -> void:
	var out := _event(Wire.ToGame.BACK)
	out.put_u8(fighters.find_key(fighter))
	Wire.put_point(out, fighter.global_position)
	Wire.put_angle(out, fighter.rotation.y)
	_send_all(out)


func _on_crashed(speed: float, where: Vector3, car: Car) -> void:
	var out := _event(Wire.ToGame.CRASHED)
	out.put_u8(garage.cars.find(car))
	out.put_half(speed)
	Wire.put_point(out, where)
	for person: Person in people.values():
		if person.fighter and person.fighter.car != car: # The driver heard it already
			_send(person, out)


func _remember() -> void:
	var areas: Array[Area3D] = []
	for fighter: Fighter in fighters.values():
		areas.append_array(fighter.hitboxes())
	for car in garage.cars:
		areas.append(car.armour)
	_rewind.remember(tick, areas)


func _send_snapshots() -> void:
	var changed := {} # Number -> bytes. The line loses nothing, so once is enough
	for number in garage.cars.size():
		var out := StreamPeerBuffer.new()
		Wire.put_car(out, garage.cars[number].view())
		if out.data_array != _sent_cars[number]:
			_sent_cars[number] = out.data_array
			changed[number] = out.data_array
	var views := {}
	for id: int in fighters:
		var out := StreamPeerBuffer.new()
		Wire.put_fighter(out, fighters[id].view(), garage.cars)
		views[id] = out.data_array
	for person: Person in people.values():
		if not person.fighter:
			continue
		var out := Wire.begin(Wire.ToGame.SNAPSHOT)
		out.put_u32(tick)
		Wire.put_own(out, _own(person))
		out.put_u8(views.size() - 1)
		for id: int in views:
			if id != person.id:
				out.put_u8(id)
				out.put_data(views[id])
		out.put_u8(changed.size())
		for number: int in changed:
			out.put_u8(number)
			out.put_data(changed[number])
		_send(person, out)


func _own(person: Person) -> Wire.Own:
	var fighter := person.fighter
	var own := Wire.Own.new()
	own.answered = person.answered
	own.car = garage.cars.find(fighter.car) if fighter.car else Wire.NOBODY
	own.health = fighter.health.health
	own.shield = fighter.health.shield
	own.safe_left = fighter.health.safe_left
	own.motion = fighter.car.motion() if fighter.car else fighter.motion()
	own.arsenal = fighter.arsenal.state()
	return own


func _send_all(out: StreamPeerBuffer) -> void:
	for person: Person in people.values():
		if person.fighter:
			_send(person, out)


func _send_to(id: int, out: StreamPeerBuffer) -> void:
	for person: Person in people.values():
		if person.id == id:
			_send(person, out)


func _send(person: Person, out: StreamPeerBuffer) -> void:
	_line.set_target_peer(person.peer)
	_line.put_packet(out.data_array)
