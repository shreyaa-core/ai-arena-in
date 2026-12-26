extends TestCase
## Gun data, ammunition and health, without a world.

const DELTA := 1.0 / 60.0


func test_every_gun_is_complete() -> void:
	for gun in Fighter.GUNS:
		var name := gun.label
		check(name != "" and gun.sound != null, "%s: name and sound" % name)
		var model := gun.build()
		var box: AABB = (model.get_node("Gun") as MeshInstance3D).get_aabb()
		check(box.grow(0.03).has_point(gun.muzzle), "%s: shots come out of the gun" % name)
		check(absf(gun.muzzle.z - box.position.z) < 0.03, "%s: shots come out at the front" % name)
		check(box.grow(0.04).has_point(gun.support), "%s: the left hand is on the gun" % name)
		check(gun.aim_spread < gun.hip_spread, "%s: aiming helps" % name)
		check(gun.full_metres < gun.range_metres, "%s: range" % name)
		model.free()


func test_damage_by_distance_and_part() -> void:
	var rifle := Fighter.GUNS[0]
	equal(rifle.damage_at(10.0, "body"), 32.0, "up close")
	equal(rifle.damage_at(10.0, "head"), 64.0, "head")
	equal(rifle.damage_at(10.0, "legs"), 24.0, "legs")
	equal(rifle.damage_at(rifle.range_metres, "body"), 16.0, "at the end of its range")
	check(rifle.damage_at(120.0, "body") < 32.0, "weaker far away")


func test_rate_of_fire_and_single_shots() -> void:
	var arsenal := _arsenal()
	equal(_hold_trigger(arsenal, 60), 7, "rifle shots in a second") # At 0, then every 0.165 s
	arsenal = _arsenal()
	arsenal.step(DELTA, false, false, 4)
	_wait(arsenal, 40)
	equal(_hold_trigger(arsenal, 60), 1, "pistol shots while the trigger stays down")


func test_reload_takes_time_and_only_what_is_there() -> void:
	var arsenal := _arsenal()
	_hold_trigger(arsenal, 60)
	var left := arsenal.loaded[0]
	equal(left, 23, "left in the magazine")
	arsenal.step(DELTA, false, true, -1)
	check(arsenal.reload_left > 0.0 and is_equal_approx(arsenal.reload_share(), 0.0), "reload starts")
	equal(_hold_trigger(arsenal, 60), 0, "shots while reloading")
	_wait(arsenal, 90)
	equal([arsenal.loaded[0], arsenal.spare[0]], [30, 113], "after the reload")
	arsenal.loaded[0] = 5
	arsenal.spare[0] = 10
	arsenal.step(DELTA, false, true, -1)
	_wait(arsenal, 150)
	equal([arsenal.loaded[0], arsenal.spare[0]], [15, 0], "with little left")
	arsenal.step(DELTA, false, true, -1)
	equal(arsenal.reload_left, 0.0, "no reload without spare rounds")


func test_an_empty_magazine_reloads_by_itself_and_changing_guns_stops_it() -> void:
	var arsenal := _arsenal()
	arsenal.loaded[0] = 1
	equal(_hold_trigger(arsenal, 20), 1, "the last shot")
	check(arsenal.reload_left > 0.0, "reloads when the trigger is held")
	arsenal.step(DELTA, false, false, 2)
	equal(arsenal.gun().label, "Shotgun", "gun in hand")
	equal(arsenal.loaded[0], 0, "the unfinished reload does not count")
	check(not arsenal.step(DELTA, true, false, -1), "a gun just taken out does not fire yet")


func test_shield_takes_part_of_a_hit() -> void:
	var health := Health.new()
	equal(health.take(50.0, Vector3.ZERO), 50.0, "lost")
	equal([health.shield, health.health], [20.0, 80.0], "shield and health")
	health.take(50.0, Vector3.ZERO)
	equal([health.shield, health.health], [0.0, 50.0], "with the shield used up")
	health.free()


func test_dies_once_and_is_safe_after_coming_back() -> void:
	var health := Health.new()
	var deaths := [0]
	health.died.connect(func() -> void: deaths[0] += 1)
	equal(health.take(1000.0, Vector3.ZERO), 150.0, "no more is lost than there was")
	health.take(10.0, Vector3.ZERO)
	equal(deaths[0], 1, "deaths")
	health.restore(1.0)
	equal(health.take(10.0, Vector3.ZERO), 0.0, "lost while safe")
	health.safe_left = 0.0
	check(health.take(10.0, Vector3.ZERO) > 0.0, "can be hurt again")
	health.free()


func _arsenal() -> Arsenal:
	var arsenal := Arsenal.new(Fighter.GUNS)
	_wait(arsenal, 40)
	return arsenal


func _wait(arsenal: Arsenal, steps: int) -> void:
	for i in steps:
		arsenal.step(DELTA, false, false, -1)


func _hold_trigger(arsenal: Arsenal, steps: int) -> int:
	var shots := 0
	for i in steps:
		shots += int(arsenal.step(DELTA, true, false, -1))
	return shots
