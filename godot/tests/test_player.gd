extends TestCase
## Moving a player with PlayerInput, on a small made-up course.

const DELTA := 1.0 / 60.0
const NORTH := Vector2(0, -1)

var world: Node3D
var player: Player


func test_speeds() -> void:
	await _open()
	for gait: Array in [["walk", Player.WALK], ["", Player.RUN], ["sprint", Player.SPRINT], ["crouch", Player.CROUCH]]:
		player.place(Transform3D())
		_hold(gait[0], NORTH, 60)
		var from := player.position
		_hold(gait[0], NORTH, 60)
		_near(from.distance_to(player.position), gait[1], 0.05, "metres in a second, '%s'" % gait[0])
		check(player.position.z < from.z, "forward is north")
	player.place(Transform3D())
	_hold("sprint", Vector2(1, 1), 60)
	_near(Vector2(player.velocity.x, player.velocity.z).length(), Player.RUN, 0.05, "no faster diagonally, no sprinting backwards")
	_hold("", Vector2.ZERO, 20)
	check(player.velocity.length() < 0.01, "stops when the keys are let go")
	_close()


func test_moves_and_turns_where_the_view_points() -> void:
	await _open()
	var input := PlayerInput.new()
	input.move = NORTH
	input.yaw = -PI / 2.0 # Looking east
	for i in 60:
		player.step(input, DELTA)
	check(player.position.x > 3.0 and absf(player.position.z) < 0.05, "went to %s, not east" % player.position)
	_near(player.rotation.y, -PI / 2.0, 0.02, "body turned east")
	_close()


func test_jump_height_and_one_jump_per_press() -> void:
	await _open()
	_hold("", Vector2.ZERO, 5)
	var highest := 0.0
	var landings := 0
	for i in 120:
		var was_up := not player.is_on_floor()
		_hold("jump", Vector2.ZERO, 1)
		highest = maxf(highest, player.position.y)
		landings += int(was_up and player.is_on_floor())
	_near(highest, Player.JUMP_METRES, 0.08, "jump height")
	equal(landings, 1, "jumps while the key stays down")
	_close()


func test_kerb_is_climbed_and_a_wall_is_not() -> void:
	await _open()
	_box(Vector3(0, 0.05, -10), Vector3(4, 0.1, 10)) # Kerb, 5 m ahead
	_box(Vector3(0, 0.6, -14), Vector3(4, 1.2, 1)) # Wall on top of it
	await tree.physics_frame
	for gait: String in ["walk", "", "sprint", "crouch"]:
		player.place(Transform3D())
		_hold(gait, NORTH, 600)
		_near(player.position.y, 0.1, 0.02, "height on the kerb, '%s'" % gait)
		_near(player.position.z, -13.5 + Player.RADIUS, 0.03, "stopped at the wall, '%s'" % gait)
	_close()


func test_stays_low_until_there_is_headroom() -> void:
	await _open()
	_box(Vector3(0, 2.4, -5), Vector3(4, 2, 4)) # Underside at 1.4 m, from z -3 to -7
	await tree.physics_frame
	_hold("", NORTH, 240)
	_near(player.position.z, -3.0 + Player.RADIUS, 0.06, "too tall to walk in")
	_hold("crouch", NORTH, 120)
	check(player.position.z < -4.0, "crouches in, now at %s" % player.position)
	_hold("", Vector2.ZERO, 30)
	check(player.crouching, "cannot stand up inside")
	_hold("", NORTH, 240)
	check(not player.crouching, "stands up outside")
	_near(player.height(), Player.TALL, 0.001, "height outside")
	_close()


func test_falling_off_the_map_returns_to_the_start() -> void:
	await _open()
	player.place(Transform3D(Basis(), Vector3(500, 0, 0)))
	_hold("", Vector2.ZERO, 180)
	check(player.position.length() < 1.0, "back at the start, not at %s" % player.position)
	_close()


func test_walls_never_come_between_camera_and_player() -> void:
	await _open()
	_box(Vector3(0, 2, 1.6), Vector3(20, 4, 0.2)) # Right behind the player
	_box(Vector3(1.0, 2, 0), Vector3(0.2, 4, 20)) # And at the right shoulder
	await tree.physics_frame
	var rig: CameraRig = load("res://player/camera_rig.tscn").instantiate()
	rig.target = player
	world.add_child(rig)
	var space := world.get_world_3d().direct_space_state
	for turn in 24:
		rig.yaw = TAU * turn / 24
		rig.pitch = -1.0 if turn % 2 else 0.6
		rig.jump_to_target()
		var ray := PhysicsRayQueryParameters3D.create(player.position + Vector3.UP * 1.62, rig.camera.global_position, 1)
		check(space.intersect_ray(ray).is_empty(), "camera behind a wall at %d degrees" % (turn * 15))
		check(rig.camera.global_position.y > 0.05, "camera under the ground at %d degrees" % (turn * 15))
	_close()


func test_very_short_taps_count() -> void:
	await tree.physics_frame
	for action: String in ["jump", "fire", "reload"]:
		Input.action_press(action)
		Input.action_release(action)
		await tree.physics_frame # The first step that can know about it
		check(PlayerInput.from_keys(Vector3.ZERO, false).get(action), "a quick tap on %s" % action)


## Holds keys for a number of physics steps.
func _hold(key: String, move: Vector2, steps: int) -> void:
	var input := PlayerInput.new()
	input.move = move
	if key:
		input.set(key, true)
	for i in steps:
		player.step(input, DELTA)


func _near(actual: float, expected: float, tolerance: float, message: String) -> void:
	check(absf(actual - expected) <= tolerance, "%s: expected %.2f, got %.2f" % [message, expected, actual])


func _open() -> void:
	world = Node3D.new()
	tree.root.add_child(world)
	_box(Vector3(0, -0.5, 0), Vector3(200, 1, 200))
	player = load("res://player/player.tscn").instantiate()
	player.listens_to_keys = false
	world.add_child(player)
	await tree.physics_frame
	await tree.physics_frame


func _close() -> void:
	world.free()


func _box(centre: Vector3, size: Vector3) -> void:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = size
	body.add_child(shape)
	body.position = centre
	world.add_child(body)
