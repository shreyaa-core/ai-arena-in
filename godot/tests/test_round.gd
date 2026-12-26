extends TestCase
## Rounds, the safe zone and things to pick up.

const TICK := 1.0 / 60.0

var skirmish: Skirmish
var garage: Garage
var loot: Loot
var rounds: Round
var _world: Node3D


func test_circles_lie_inside_one_another() -> void:
	var city: CityMap = load("res://map/kolkata.res")
	var points := SpawnPoints.new(city, Vector2(-4, -60), 215.0).points
	var chance := RandomNumberGenerator.new()
	for number in 20:
		chance.seed = number
		var zone := Zone.plan(Vector2(-4, -60), points, chance)
		for i in range(1, Zone.RADII.size()):
			check(zone.centres[i].distance_to(zone.centres[i - 1]) + Zone.RADII[i] <= Zone.RADII[i - 1] + 0.01, "circle %d of plan %d lies inside the last" % [i, number])
		check(zone.centres[-1] in points, "ends on a street")
		var last := zone.circle(0.0)
		for second in range(1, int(Zone.whole_time()) + 5):
			var circle := zone.circle(second)
			check(circle.radius <= last.radius + 0.001 and circle.centre.distance_to(last.centre) < 7.0, "no jumps")
			last = circle
		equal(last.radius, 0.0, "ends as a point")
	var zone := Zone.plan(Vector2.ZERO, points, chance)
	equal([zone.is_shrinking(59.0), zone.is_shrinking(61.0), zone.seconds_to_change(50.0), zone.seconds_to_change(70.0)], [false, true, 10.0, 30.0], "when it moves")
	check(zone.hurts(10.0) < zone.hurts(200.0), "hurts more later")


func test_ammunition_only_for_guns_one_has() -> void:
	var arsenal := Arsenal.new(Fighter.GUNS)
	arsenal.strip(Fighter.PISTOL)
	equal([arsenal.gun().label, arsenal.loaded[4], arsenal.spare[4], arsenal.medkits], ["Pistol", 15, 15, 0], "a pistol to start with")
	arsenal.step(TICK, false, false, 0)
	equal(arsenal.current, 4, "cannot take out a rifle that is not there")
	equal(arsenal.next_slot(), 4, "nor change to one")
	check(arsenal.give(1, true) and arsenal.current == 1, "a better gun comes to hand")
	check(arsenal.give(2, false) and arsenal.current == 1, "a third stays in the bag")
	equal([arsenal.next_slot(), arsenal.owns(2), arsenal.owns(0)], [2, true, false], "what there is")
	check(arsenal.add_rounds(), "rounds for all three")
	equal([arsenal.spare[1], arsenal.spare[2], arsenal.spare[4], arsenal.spare[0]], [72, 12, 30, 0], "one magazine each")
	for i in 9:
		arsenal.add_rounds()
	check(not arsenal.add_rounds() and not arsenal.give(1, true), "until the pockets are full")
	var copy := Arsenal.new(Fighter.GUNS)
	copy.set_state(arsenal.state())
	equal(copy.state(), arsenal.state(), "all of it can be told to others")
	equal([copy.owns(0), copy.owns(1)], [false, true], "also which guns there are")


func test_picking_things_up() -> void:
	await _open(1)
	var me := skirmish.fighters[0]
	me.come_back(Transform3D(Basis(), Vector3(0, 0.05, 0)), true)
	var got: Array[String] = []
	loot.taken.connect(func(item: Loot.Item, _by: Fighter) -> void: got.append(item.label()))
	loot.add(Loot.Kind.GUN, 0, Vector3(0.5, 0, 0))
	loot.add(Loot.Kind.GUN, 3, Vector3(9, 0, 0))
	await _steps(6)
	equal(got, ["Assault rifle"], "only what is at one's feet")
	equal(me.arsenal.current, 0, "and in hand at once")
	loot.add(Loot.Kind.MEDKIT, 0, Vector3.ZERO)
	await _steps(6)
	equal([me.arsenal.medkits, me.health.health], [1, 100.0], "in good health it goes into the bag")
	me.health.health = 50.0
	loot.add(Loot.Kind.MEDKIT, 0, Vector3.ZERO)
	await _steps(6)
	equal([me.arsenal.medkits, me.health.health, me.health.shield], [1, 90.0, 35.0], "hurt, it helps at once")
	loot.add(Loot.Kind.SHIELD, 0, Vector3.ZERO)
	await _steps(6)
	equal(me.health.shield, 50.0, "shield")
	var input := PlayerInput.new()
	input.heal = true
	for i in 20:
		me.step(input, TICK)
	equal([me.arsenal.medkits, me.health.health], [0, 100.0], "one from the bag, however long the key is held")
	loot.add(Loot.Kind.SHIELD, 0, Vector3.ZERO)
	await _steps(6)
	equal(loot.items.size(), 2, "what is of no use stays for others")
	_world.free()


func test_a_round_from_start_to_winner_and_again() -> void:
	await _open(4)
	rounds.is_person = func(fighter: Fighter) -> bool: return fighter in skirmish.fighters.slice(0, 2)
	var phases: Array[Round.Phase] = []
	rounds.changed.connect(func() -> void: phases.append(rounds.phase))
	var fighters := skirmish.fighters.duplicate()
	for fighter: Fighter in fighters:
		rounds.admit(fighter)
	var time := 0.0
	rounds.step(time)
	equal(rounds.seconds_left(), Round.WAIT, "waits for others")
	equal(fighters[0].lose(500.0, null, Vector3.ZERO), 0.0, "nobody is hurt before the start")
	time += Round.WAIT + 0.1
	rounds.step(time)
	equal(rounds.phase, Round.Phase.PLAYING, "starts")
	check(loot.items.size() > 40, "%d things lie about" % loot.items.size())
	for fighter: Fighter in fighters:
		equal([fighter.arsenal.gun().label, fighter.health.shield], ["Pistol", 0.0], "starts with little")
		fighter.health.safe_left = 0.0
		for other: Fighter in fighters:
			check(other == fighter or other.global_position.distance_to(fighter.global_position) > 60.0, "far apart: %.0f m" % other.global_position.distance_to(fighter.global_position))

	var things := loot.items.size()
	fighters[0].arsenal.give(3, true)
	fighters[0].lose(500.0, fighters[2], Vector3.ZERO)
	equal([rounds.place_of(fighters[0]), rounds.place_of(fighters[2])], [4, 0], "fourth, the others still in it")
	equal(loot.items.size(), things + 3, "leaves a gun, ammunition and a kit")
	equal(skirmish.seconds_left(fighters[0]), 0.0, "nobody comes back during a round")

	var far := Vector3(rounds.zone.centres[0].x + 290.0, 0.05, rounds.zone.centres[0].y)
	fighters[3].place(Transform3D(Basis(), far))
	for i in 5 * 60:
		time += TICK
		rounds.step(time)
	check(absf(fighters[3].health.health - 90.0) < 1.1, "five seconds outside leave %.0f" % fighters[3].health.health)
	equal(fighters[1].health.health, 100.0, "inside nothing happens")
	fighters[3].lose(500.0, null, Vector3.ZERO)
	rounds.dismiss(fighters[2]) # Leaves in the middle of it
	skirmish.leave(fighters[2])
	time += TICK
	rounds.step(time)
	equal(rounds.phase, Round.Phase.OVER, "one is left")
	equal(rounds.results.map(func(result: Dictionary) -> Array: return [result.place, result.title, result.eliminations]),
		[[1, "F1", 0], [2, "F2", 1], [3, "F3", 0], [4, "F0", 0]], "results")
	time += Round.RESULTS + 0.1
	rounds.step(time)
	equal([rounds.phase, loot.items.size(), rounds.alive().size()], [Round.Phase.WAITING, 0, 3], "all are back for the next one")
	rounds.step(time)
	time += Round.WAIT + 0.1
	rounds.step(time)
	equal([rounds.phase, rounds.results.size(), skirmish.eliminations[fighters[1]]], [Round.Phase.PLAYING, 0, 0], "which starts from nothing")
	equal(phases, [0, 1, 2, 0, 0, 1], "phases")

	# Whoever comes now watches; without people it is over at once
	var late := _add("Late")
	rounds.admit(late)
	equal([late.health.alive(), late.visible, rounds.alive().size()], [false, false, 3], "watches")
	for fighter: Fighter in skirmish.fighters.slice(0, 2):
		fighter.health.safe_left = 0.0
		fighter.lose(500.0, null, Vector3.ZERO)
	rounds.step(time)
	equal([rounds.phase, rounds.results[0].title], [Round.Phase.OVER, "F3"], "no need to watch opponents alone")
	_world.free()


func test_credit_does_not_last_forever() -> void:
	await _open(2)
	var a := skirmish.fighters[0]
	var b := skirmish.fighters[1]
	a.lose(10.0, b, Vector3.ZERO)
	for i in 60 * 16:
		a.step(PlayerInput.new(), TICK)
	a.lose(500.0, null, Vector3.ZERO)
	equal(skirmish.eliminations[b], 0, "too long ago")
	_world.free()


func _steps(count: int) -> void:
	for i in count:
		await tree.physics_frame


func _add(title: String) -> Fighter:
	var fighter: Fighter = load("res://match/fighter.tscn").instantiate()
	fighter.listens_to_keys = false
	_world.add_child(fighter)
	fighter.title = title
	skirmish.join(fighter)
	garage.join(fighter)
	return fighter


## Four streets on a large flat ground.
func _open(count: int) -> void:
	_world = Node3D.new()
	tree.root.add_child(_world)
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = Vector3(800, 1, 800)
	body.add_child(shape)
	body.position.y = -0.5
	_world.add_child(body)
	var city := CityMap.new()
	for z: float in [-120.0, -40.0, 40.0, 120.0]:
		city.roads.append({"id": 1, "name": "Test", "kind": "residential", "width": 6.0, "lanes": 1, "oneway": false,
			"bridge": false, "tunnel": false, "layer": 0, "line": PackedVector2Array([Vector2(-150, z), Vector2(150, z)])})
	skirmish = Skirmish.new()
	garage = Garage.new()
	loot = Loot.new()
	rounds = Round.new()
	for node: Node in [skirmish, garage, loot, rounds]:
		_world.add_child(node)
	skirmish.set_up(city, Vector2.ZERO, 200.0)
	loot.set_up(city, Vector2.ZERO, 200.0, skirmish.fighters)
	rounds.set_up(skirmish, garage, loot)
	await _steps(2)
	for i in count:
		_add("F%d" % i)
