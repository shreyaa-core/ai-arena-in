extends TestCase
## People and cars together: getting in and out, shots, running over and explosions.

const DELTA := 1.0 / 60.0

var world: Node3D
var garage: Garage
var car: Car
var me: Fighter
var other: Fighter


func test_get_in_drive_and_get_out() -> void:
	await _open()
	equal(garage.car_near(other), null, "nobody gets into a car 30 m away")
	equal(garage.car_near(me), car, "the car beside me")
	_press_interact(me)
	equal(me.car, car, "sits in it")
	check(not me.visible and me.collision_layer == 0, "cannot be seen or bumped into")
	equal(garage.car_near(other), null, "a taken car is not offered")
	var input := PlayerInput.new()
	input.move = Vector2(0, -1)
	_step(me, input, 180)
	check(car.global_position.z < -15.0, "drives north, to %.0f" % car.global_position.z)
	check(me.global_position.distance_to(car.global_position) < 0.5, "and goes with it")
	_press_interact(me)
	equal(me.car, car, "does not jump out at speed")
	input.move = Vector2(0, 1)
	while car.speed() > 1.0:
		_step(me, input, 1)
	await tree.physics_frame
	_press_interact(me)
	equal(me.car, null, "gets out when slow")
	check(me.visible and me.collision_layer == Fighter.LAYER, "visible and solid again")
	var side := car.global_transform.affine_inverse() * me.global_position
	check(side.x > 1.2 and side.x < 2.2, "stands at the driver's door on the right: %s" % side)
	check(absf(me.global_position.y) < 0.2, "on the ground")
	_close()


func test_never_gets_out_into_a_wall() -> void:
	await _open()
	_box(Vector3(1.6, 2, 0), Vector3(0.4, 4, 12)) # Right beside the driver's door
	await tree.physics_frame
	await tree.physics_frame
	me.get_in(car)
	garage.let_out(me)
	check(me.global_position.x < -1.0, "gets out on the other side: %s" % me.global_position)
	_box(Vector3(-1.6, 2, 0), Vector3(0.4, 4, 12))
	_box(Vector3(0, 2, -3.3), Vector3(6, 4, 0.4))
	_box(Vector3(0, 2, 3.4), Vector3(6, 4, 0.4))
	me.place(Transform3D(Basis(), Vector3(0, 0, 20)))
	await tree.physics_frame
	await tree.physics_frame
	me.get_in(car)
	garage.let_out(me)
	check(absf(me.global_position.x) < 0.5 and me.global_position.y > 1.3, "or climbs onto the roof: %s" % me.global_position)
	_close()


func test_shots_wear_down_the_car_and_reach_the_driver() -> void:
	await _open()
	other.get_in(car)
	var before := other.health.health + other.health.shield
	var struck := [0]
	me.struck_car.connect(func(_car: Car) -> void: struck[0] += 1)
	me.place(Transform3D(Basis(), Vector3(0, 0.05, 25)))
	await tree.physics_frame
	await tree.physics_frame
	var input := PlayerInput.new()
	input.aim = true
	input.pitch = -0.035
	_step(me, input, 40)
	input.fire = true
	_step(me, input, 60)
	check(struck[0] >= 5, "hits: %d" % struck[0])
	var lost := car.model.strength - car.strength
	check(lost > 150.0, "the car loses %.0f" % lost)
	var hurt := before - other.health.health - other.health.shield
	check(absf(hurt - lost * Garage.DRIVER_SHARE) < 1.0, "the driver loses %.0f of %.0f" % [hurt, lost])
	_close()


func test_running_people_over() -> void:
	await _open()
	other.place(Transform3D(Basis(), Vector3(0, 0.05, -40)))
	me.get_in(car)
	await tree.physics_frame
	await tree.physics_frame
	var hits: Array[float] = []
	me.struck.connect(func(_who: Fighter, amount: float, _head: bool) -> void: hits.append(amount))
	var input := PlayerInput.new()
	input.move = Vector2(0, -1)
	for i in 60 * 5:
		_step(me, input, 1)
		other.step(PlayerInput.new(), DELTA)
		if i % 10 == 0:
			await tree.physics_frame
	equal(hits.size(), 1, "hit once, not at every step")
	if hits:
		check(hits[0] > 80.0, "loses %.0f" % hits[0])
	check(other.global_position.distance_to(Vector3(0, 0, -40)) > 1.0, "is thrown aside")
	_close()


func test_explosion_hurts_those_near_it_and_the_car_returns() -> void:
	await _open()
	var out: Array[Array] = []
	other.eliminated.connect(func(who: Fighter, by: Fighter) -> void: out.append([who, by]))
	other.get_in(car)
	var second := garage.add_car(Garage.KINDS[1], Transform3D(Basis(), Vector3(0, 0, -5.5)))
	second.set_physics_process(false)
	me.place(Transform3D(Basis(), Vector3(5, 0.05, 0)))
	await tree.physics_frame
	await tree.physics_frame
	car.take(1000.0, me, me.eyes())
	check(car.fire_left > 0.0, "burns")
	other.health.restore()
	for i in roundi(Car.FIRE_SECONDS / DELTA) + 2:
		car.step(DELTA)
	check(car.is_wreck, "explodes")
	equal(out, [[other, me]], "the driver is out, and I get the credit")
	equal(other.car, null, "and lies beside the wreck")
	check(me.health.health < 100.0 and me.health.alive(), "5 m away it hurts: %.0f left" % me.health.health)
	check(second.strength < second.model.strength, "the next car is damaged too")
	equal(garage.car_near(me), null, "nobody gets into a wreck")

	me.place(Transform3D(Basis(), Vector3(0, 0.05, 30)))
	other.place(Transform3D(Basis(), Vector3(0, 0.05, 40)))
	second.place(Transform3D(Basis(), Vector3(20, 0, 0)))
	garage._physics_process(Garage.NEW_AFTER - 1.0)
	check(car.is_wreck, "not back too early")
	garage._physics_process(1.1)
	check(car.is_free() and car.strength == car.model.strength, "a new car stands there")
	_close()


func _press_interact(who: Fighter) -> void:
	var input := PlayerInput.new()
	input.interact = true
	who.step(input, DELTA)
	who.step(input, DELTA) # Holding the key does not get out again
	who.step(PlayerInput.new(), DELTA)


func _step(who: Fighter, input: PlayerInput, times: int) -> void:
	for i in times:
		who.step(input, DELTA)
		if who.car != car: # A driver steps the car
			car.step(DELTA)


func _open() -> void:
	world = Node3D.new()
	tree.root.add_child(world)
	_box(Vector3(0, -0.5, 0), Vector3(600, 1, 600))
	garage = Garage.new()
	world.add_child(garage)
	garage.set_physics_process(false)
	car = garage.add_car(Garage.KINDS[0], Transform3D())
	car.set_physics_process(false)
	me = _add(Vector3(1.9, 0.05, 0))
	other = _add(Vector3(30, 0.05, 0))
	await tree.physics_frame
	await tree.physics_frame


func _close() -> void:
	world.free()


func _add(where: Vector3) -> Fighter:
	var fighter: Fighter = load("res://match/fighter.tscn").instantiate()
	fighter.listens_to_keys = false
	fighter.person = "vikram"
	fighter.position = where
	world.add_child(fighter)
	garage.join(fighter)
	return fighter


func _box(centre: Vector3, size: Vector3) -> void:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = size
	body.add_child(shape)
	body.position = centre
	world.add_child(body)
