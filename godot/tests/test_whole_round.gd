extends TestCase
## A whole round of ten practice opponents in the real city, from landing to winner.

const TICK := 1.0 / 60.0
const MIDDLE := Vector2(-4, -60)
const RADIUS := 215.0

var _world: Node3D
var _skirmish := Skirmish.new()
var _garage := Garage.new()
var _loot := Loot.new()
var _round := Round.new()
var _city: CityMap


func test_ten_opponents_play_until_one_is_left() -> void:
	await _open()
	var space := _world.get_world_3d().direct_space_state
	var began := Time.get_ticks_msec()
	var paths := WalkingMap.new(space, MIDDLE, Zone.RADII[0])
	check(Time.get_ticks_msec() - began < 1500, "the walking map takes %d ms" % (Time.get_ticks_msec() - began))
	_check_ways(paths)

	var minds: Array[PracticeOpponent] = []
	for i in 10:
		var fighter: Fighter = load("res://match/fighter.tscn").instantiate()
		fighter.listens_to_keys = false
		_world.add_child(fighter)
		fighter.title = "F%d" % i
		_skirmish.join(fighter)
		_garage.join(fighter)
		var mind := PracticeOpponent.new()
		mind.fighter = fighter
		mind.others = _skirmish.fighters
		mind.the_round = _round
		mind.loot = _loot
		mind.paths = paths
		mind.set_physics_process(false)
		_world.add_child(mind)
		minds.append(mind)
	var taken := {}
	_loot.taken.connect(func(item: Loot.Item, _by: Fighter) -> void: taken[item.kind] = taken.get(item.kind, 0) + 1)
	var by_someone := [0]
	_skirmish.eliminated.connect(func(_victim: Fighter, by: Fighter) -> void: by_someone[0] += int(by != null))

	_round.step(0.0)
	var time := Round.WAIT + 0.01
	_round.step(time)
	equal(_loot.items.size(), 115, "things on the pavements")
	for item: Loot.Item in _loot.items.values():
		check(absf(item.place.y) < 0.4, "%s lies at %s" % [item.label(), item.place])
	var armed := 0
	for i in 60 * 330:
		time += TICK
		for mind in minds:
			if mind.fighter.health.alive():
				mind._physics_process(TICK)
				mind.fighter.health._physics_process(TICK)
		_loot._physics_process(TICK)
		_round.step(time)
		if i == 60 * 60:
			armed = _round.alive().filter(func(fighter: Fighter) -> bool: return fighter.arsenal.current != Fighter.PISTOL).size()
		if i % 30 == 0:
			await tree.process_frame
		if _round.phase == Round.Phase.OVER:
			break
	equal(_round.phase, Round.Phase.OVER, "it ends")
	print("      %d s, %d of 9 out by a rival, %d armed after a minute, taken %s" % [_round.seconds() + time - _round.began if _round.phase != Round.Phase.OVER else _round.began - Round.WAIT, by_someone[0], armed, taken])
	equal(_round.results.map(func(result: Dictionary) -> int: return result.place), range(1, 11), "places")
	check(by_someone[0] >= 4, "only %d of 9 were eliminated by a rival" % by_someone[0])
	check(taken.size() == 4, "every kind of thing was picked up: %s" % taken)
	for fighter in _skirmish.fighters:
		check(fighter.position.y > -0.3, "%s fell through the ground at %s" % [fighter.title, fighter.position])
	_world.free()


func _check_ways(paths: WalkingMap) -> void:
	var points := _skirmish.street_points()
	var chance := RandomNumberGenerator.new()
	chance.seed = 2
	var found := 0
	for i in 60:
		var from := points[chance.randi() % points.size()]
		var to := points[chance.randi() % points.size()]
		var way := paths.way(from, to)
		var length := from.distance_to(way[0])
		for k in way.size() - 1:
			length += way[k].distance_to(way[k + 1])
		found += int(way[-1] == to and length < from.distance_to(to) * 1.7 + 30.0)
	check(found >= 55, "%d of 60 ways lead there without a detour" % found)


func _open() -> void:
	_city = load("res://map/kolkata.res")
	_world = Node3D.new()
	tree.root.add_child(_world)
	_world.add_child(load("res://map/kolkata_city.scn").instantiate())
	for node: Node in [_skirmish, _garage, _loot, _round]:
		_world.add_child(node)
	_loot.set_physics_process(false)
	_skirmish.set_up(_city, MIDDLE, RADIUS)
	_loot.set_up(_city, MIDDLE, RADIUS, _skirmish.fighters)
	_round.middle = MIDDLE
	_round.set_up(_skirmish, _garage, _loot)
	for i in 3:
		await tree.physics_frame
	_garage.set_up(_city, MIDDLE, 200.0, 16)
