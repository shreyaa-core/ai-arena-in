extends TestCase
## Cars in a small made-up place: speed, brakes, turning, kerbs, ramps and walls.

const DELTA := 1.0 / 60.0

var world: Node3D
var car: Car


func test_speeds_up_brakes_and_reverses() -> void:
	for kind: String in ["taxi", "hatchback", "suv", "police", "sports"]:
		await _open(kind)
		_drive(1.0, 0.0, 3.0)
		check(car.speed() > car.model.acceleration * 2.0, "%s after 3 s: %.1f m/s" % [kind, car.speed()])
		_drive(1.0, 0.0, 17.0)
		check(absf(car.speed() - car.model.top_speed) < 1.0, "%s: top speed %.1f, expected %.1f" % [kind, car.speed(), car.model.top_speed])
		check(absf(car.global_position.x) < 0.01, "%s keeps straight" % kind)
		check(absf(car.global_position.y) < 0.02, "%s stays on the ground, at %.3f" % [kind, car.global_position.y])
		var from := car.global_position
		var steps := 0
		while car.speed() > 0.5 and steps < 600:
			_drive(-1.0, 0.0, DELTA)
			steps += 1
		var needed := from.distance_to(car.global_position)
		var expected := pow(car.model.top_speed, 2.0) / 2.0 / Car.BRAKES
		check(absf(needed - expected) < 2.0, "%s brakes within %.1f m, expected %.1f" % [kind, needed, expected])
		_drive(-1.0, 0.0, 3.0)
		check(absf(car.speed() + Car.REVERSE_SPEED) < 0.3, "%s in reverse: %.1f" % [kind, car.speed()])
		_close()


func test_turns_the_way_it_is_steered() -> void:
	await _open()
	_drive(1.0, 0.0, 2.0)
	_drive(0.4, 1.0, 1.0)
	check(car.heading < -0.4, "turns right: %.2f" % car.heading)
	check(car.global_position.x > 1.0, "moves right")
	equal(car.sliding, 0.0, "does not slide without the handbrake")
	_drive(0.4, -1.0, 2.5)
	check(car.heading > 0.0, "turns left again")
	car.place(Transform3D())
	_drive(-1.0, 1.0, 2.0)
	check(car.heading > 0.2, "in reverse the nose goes the other way")
	_close()


func test_turning_circle_fits_the_streets() -> void:
	await _open()
	_drive(0.25, 1.0, 1.0)
	var widest := 0.0
	var from := car.global_position
	for i in 60 * 12:
		_drive(0.12 if car.speed() < 4.0 else 0.0, 1.0, DELTA)
		widest = maxf(widest, from.distance_to(car.global_position))
	check(widest > 6.0 and widest < 11.5, "turning circle %.1f m" % widest)
	_close()


func test_the_handbrake_makes_it_slide() -> void:
	await _open("sports")
	_drive(1.0, 0.0, 3.0)
	var slid := 0.0
	for i in 40:
		_drive(0.5, 1.0, DELTA, true)
		slid = maxf(slid, car.sliding)
	check(slid > 3.0, "slides sideways at %.1f m/s" % slid)
	_drive(0.0, 0.0, 1.5)
	equal(car.sliding, 0.0, "holds the road again")
	_close()


func test_climbs_kerbs_and_ramps() -> void:
	await _open()
	_box(Vector3(0, 0.05, -40), Vector3(30, 0.1, 20))
	await tree.physics_frame
	var highest := 0.0
	for i in 60 * 9:
		_drive(0.5 if car.speed() < 10.0 else 0.0, 0.0, DELTA)
		highest = maxf(highest, car.global_position.y)
	check(car.global_position.z < -55.0, "gets across the pavement, to %.0f" % car.global_position.z)
	check(highest > 0.09 and highest < 0.2, "rises %.2f m on a 10 cm kerb" % highest)
	check(absf(car.global_position.y) < 0.03, "and comes down again: %.2f" % car.global_position.y)
	equal(car.strength, car.model.strength, "a kerb does no damage")

	var slope := atan2(5.6, 60.0) # Twice as steep as the flyover's
	var ramp := _box(Vector3(60, 50.0 * sin(slope), -40), Vector3(8, 0.4, 100))
	ramp.rotation.x = slope
	car.place(Transform3D(Basis(), Vector3(60, 0, 18)))
	await tree.physics_frame
	await tree.physics_frame
	var off := 0.0
	for i in 60 * 9:
		_drive(1.0 if car.speed() < 14.0 else 0.0, 0.0, DELTA)
		if car.global_position.z < 0.0 and car.global_position.z > -80.0:
			var surface := 50.0 * sin(slope) + (-40.0 - car.global_position.z) * tan(slope) + 0.2 / cos(slope)
			off = maxf(off, absf(car.global_position.y - surface))
	check(car.global_position.z < -60.0, "drives up the ramp, to %.0f" % car.global_position.z)
	check(off < 0.06, "stays on the ramp, %.2f m off" % off)
	_close()


func test_walls_stop_it_and_hurt_it() -> void:
	await _open()
	_box(Vector3(0, 2, -45), Vector3(40, 4, 1))
	await tree.physics_frame
	var crashes: Array[float] = []
	car.crashed.connect(func(speed: float, _where: Vector3) -> void: crashes.append(speed))
	_drive(1.0, 0.0, 6.0)
	check(car.global_position.z > -42.6, "does not enter the wall: %.2f" % car.global_position.z)
	check(crashes.size() > 0 and crashes[0] > 12.0, "crashes")
	var lost := car.model.strength - car.strength
	check(lost > 80.0 and lost < 250.0, "loses %.0f of its strength" % lost)
	check(crashes.size() < 4, "one crash counts once, not %d times" % crashes.size())
	_drive(-1.0, 0.0, 2.0)
	check(car.global_position.z > -40.0, "can back away")

	car.restore()
	car.place(Transform3D(Basis(Vector3.UP, -1.2), Vector3(-15, 0, -40))) # Shallow
	_drive(1.0, 0.0, 3.0)
	check(car.speed() > 5.0, "scrapes along the wall at %.1f m/s" % car.speed())
	check(absf(car.heading) > 1.3, "and turns along it: %.2f" % car.heading)
	_close()


func test_pushes_other_cars() -> void:
	await _open()
	var other := _add("suv", Transform3D(Basis(Vector3.UP, 0.3), Vector3(0, 0, -30)))
	for i in 60:
		other.step(DELTA)
	check(other.is_resting(), "a parked car rests")
	await tree.physics_frame
	_drive(1.0, 0.0, 2.6)
	var most := 0.0
	for i in 90:
		_drive(0.0, 0.0, DELTA)
		other.step(DELTA)
		most = maxf(most, other.velocity.length())
	check(most > 3.0, "the other car is shoved at %.1f m/s" % most)
	check(other.strength < other.model.strength, "and damaged")
	for i in 240:
		other.step(DELTA)
	check(other.is_resting(), "and comes to rest")
	_close()


func test_burns_then_becomes_a_wreck_then_returns() -> void:
	await _open()
	var told: Array[String] = []
	car.caught_fire.connect(func() -> void: told.append("fire"))
	car.wrecked.connect(func() -> void: told.append("wreck"))
	_drive(1.0, 0.0, 2.0)
	car.take(car.model.strength + 10.0, null, Vector3.ZERO)
	equal(told, ["fire"], "burns first")
	check(not car.is_free(), "nobody may get in")
	_drive(1.0, 0.0, Car.FIRE_SECONDS + 0.1)
	equal(told, ["fire", "wreck"], "then explodes")
	check(car.speed() < 5.0, "a burning car does not speed up")
	car.restore()
	check(car.strength == car.model.strength and not car.is_wreck, "as good as new")
	check(car.global_position.length() < 0.01, "back where it was parked")
	_close()


func _drive(throttle: float, steering: float, seconds: float, handbrake := false) -> void:
	for i in roundi(seconds / DELTA):
		car.throttle = throttle
		car.steering = steering
		car.handbrake = handbrake
		car.step(DELTA)


func _open(kind := "taxi") -> void:
	world = Node3D.new()
	tree.root.add_child(world)
	_box(Vector3(0, -0.5, 0), Vector3(2000, 1, 2000))
	car = _add(kind, Transform3D())
	car.driver = world
	await tree.physics_frame
	await tree.physics_frame


func _close() -> void:
	world.free()


func _add(kind: String, where: Transform3D) -> Car:
	var added: Car = load("res://vehicles/car.tscn").instantiate()
	added.model = load("res://vehicles/models/%s.tres" % kind)
	added.transform = where
	world.add_child(added)
	added.set_physics_process(false)
	return added


func _box(centre: Vector3, size: Vector3) -> StaticBody3D:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = size
	body.add_child(shape)
	body.position = centre
	world.add_child(body)
	return body
