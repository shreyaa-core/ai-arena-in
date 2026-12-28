class_name Wire
extends RefCounted
## The messages between the game and the match server, as bytes. Both sides use this
## file, so a change here needs a higher VERSION; older games are then turned away.

const VERSION := 3
const PORT := 4190
const TICKS := 60 # Physics steps per second, on both sides
const TICKS_PER_SNAPSHOT := 3
const MAX_FIGHTERS := 10
const NAME_LENGTH := 16
const NOBODY := 255
const LARGEST_FROM_GAME := 1200 # Bytes. Anything longer is not from this game

enum ToServer { HELLO = 1, INPUTS, REPORT }
enum ToGame {
	WELCOME = 1, REFUSED, JOINED, LEFT, SNAPSHOT, FIRED, STRUCK, STRUCK_CAR, HURT, OUT, BACK, CRASHED, EXPLODED,
	ROUND, LOOT, APPEARED, TAKEN, HEALED, GO, QUEUE,
}

const INPUT_BYTES := 19


## A PlayerInput with its number and the moment the player saw when making it.
class Order:
	var number := 0
	var seen := 0.0 ## Tick of the server at which the others are shown
	var input: PlayerInput


## What the server knows about the fighter of the player it is sent to.
class Own:
	var answered := 0 ## Number of the last order the server has carried out
	var car := NOBODY
	var health := 0.0
	var shield := 0.0
	var safe_left := 0.0
	var motion: PackedFloat32Array = [] ## Of the fighter, or of the car they drive
	var arsenal: PackedFloat32Array = []


class Snapshot:
	var tick := 0
	var own: Own
	var fighters := {} ## Id -> FighterView
	var cars := {} ## Number -> CarView, only those that changed


static func begin(kind: int) -> StreamPeerBuffer:
	var out := StreamPeerBuffer.new()
	out.put_u8(kind)
	return out


static func open(bytes: PackedByteArray) -> StreamPeerBuffer:
	var from := StreamPeerBuffer.new()
	from.data_array = bytes
	return from


static func put_point(out: StreamPeerBuffer, point: Vector3) -> void:
	out.put_float(point.x)
	out.put_float(point.y)
	out.put_float(point.z)


static func get_point(from: StreamPeerBuffer) -> Vector3:
	var x := from.get_float()
	var y := from.get_float()
	return Vector3(x, y, from.get_float())


## Shorter, for speeds and small distances.
static func put_way(out: StreamPeerBuffer, way: Vector3) -> void:
	out.put_half(way.x)
	out.put_half(way.y)
	out.put_half(way.z)


static func get_way(from: StreamPeerBuffer) -> Vector3:
	var x := from.get_half()
	var y := from.get_half()
	return Vector3(x, y, from.get_half())


static func put_angle(out: StreamPeerBuffer, radians: float) -> void:
	out.put_16(roundi(wrapf(radians, -PI, PI) / PI * 32767.0))


static func get_angle(from: StreamPeerBuffer) -> float:
	return from.get_16() / 32767.0 * PI


## 0 to 1.
static func put_share(out: StreamPeerBuffer, share: float) -> void:
	out.put_u8(roundi(clampf(share, 0.0, 1.0) * 255.0))


static func get_share(from: StreamPeerBuffer) -> float:
	return from.get_u8() / 255.0


static func put_numbers(out: StreamPeerBuffer, numbers: PackedFloat32Array) -> void:
	out.put_u8(numbers.size())
	for number in numbers:
		out.put_float(number)


static func get_numbers(from: StreamPeerBuffer) -> PackedFloat32Array:
	var numbers: PackedFloat32Array = []
	for i in from.get_u8():
		numbers.append(from.get_float())
	return numbers


## A text from outside, or nothing when its length makes no sense.
static func read_text(from: StreamPeerBuffer, longest := 64) -> String:
	if from.get_available_bytes() < 4:
		return ""
	var length := from.get_u32()
	if length > longest or length > from.get_available_bytes():
		return ""
	return (from.get_data(length)[1] as PackedByteArray).get_string_from_utf8()


static func wrong_version(version: int) -> String:
	return "This game is version %d, the match needs %d" % [version, VERSION]


## Arguments that start this same program again without a window, with `more` after `--`.
static func program(more: PackedStringArray) -> PackedStringArray:
	var arguments: PackedStringArray = ["--headless"]
	if OS.has_feature("editor"):
		arguments.append_array(["--path", ProjectSettings.globalize_path("res://")])
	arguments.append("--")
	return arguments + more


## `ticket` comes from a matchmaker; a match without one lets everybody in.
static func hello(title: String, person: String, ticket := "", player_pass := "") -> PackedByteArray:
	var out := begin(ToServer.HELLO)
	out.put_u16(VERSION)
	out.put_utf8_string(title.strip_edges().left(NAME_LENGTH))
	out.put_utf8_string(person)
	out.put_utf8_string(ticket)
	out.put_utf8_string(player_pass)
	return out.data_array


static func inputs(orders: Array[Order]) -> PackedByteArray:
	var out := begin(ToServer.INPUTS)
	for order in orders:
		var input := order.input
		out.put_u32(order.number)
		out.put_float(order.seen)
		out.put_8(roundi(clampf(input.move.x, -1.0, 1.0) * 127.0))
		out.put_8(roundi(clampf(input.move.y, -1.0, 1.0) * 127.0))
		put_angle(out, input.yaw)
		put_angle(out, input.pitch)
		var keys := 0
		for wish: bool in [input.interact, input.reload, input.aim, input.fire, input.walk, input.sprint, input.crouch, input.jump]:
			keys = keys << 1 | int(wish)
		out.put_u8(keys)
		out.put_8(input.slot)
		out.put_u8(int(input.heal))
		out.put_16(0) # Kept for later keys
	return out.data_array


## Empty when the message is not one this game would send. Whatever a changed game
## might send, the result is harmless: only wishes, all within their limits.
static func read_inputs(from: StreamPeerBuffer) -> Array[Order]:
	var orders: Array[Order] = []
	if (from.get_size() - 1) % INPUT_BYTES != 0:
		return orders
	while from.get_available_bytes() >= INPUT_BYTES:
		var order := Order.new()
		order.number = from.get_u32()
		order.seen = from.get_float()
		if not is_finite(order.seen):
			order.seen = 0.0
		var input := PlayerInput.new()
		input.move = (Vector2(from.get_8(), from.get_8()) / 127.0).limit_length()
		input.yaw = get_angle(from)
		input.pitch = clampf(get_angle(from), CameraRig.LOWEST, CameraRig.HIGHEST)
		var keys := from.get_u8()
		input.jump = keys & 1
		input.crouch = keys & 2
		input.sprint = keys & 4
		input.walk = keys & 8
		input.fire = keys & 16
		input.aim = keys & 32
		input.reload = keys & 64
		input.interact = keys & 128
		input.slot = from.get_8()
		input.heal = from.get_u8() & 1
		from.get_16()
		order.input = input
		orders.append(order)
	return orders


## An input as the server will read it. The game uses this for its own steps, so that
## rounding never makes the two differ.
static func rounded(input: PlayerInput) -> PlayerInput:
	var order := Order.new()
	order.input = input
	var one: Array[Order] = [order]
	var from := open(inputs(one))
	from.seek(1)
	return read_inputs(from)[0].input


static func put_own(out: StreamPeerBuffer, own: Own) -> void:
	out.put_u32(own.answered)
	out.put_u8(own.car)
	out.put_float(own.health)
	out.put_float(own.shield)
	out.put_half(minf(own.safe_left, 99.0))
	put_numbers(out, own.motion)
	put_numbers(out, own.arsenal)


static func get_own(from: StreamPeerBuffer) -> Own:
	var own := Own.new()
	own.answered = from.get_u32()
	own.car = from.get_u8()
	own.health = from.get_float()
	own.shield = from.get_float()
	own.safe_left = from.get_half()
	own.motion = get_numbers(from)
	own.arsenal = get_numbers(from)
	return own


## `cars` gives a car its number, which is its place in that list.
static func put_fighter(out: StreamPeerBuffer, view: FighterView, cars: Array[Car]) -> void:
	out.put_u8(int(view.crouching) | int(view.grounded) << 1 | int(view.facing_view) << 2 | int(view.reload >= 0.0) << 3)
	put_point(out, view.position)
	put_way(out, view.velocity)
	put_angle(out, view.yaw)
	put_angle(out, view.pitch)
	out.put_u8(view.gun)
	put_share(out, view.reload)
	out.put_u8(cars.find(view.car) if view.car else NOBODY)


static func get_fighter(from: StreamPeerBuffer, cars: Array[Car]) -> FighterView:
	var view := FighterView.new()
	var flags := from.get_u8()
	view.crouching = flags & 1
	view.grounded = flags & 2
	view.facing_view = flags & 4
	view.position = get_point(from)
	view.velocity = get_way(from)
	view.yaw = get_angle(from)
	view.pitch = get_angle(from)
	view.gun = from.get_u8()
	var share := get_share(from)
	view.reload = share if flags & 8 else -1.0
	var number := from.get_u8()
	view.car = cars[number] if number < cars.size() else null
	return view


static func put_car(out: StreamPeerBuffer, view: CarView) -> void:
	put_point(out, view.position)
	put_way(out, view.velocity)
	put_angle(out, view.heading)
	put_angle(out, view.tilt.x)
	put_angle(out, view.tilt.z)
	out.put_8(roundi(clampf(view.steer, -1.0, 1.0) * 127.0))
	out.put_u8(clampi(roundi(view.sliding * 10.0), 0, 255))
	put_share(out, view.strength)
	out.put_u8(clampi(ceili(view.fire_left * 50.0), 0, 250))
	out.put_u8(int(view.is_wreck))


static func get_car(from: StreamPeerBuffer) -> CarView:
	var view := CarView.new()
	view.position = get_point(from)
	view.velocity = get_way(from)
	view.heading = get_angle(from)
	view.tilt.x = get_angle(from)
	view.tilt.z = get_angle(from)
	view.steer = from.get_8() / 127.0
	view.sliding = from.get_u8() / 10.0
	view.strength = get_share(from)
	view.fire_left = from.get_u8() / 50.0
	view.is_wreck = from.get_u8() == 1
	return view


static func put_strikes(out: StreamPeerBuffer, strikes: Array[Gunfire.Strike]) -> void:
	out.put_u8(strikes.size())
	for strike in strikes:
		out.put_u8(strike.kind)
		put_point(out, strike.point)
		for axis in 3:
			out.put_8(roundi(strike.normal[axis] * 127.0))


static func get_strikes(from: StreamPeerBuffer) -> Array[Gunfire.Strike]:
	var strikes: Array[Gunfire.Strike] = []
	for i in from.get_u8():
		var strike := Gunfire.Strike.new()
		strike.kind = from.get_u8() as Gunfire.Hit
		strike.point = get_point(from)
		var normal := Vector3(from.get_8(), from.get_8(), from.get_8())
		strike.normal = normal.normalized() if normal else Vector3.UP
		strikes.append(strike)
	return strikes


## `ids` finds the number of a fighter.
static func put_round(out: StreamPeerBuffer, the_round: Round, ids: Dictionary) -> void:
	out.put_u8(the_round.phase)
	out.put_u32(roundi(the_round.began * TICKS))
	out.put_u32(roundi(the_round.until * TICKS))
	var centres := the_round.zone.centres if the_round.zone else PackedVector2Array()
	out.put_u8(centres.size())
	for centre in centres:
		out.put_float(centre.x)
		out.put_float(centre.y)
	out.put_u8(the_round.results.size())
	for result in the_round.results:
		out.put_u8(ids.find_key(result.fighter) if result.fighter else NOBODY)
		out.put_utf8_string(result.title)
		out.put_u8(result.place)
		out.put_u16(result.eliminations)


static func get_round(from: StreamPeerBuffer, the_round: Round, fighters: Dictionary) -> void:
	var phase := from.get_u8() as Round.Phase
	var began := from.get_u32() / float(TICKS)
	var until := from.get_u32() / float(TICKS)
	var zone: Zone = null
	var count := from.get_u8()
	if count:
		zone = Zone.new()
		for i in count:
			var x := from.get_float()
			zone.centres.append(Vector2(x, from.get_float()))
	var results: Array[Dictionary] = []
	for i in from.get_u8():
		var fighter: Fighter = fighters.get(from.get_u8())
		var title := from.get_utf8_string()
		var place := from.get_u8()
		results.append({"fighter": fighter, "title": title, "place": place, "eliminations": from.get_u16()})
	the_round.hear(phase, began, until, zone, results)


static func put_item(out: StreamPeerBuffer, item: Loot.Item) -> void:
	out.put_u16(item.id)
	out.put_u8(item.kind)
	out.put_u8(item.gun)
	put_point(out, item.place)


static func get_item(from: StreamPeerBuffer) -> Loot.Item:
	var item := Loot.Item.new()
	item.id = from.get_u16()
	item.kind = from.get_u8() as Loot.Kind
	item.gun = from.get_u8()
	item.place = get_point(from)
	return item
