extends TestCase
## The messages: what goes in comes out, and nonsense does no harm.


func test_orders_survive_the_trip() -> void:
	var order := Wire.Order.new()
	order.number = 123456
	order.seen = 1234.5
	order.input = PlayerInput.new()
	order.input.move = Vector2(-1, 0)
	order.input.yaw = 3.0
	order.input.pitch = -0.7
	order.input.jump = true
	order.input.fire = true
	order.input.interact = true
	order.input.slot = 3
	var both: Array[Wire.Order] = [order, order]
	var from := Wire.open(Wire.inputs(both))
	from.get_u8()
	var read := Wire.read_inputs(from)
	equal(read.size(), 2, "orders")
	var input := read[1].input
	equal([read[1].number, read[1].seen, input.move, input.slot], [123456, 1234.5, Vector2(-1, 0), 3], "values")
	check(absf(input.yaw - 3.0) < 0.001 and absf(input.pitch + 0.7) < 0.001, "angles %.4f and %.4f" % [input.yaw, input.pitch])
	equal([input.jump, input.crouch, input.sprint, input.walk, input.fire, input.aim, input.reload, input.interact],
		[true, false, false, false, true, false, false, true], "keys")
	var again := Wire.rounded(input)
	equal([again.move, again.yaw, again.pitch], [input.move, input.yaw, input.pitch], "rounding twice changes nothing")


func test_impossible_wishes_are_cut_back() -> void:
	var out := Wire.begin(Wire.ToServer.INPUTS)
	out.put_u32(1)
	out.put_float(INF)
	out.put_8(127)
	out.put_8(-128)
	out.put_16(32767)
	out.put_16(32767) # Looking straight backwards over the head
	for i in 5:
		out.put_u8(255)
	var from := Wire.open(out.data_array)
	from.get_u8()
	var order := Wire.read_inputs(from)[0]
	check(order.input.move.length() <= 1.001, "nobody runs faster diagonally")
	check(order.input.pitch <= CameraRig.HIGHEST, "nobody looks further up than the camera can")
	equal(order.seen, 0.0, "endless numbers are dropped")


func test_views_survive_the_trip() -> void:
	var cars: Array[Car] = [Car.new(), Car.new()]
	var view := FighterView.new()
	view.position = Vector3(512.25, 1.5, -333.125)
	view.velocity = Vector3(1, -2, 7)
	view.yaw = -2.0
	view.crouching = true
	view.grounded = false
	view.gun = 4
	view.reload = 0.5
	view.car = cars[1]
	var out := StreamPeerBuffer.new()
	Wire.put_fighter(out, view, cars)
	var read := Wire.get_fighter(Wire.open(out.data_array), cars)
	equal([read.position, read.velocity, read.crouching, read.grounded, read.gun, read.car],
		[view.position, view.velocity, true, false, 4, cars[1]], "fighter")
	check(absf(read.reload - 0.5) < 0.01 and absf(read.yaw + 2.0) < 0.001, "reload and direction")
	check(out.get_size() < 32, "a fighter takes %d bytes" % out.get_size())

	var seen := CarView.new()
	seen.position = Vector3(-1, 0, 900)
	seen.velocity = Vector3(20, 0, 5)
	seen.heading = 1.0
	seen.fire_left = 3.9
	seen.strength = 0.0
	out = StreamPeerBuffer.new()
	Wire.put_car(out, seen)
	var car := Wire.get_car(Wire.open(out.data_array))
	equal([car.position, car.velocity, car.strength, car.is_wreck], [seen.position, seen.velocity, 0.0, false], "car")
	check(car.fire_left > 3.8 and car.fire_left < 4.0, "fire")
	for one in cars:
		one.free()


func test_addresses() -> void:
	for pair: Array in [
		["", "ws://127.0.0.1:4190"], [" 192.168.1.20 ", "ws://192.168.1.20:4190"], ["host:5000", "ws://host:5000"],
		["wss://example.org/match", "wss://example.org/match"],
	]:
		equal(MatchClient.full_address(pair[0]), pair[1], "address for '%s'" % pair[0])
