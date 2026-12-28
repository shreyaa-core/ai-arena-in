class_name MatchClient
extends Node
## Plays in a match that runs on a MatchServer.
##
## Your own fighter obeys at once: each order is carried out here and sent off. The
## server answers with what really happened, usually the same. If not, this goes back to
## the server's answer and repeats the orders since then. Everyone else is shown a
## moment in the past, moving smoothly between the last two positions that arrived.

signal joined
signal ended(why: String)
signal someone_joined(fighter: Fighter)
signal told(text: String) ## What a matchmaker says while one waits

const TRY_SECONDS := 20.0
const TRY_AGAIN := 1.0
const SILENCE_SECONDS := 10.0
const BEHIND := 7.0 # Ticks the others are shown in the past: two snapshots and a little
const ORDERS_PER_MESSAGE := 2
const LONGEST_HISTORY := 240

# Smaller differences than these come from rounding
const PLACE_DIFFERS := 0.03 # Metres
const SPEED_DIFFERS := 0.3
const TURN_DIFFERS := 0.03 # Radians
const HIDE_RATE := 10.0 # How quickly a correction becomes visible, per second
const TOO_FAR_TO_HIDE := 4.0


## An order that was carried out here, and what came of it.
class Done:
	var order: Wire.Order
	var car: Car
	var motion: PackedFloat32Array
	var arsenal: PackedFloat32Array


var me: Fighter
var skirmish: Skirmish
var garage: Garage
var loot: Loot
var rounds: Round
## Gives the PlayerInput of each step. By default the keys.
var read_input: Callable
## Adds this much delay to try out slow connections, in seconds there and back.
var extra_delay := 0.0

var is_in := false
var fighters := {} # Id -> Fighter
var id := Wire.NOBODY
## Seconds between an order and its answer.
var answer_seconds := 0.0
var corrections := 0
var bytes_received := 0

var _line: WebSocketMultiplayerPeer
var _address := ""
var _title := ""
var _ticket := ""
var _pass := ""
var _trying := 0.0
var _next_try := 0.0
var _over := false
var _silent := 0.0

var _number := 0
var _unsent: Array[Wire.Order] = []
var _history: Array[Done] = []
var _answered: Done # The last one the server has answered; it may answer it twice
var _sent_at := {} # Number -> milliseconds
var _slip := Vector3.ZERO # From where I am to where I am shown

var _clock := 0 # Ticks here
var _ahead := 0.0 # Ticks of the server minus ticks here
var _shown := 0.0
var _snapshots: Array[Wire.Snapshot] = []
var _events: Array[Array] = [] # [tick, Callable]
var _incoming: Array[Array] = [] # [milliseconds, bytes], for `extra_delay`
var _outgoing: Array[Array] = []


## `where` is like "192.168.1.20", "192.168.1.20:4190" or "wss://example.org/match". A match
## or a matchmaker may answer there; a matchmaker sends this on to a match.
## `player_pass` from the website proves who this is; without one, one is a guest.
func join(where: String, title: String, player_pass := "") -> void:
	_address = full_address(where)
	_title = title
	_pass = player_pass
	me.decides = false
	skirmish.decides = false
	garage.decides = false
	loot.decides = false
	if not read_input:
		read_input = me._read_keys
	_connect()


func leave() -> void:
	_over = true
	if _line:
		_line.close()


static func full_address(where: String) -> String:
	var address := where.strip_edges()
	if address.is_empty():
		address = "127.0.0.1" # "localhost" may mean another address of this computer
	if not address.contains("://"):
		address = "ws://" + address
	var host := address.get_slice("://", 1)
	if address.begins_with("ws://") and not host.contains(":") and not host.contains("/"):
		address += ":%d" % Wire.PORT
	return address


## The same address with another port.
static func with_port(address: String, port: int) -> String:
	var scheme := address.get_slice("://", 0)
	var rest := address.get_slice("://", 1)
	var host := rest.get_slice("/", 0)
	return "%s://%s:%d%s" % [scheme, host.get_slice(":", 0), port, rest.trim_prefix(host)]


func _physics_process(delta: float) -> void:
	if _over:
		return
	_clock += 1
	rounds.now = (_clock + _ahead) / Wire.TICKS
	_talk(delta)
	if not is_in or _over:
		return
	_show_others(delta)
	_obey(delta)
	_hide_slip(delta)


func _connect() -> void:
	_line = WebSocketMultiplayerPeer.new()
	_line.inbound_buffer_size = 262144
	_line.max_queued_packets = 4096
	_line.handshake_timeout = 10.0 # The first 3D picture can freeze a browser for some seconds
	_line.peer_connected.connect(func(_peer: int) -> void:
		if not OS.has_feature("web"): # Browsers do this by themselves
			_line.get_peer(1).set_no_delay(true)
		_send(Wire.hello(_title, me.character.person, _ticket, _pass)))
	if _line.create_client(_address) != OK:
		_end("%s is not an address" % _address)


func _talk(delta: float) -> void:
	_line.poll()
	var state := _line.get_connection_status()
	if state == MultiplayerPeer.CONNECTION_DISCONNECTED:
		if is_in:
			_end("The connection to the match was lost")
			return
		_trying += delta
		_next_try += delta
		if _trying > TRY_SECONDS:
			_end("No match found at %s" % _address)
		elif _next_try > TRY_AGAIN: # It may still be starting
			_next_try = 0.0
			_connect()
		return
	_trying += delta if not is_in else 0.0
	if _trying > TRY_SECONDS:
		_end("No answer from %s" % _address)
		return
	_silent += delta
	var now := Time.get_ticks_msec()
	while _line.get_available_packet_count() > 0:
		var bytes := _line.get_packet()
		bytes_received += bytes.size()
		_incoming.append([now + extra_delay * 500.0, bytes])
	while _incoming and _incoming[0][0] <= now and not _over:
		_silent = 0.0
		_read(_incoming.pop_front()[1])
	while _outgoing and _outgoing[0][0] <= now and not _over:
		_line.set_target_peer(1)
		_line.put_packet(_outgoing.pop_front()[1])
	if is_in and _silent > SILENCE_SECONDS:
		_end("The match stopped answering")


func _send(bytes: PackedByteArray) -> void:
	if extra_delay > 0.0:
		_outgoing.append([Time.get_ticks_msec() + extra_delay * 500.0, bytes])
	else:
		_line.set_target_peer(1)
		_line.put_packet(bytes)


func _end(why: String) -> void:
	if not _over:
		leave()
		is_in = false
		ended.emit(why)


func _read(bytes: PackedByteArray) -> void:
	var from := Wire.open(bytes)
	var kind := from.get_u8()
	match kind:
		Wire.ToGame.WELCOME:
			_enter(from)
		Wire.ToGame.REFUSED:
			_end(from.get_utf8_string())
		Wire.ToGame.GO when not is_in:
			_go_on(from)
		Wire.ToGame.QUEUE when not is_in:
			_trying = 0.0
			told.emit(from.get_utf8_string())
		Wire.ToGame.JOINED when is_in:
			_introduce(from)
		Wire.ToGame.LEFT when is_in:
			_forget(from.get_u8())
		Wire.ToGame.SNAPSHOT when is_in:
			_take_snapshot(from)
		_ when is_in:
			_take_event(kind, from)


## The matchmaker found a match.
func _go_on(from: StreamPeerBuffer) -> void:
	var port := from.get_u16()
	var address := from.get_utf8_string()
	_ticket = from.get_utf8_string()
	_line.close()
	_incoming.clear()
	_outgoing.clear()
	_trying = 0.0
	_address = address.replace("{port}", str(port)) if address else with_port(_address, port)
	_connect()


func _enter(from: StreamPeerBuffer) -> void:
	_ahead = from.get_u32() - _clock
	_shown = _clock + _ahead - BEHIND
	id = from.get_u8()
	me.share_luck(from.get_u32())
	for number in from.get_u8():
		var kind: CarModel = Garage.KINDS[from.get_u8()]
		var place := Wire.get_point(from)
		var car := garage.add_car(kind, Transform3D(Basis(Vector3.UP, Wire.get_angle(from)), place))
		car.show_view(Wire.get_car(from), 0.0)
	fighters[id] = me
	is_in = true
	for i in from.get_u8():
		_introduce(from)
	joined.emit()


func _introduce(from: StreamPeerBuffer) -> void:
	var who := from.get_u8()
	var title := from.get_utf8_string()
	var person := from.get_utf8_string()
	var eliminations := from.get_u16()
	var alive := from.get_u8() == 1
	var view := Wire.get_fighter(from, garage.cars)
	var fighter := me
	if who != id:
		fighter = preload("res://match/fighter.tscn").instantiate()
		fighter.listens_to_keys = false
		fighter.decides = false
		fighter.person = person
		get_parent().add_child(fighter)
		fighter.title = title
		fighters[who] = fighter
	fighter.place(Transform3D(Basis(Vector3.UP, view.yaw), view.position))
	skirmish.join(fighter, true)
	skirmish.eliminations[fighter] = eliminations
	garage.join(fighter)
	if who != id:
		fighter.show_view(view, 0.0)
		someone_joined.emit(fighter)
	if not alive:
		fighter.sit_out()


func _forget(who: int) -> void:
	var fighter: Fighter = fighters.get(who)
	if not fighter or fighter == me:
		return
	fighters.erase(who)
	rounds.dismiss(fighter)
	garage.leave(fighter)
	skirmish.leave(fighter)
	fighter.queue_free()


# Others

func _take_snapshot(from: StreamPeerBuffer) -> void:
	var snapshot := Wire.Snapshot.new()
	snapshot.tick = from.get_u32()
	var own := Wire.get_own(from)
	for i in from.get_u8():
		var who := from.get_u8()
		snapshot.fighters[who] = Wire.get_fighter(from, garage.cars)
	for i in from.get_u8():
		var number := from.get_u8()
		snapshot.cars[number] = Wire.get_car(from)
	if _snapshots: # A car that is not mentioned stayed as it was
		snapshot.cars.merge(_snapshots[-1].cars)
	_snapshots.append(snapshot)
	# The quickest message shows best how late it is there; a slow one says little
	var ahead := float(snapshot.tick - _clock)
	_ahead = ahead if ahead > _ahead or _ahead - ahead > 60.0 else lerpf(_ahead, ahead, 0.02)
	_correct(own)


func _show_others(delta: float) -> void:
	_shown = maxf(_shown, _clock + _ahead - BEHIND)
	while _events and _events[0][0] <= _shown:
		_events.pop_front()[1].call()
	while _snapshots.size() > 2 and _snapshots[1].tick <= _shown:
		_snapshots.pop_front()
	if _snapshots.is_empty():
		return
	var before := _snapshots[0]
	var after := _snapshots[mini(1, _snapshots.size() - 1)]
	var share := 0.0
	if after.tick > before.tick:
		share = clampf((_shown - before.tick) / (after.tick - before.tick), 0.0, 1.0)
	for number: int in after.cars:
		var car := garage.cars[number]
		var last: CarView = before.cars.get(number, after.cars[number])
		if last.position.distance_to(after.cars[number].position) > 6.0:
			last = after.cars[number] # A new car in place of a wreck
		var view := CarView.between(last, after.cars[number], share)
		if car == me.car:
			car.show_strength(view)
		else:
			car.show_view(view, delta)
	for who: int in after.fighters:
		if fighters.has(who):
			var last: FighterView = before.fighters.get(who, after.fighters[who])
			if last.position.distance_to(after.fighters[who].position) > 6.0:
				last = after.fighters[who]
			fighters[who].show_view(FighterView.between(last, after.fighters[who], share), delta)


## What concerns me happens at once, the rest when the others are shown at that moment.
func _take_event(kind: int, from: StreamPeerBuffer) -> void:
	var tick := from.get_u32()
	match kind:
		Wire.ToGame.FIRED:
			var who := from.get_u8()
			var gun := from.get_u8()
			var strikes := Wire.get_strikes(from)
			_later(tick, func() -> void:
				if fighters.has(who):
					fighters[who].take_gun(gun)
					fighters[who].character.show_shot()
					fighters[who].fired.emit(fighters[who], strikes))
		Wire.ToGame.STRUCK:
			var victim: Fighter = fighters.get(from.get_u8())
			var amount := from.get_half()
			if victim:
				me.struck.emit(victim, amount, from.get_u8() == 1)
		Wire.ToGame.STRUCK_CAR:
			me.struck_car.emit(null)
		Wire.ToGame.HURT:
			var who := from.get_u8()
			var amount := from.get_half()
			var where := Wire.get_point(from)
			var show := func() -> void:
				if fighters.has(who):
					fighters[who].health.hurt.emit(amount, where)
			if who == id:
				show.call()
			else:
				_later(tick, show)
		Wire.ToGame.OUT:
			var who := from.get_u8()
			var by := from.get_u8()
			var place := from.get_u8()
			var show := func() -> void:
				if fighters.has(who):
					rounds.hear_place(fighters[who], place)
					fighters[who].go_down(fighters.get(by))
			if who == id or by == id:
				show.call()
			else:
				_later(tick, show)
		Wire.ToGame.BACK:
			var who := from.get_u8()
			var place := Wire.get_point(from)
			var where := Transform3D(Basis(Vector3.UP, Wire.get_angle(from)), place)
			var show := func() -> void:
				if fighters.has(who):
					if rounds.phase == Round.Phase.PLAYING: # Only at its start
						skirmish.eliminations[fighters[who]] = 0
					skirmish.bring_back(fighters[who], where)
			if who == id:
				_slip = Vector3.ZERO
				show.call()
			else:
				_later(tick, show)
		Wire.ToGame.CRASHED:
			var number := from.get_u8()
			var speed := from.get_half()
			var where := Wire.get_point(from)
			_later(tick, func() -> void: garage.cars[number].crashed.emit(speed, where))
		Wire.ToGame.EXPLODED:
			var number := from.get_u8()
			_later(tick, func() -> void: garage.exploded.emit(garage.cars[number]))
		Wire.ToGame.HEALED:
			var who := from.get_u8()
			if fighters.has(who):
				fighters[who].healed.emit()
		Wire.ToGame.ROUND:
			Wire.get_round(from, rounds, fighters)
		Wire.ToGame.LOOT:
			loot.clear()
			for i in from.get_u16():
				loot.put(Wire.get_item(from))
		Wire.ToGame.APPEARED:
			loot.put(Wire.get_item(from))
		Wire.ToGame.TAKEN:
			var item := from.get_u16()
			var by := from.get_u8()
			if by == id:
				loot.take_away(item, me)
			else:
				_later(tick, func() -> void: loot.take_away(item, fighters.get(by)))


func _later(tick: int, what: Callable) -> void:
	_events.append([tick, what])


# My own fighter

func _obey(delta: float) -> void:
	var done := Done.new()
	done.order = Wire.Order.new()
	_number += 1
	done.order.number = _number
	done.order.seen = _shown
	done.order.input = Wire.rounded(read_input.call())
	me.step(done.order.input, delta)
	_note(done)
	_history.append(done)
	if _history.size() > LONGEST_HISTORY:
		_history.pop_front()
	_sent_at[_number] = Time.get_ticks_msec()
	_unsent.append(done.order)
	if _unsent.size() >= ORDERS_PER_MESSAGE:
		_send(Wire.inputs(_unsent))
		_unsent.clear()


func _note(done: Done) -> void:
	done.car = me.car
	done.motion = me.car.motion() if me.car else me.motion()
	done.arsenal = me.arsenal.state()


func _correct(own: Wire.Own) -> void:
	if me.health.alive():
		me.health.health = own.health if own.health > 0.0 else me.health.health # The end comes as an event
		me.health.shield = own.shield
		me.health.safe_left = own.safe_left
	if own.answered == 0:
		return
	if _sent_at.has(own.answered):
		answer_seconds = lerpf(answer_seconds, (Time.get_ticks_msec() - _sent_at[own.answered]) / 1000.0, 0.1)
	for number: int in _sent_at.keys():
		if number <= own.answered:
			_sent_at.erase(number)
	while _history and _history[0].order.number <= own.answered:
		_answered = _history.pop_front()
	var then := _answered if _answered and _answered.order.number == own.answered else null
	var car: Car = garage.cars[own.car] if own.car < garage.cars.size() else null
	if then and then.car == car and _is_same(then.motion, own.motion, car != null) and _is_same_arsenal(then.arsenal, own.arsenal):
		return

	corrections += 1
	if then: # From now on the server's word is what happened
		then.car = car
		then.motion = own.motion
		then.arsenal = own.arsenal
	var before := me.global_position + _slip
	if car != me.car:
		if me.car:
			me.get_out(me.car.global_transform)
		if car and me.health.alive():
			me.get_in(car)
	if me.car:
		me.car.set_motion(own.motion)
	elif car == null:
		me.set_motion(own.motion)
	var gun := me.arsenal.current
	me.arsenal.set_state(own.arsenal)
	for done in _history:
		me.replay(done.order.input, 1.0 / Wire.TICKS)
		_note(done)
	if me.arsenal.current != gun:
		me.show_gun()
	_slip = before - me.global_position
	if _slip.length() > TOO_FAR_TO_HIDE:
		_slip = Vector3.ZERO
		me.reset_physics_interpolation()


func _is_same(a: PackedFloat32Array, b: PackedFloat32Array, in_car: bool) -> bool:
	if a.size() != b.size():
		return false
	var place := Vector3(a[0], a[1], a[2]).distance_to(Vector3(b[0], b[1], b[2]))
	var speed := Vector3(a[3], a[4], a[5]).distance_to(Vector3(b[3], b[4], b[5]))
	if place > PLACE_DIFFERS or speed > SPEED_DIFFERS:
		return false
	return not in_car or absf(angle_difference(a[6], b[6])) < TURN_DIFFERS


func _is_same_arsenal(a: PackedFloat32Array, b: PackedFloat32Array) -> bool:
	for i in a.size():
		if absf(a[i] - b[i]) > 0.02:
			return false
	return a.size() == b.size()


## Shows a correction as a quick glide instead of a jerk.
func _hide_slip(delta: float) -> void:
	_slip = _slip.lerp(Vector3.ZERO, 1.0 - exp(-HIDE_RATE * delta))
	var looks: Node3D = me.car.looks if me.car else me.character
	looks.position = looks.get_parent_node_3d().global_basis.inverse() * _slip
