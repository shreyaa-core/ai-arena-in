extends TestCase
## Two fighters in a small made-up place: hits, walls, elimination and coming back.

const DELTA := 1.0 / 60.0

var world: Node3D
var me: Fighter
var other: Fighter
var losses: Array[Array] = [] # [amount, in the head]


func test_shots_strike_what_is_under_the_crosshair() -> void:
	await _open(20.0)
	var bones := other.character.skeleton()
	for aim_at: Array in [["Head", true], ["Spine1", false], ["LeftLeg", false]]:
		losses.clear()
		other.health.restore()
		var joint: Vector3 = bones.global_transform * bones.get_bone_global_pose(bones.find_bone(aim_at[0])).origin
		if aim_at[0] == "Head":
			joint.y += 0.09
		await _shoot_at(joint)
		equal(losses.size(), 1, "hits when aiming at %s" % aim_at[0])
		if losses:
			equal(losses[0][1], aim_at[1], "%s counts as the head" % aim_at[0])
			var expected: float = {"Head": 64.0, "Spine1": 32.0, "LeftLeg": 24.0}[aim_at[0]]
			check(absf(losses[0][0] - expected) < 0.1, "%s: lost %.1f, expected %.1f" % [aim_at[0], losses[0][0], expected])
	losses.clear()
	await _shoot_at(other.global_position + Vector3(1.2, 1.2, 0))
	equal(losses.size(), 0, "hits when aiming beside")
	_close()


func test_a_wall_stops_shots() -> void:
	await _open(20.0)
	_box(Vector3(0, 2, -10), Vector3(6, 4, 0.3))
	await tree.physics_frame
	await _shoot_at(other.eyes())
	equal(losses.size(), 0, "hits through a wall")
	_close()


func test_no_shooting_around_a_corner_the_gun_cannot_see_past() -> void:
	await _open(20.0)
	# Hides the shooter's eyes but not the camera at the right shoulder
	_box(Vector3(-0.6, 2, -1.0), Vector3(1.6, 4, 0.2))
	await tree.physics_frame
	await _shoot_at(other.eyes())
	equal(losses.size(), 0, "hits although the wall is right in front")
	_close()


func test_eliminated_and_back_again() -> void:
	await _open(12.0)
	var skirmish := Skirmish.new()
	world.add_child(skirmish)
	var streets := CityMap.new()
	streets.roads.append({"id": 1, "name": "Test", "kind": "residential", "width": 6.0, "lanes": 1, "oneway": false,
		"bridge": false, "tunnel": false, "layer": 0, "line": PackedVector2Array([Vector2(-90, 60), Vector2(90, 60)])})
	skirmish.set_up(streets, Vector2(0, 60), 95.0)
	skirmish.join(me, true)
	skirmish.join(other, true)
	other.health.take(140.0, Vector3.ZERO)
	await _shoot_at(other.global_position + Vector3.UP * 1.2)
	check(not other.health.alive(), "eliminated")
	equal(skirmish.eliminations[me], 1, "eliminations counted")
	equal(other.collision_layer, 0, "nobody bumps into someone who is out")
	losses.clear()
	await _shoot_at(other.global_position + Vector3.UP * 0.3)
	equal(losses.size(), 0, "hits on someone who is out")
	var walk := PlayerInput.new()
	walk.move = Vector2(0, -1)
	walk.fire = true
	var place := other.global_position
	for i in 60:
		other.step(walk, DELTA)
	check(place.distance_to(other.global_position) < 0.1, "cannot walk while out")

	skirmish._physics_process(Skirmish.BACK_AFTER - 0.1)
	check(not other.health.alive(), "not back too early")
	skirmish._physics_process(0.2)
	check(other.health.alive(), "back again")
	equal([other.health.health, other.health.shield, other.arsenal.loaded[0]], [100.0, 50.0, 30], "health, shield and rounds")
	check(other.global_position.distance_to(me.global_position) > 30.0, "comes back far from the others")
	equal(other.collision_layer, Fighter.LAYER, "solid again")
	check(other.health.safe_left > 0.0, "protected at first")
	other.step(_calm(other), DELTA)
	for i in 40:
		other.step(_calm(other), DELTA)
	other.step(walk, DELTA)
	equal(other.health.safe_left, 0.0, "protection ends with the first shot")
	_close()


func test_every_gun_is_held_by_both_hands_where_it_should() -> void:
	await _hold_every_gun("vikram")
	await _hold_every_gun("ananya") # Shorter arms


func _hold_every_gun(person: String) -> void:
	await _open(20.0, person)
	var hands: Array[BoneAttachment3D] = []
	for bone: String in ["RightHand", "LeftHand"]:
		hands.append(BoneAttachment3D.new())
		me.character.skeleton().add_child(hands[-1])
		hands[-1].bone_name = bone
	for slot in Fighter.GUNS.size():
		var input := _calm(me)
		input.slot = slot
		me.step(input, DELTA)
		input.slot = -1
		input.aim = true
		for i in 40:
			me.step(input, DELTA)
		for i in 3:
			await tree.process_frame
		var gun := me.arsenal.gun()
		var right := hands[0].global_position
		var left := hands[1].global_position
		var grip := me.character.point_on_item(Vector3.ZERO)
		var support := me.character.point_on_item(gun.support)
		check(right.distance_to(grip) < 0.13, "%s, %s: right hand %.2f m from the grip" % [person, gun.label, right.distance_to(grip)])
		check(left.distance_to(support) < 0.15, "%s, %s: left hand %.2f m from its place" % [person, gun.label, left.distance_to(support)])
		var points: Vector3 = me.character.point_on_item(Vector3.FORWARD) - grip
		check(points.angle_to(Vector3.FORWARD) < 0.06, "%s: points %.0f degrees off" % [gun.label, rad_to_deg(points.angle_to(Vector3.FORWARD))])
	_close()


func test_practice_opponents_fight_each_other() -> void:
	await _open(25.0)
	for fighter: Fighter in [me, other]:
		var mind := PracticeOpponent.new()
		mind.fighter = fighter
		mind.others = [me, other]
		mind.set_physics_process(false)
		world.add_child(mind)
	var minds := world.find_children("*", "PracticeOpponent", false, false)
	for i in 60 * 40:
		for mind: PracticeOpponent in minds:
			mind._physics_process(DELTA)
		if i % 20 == 0:
			await tree.process_frame # Hitboxes follow the pictures
		if not (me.health.alive() and other.health.alive()):
			break
	check(not (me.health.alive() and other.health.alive()), "someone wins within 40 seconds")
	_close()


## Aims for a moment so the shot goes straight, then fires once.
func _shoot_at(point: Vector3) -> void:
	var input := _calm(me)
	input.aim = true
	for i in 40:
		# The crosshair is beside the head, so aiming needs a few corrections
		var turned := Basis.from_euler(Vector3(input.pitch, input.yaw, 0))
		var way := point - CameraRig.sight_from(world.get_world_3d().direct_space_state, me.eyes(), turned)
		input.yaw = atan2(-way.x, -way.z)
		input.pitch = atan2(way.y, Vector2(way.x, way.z).length())
		me.step(input, DELTA)
	await tree.process_frame
	await tree.physics_frame
	input.fire = true
	me.step(input, DELTA)
	input.fire = false
	me.step(input, DELTA)


func _calm(fighter: Fighter) -> PlayerInput:
	var input := PlayerInput.new()
	input.yaw = fighter.rotation.y
	return input


func _open(metres: float, person := "vikram") -> void:
	world = Node3D.new()
	tree.root.add_child(world)
	_box(Vector3(0, -0.5, 0), Vector3(300, 1, 300))
	me = _add(Transform3D(), person)
	other = _add(Transform3D(Basis(Vector3.UP, PI), Vector3(0, 0, -metres)))
	me.struck.connect(func(_who: Fighter, amount: float, head: bool) -> void: losses.append([amount, head]))
	for i in 40:
		me.step(_calm(me), DELTA)
		other.step(_calm(other), DELTA)
	for i in 3:
		await tree.process_frame
		await tree.physics_frame


func _close() -> void:
	world.free()


func _add(where: Transform3D, person := "vikram") -> Fighter:
	var fighter: Fighter = load("res://match/fighter.tscn").instantiate()
	fighter.listens_to_keys = false
	fighter.person = person
	fighter.transform = where
	world.add_child(fighter)
	return fighter


func _box(centre: Vector3, size: Vector3) -> void:
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = size
	body.add_child(shape)
	body.position = centre
	world.add_child(body)
