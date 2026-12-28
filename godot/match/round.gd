class_name Round
extends Node
## One round after another: people gather, everyone starts with a pistol at a place of
## their own, the safe zone shrinks, and the last one standing wins.
##
## Whoever runs the match calls `step()` with the time. On other computers it only
## holds what the match server said last.

signal changed ## Another phase, or another time for the next one
signal filling ## The round is about to start: the last chance to add fighters

enum Phase { WAITING, PLAYING, OVER }

const WAIT := 20.0 # Seconds after the first person came
const WAIT_WHEN_FULL := 5.0
const RESULTS := 12.0
const HURT_EVERY := 0.5
const START_APART := 100.0 # Metres between fighters at the start, if there is room

## False in a fight without rounds.
var is_on := false
var phase := Phase.WAITING
var now := 0.0 ## Seconds on the clock of the match
var began := 0.0 ## When this phase began
var until := 0.0 ## When it ends, or 0 when that is not known
var zone: Zone
## { fighter: Fighter or null, title: String, place: int, eliminations: int }, best first.
## Where the match is decided also { account: String, seconds: float in the round }.
## During a round only those who are out.
var results: Array[Dictionary] = []

var skirmish: Skirmish
var garage: Garage
var loot: Loot
var middle := Vector2.ZERO
var seats := 10
## Tells people and practice opponents apart.
var is_person := func(_fighter: Fighter) -> bool: return true

var _next_hurt := 0.0
var _chance := RandomNumberGenerator.new()


func set_up(the_skirmish: Skirmish, the_garage: Garage, the_loot: Loot) -> void:
	skirmish = the_skirmish
	garage = the_garage
	loot = the_loot
	_chance.randomize()
	skirmish.eliminated.connect(_on_eliminated)


func seconds() -> float:
	return now - began


func seconds_left() -> float:
	return maxf(until - now, 0.0)


func alive() -> Array[Fighter]:
	return skirmish.fighters.filter(func(fighter: Fighter) -> bool: return fighter.health.alive())


## The place in which `fighter` finished, or 0 while they are still in it.
func place_of(fighter: Fighter) -> int:
	for result in results:
		if result.fighter == fighter:
			return result.place
	return 0


## What the match server says about the round, on a computer that only shows it.
func hear(new_phase: Phase, since: float, ends: float, plan: Zone, places: Array[Dictionary]) -> void:
	is_on = true
	phase = new_phase
	began = since
	until = ends
	zone = plan
	results = places
	skirmish.respawns = phase == Phase.WAITING
	skirmish.bare = phase == Phase.PLAYING
	changed.emit()


func hear_place(fighter: Fighter, place: int) -> void:
	if place > 0 and phase == Phase.PLAYING: # The final results name everyone
		_note(fighter, place)


## Someone new: joins in while people wait, watches while a round goes on.
func admit(fighter: Fighter) -> void:
	if phase == Phase.PLAYING:
		fighter.sit_out()
	else:
		fighter.health.immortal = true


## Someone goes. Call before they are forgotten.
func dismiss(fighter: Fighter) -> void:
	if phase == Phase.PLAYING and fighter.health.alive():
		_note(fighter, alive().size())
	for result in results:
		if result.fighter == fighter:
			result.eliminations = skirmish.eliminations[fighter]
			result.fighter = null


func step(time: float) -> void:
	is_on = true
	now = time
	match phase:
		Phase.WAITING:
			_gather()
		Phase.PLAYING:
			if now >= _next_hurt:
				_next_hurt += HURT_EVERY
				_hurt_outside()
			var left := alive()
			if left.size() <= 1 or not left.any(is_person):
				_finish(left)
		Phase.OVER:
			if now >= until:
				_wait()


func _gather() -> void:
	var people := skirmish.fighters.filter(is_person).size()
	if people == 0:
		if until > 0.0:
			until = 0.0
			changed.emit()
	elif until == 0.0:
		until = now + WAIT
		changed.emit()
	elif people >= seats and seconds_left() > WAIT_WHEN_FULL:
		until = now + WAIT_WHEN_FULL
		changed.emit()
	elif now >= until:
		_start()


func _start() -> void:
	filling.emit()
	phase = Phase.PLAYING
	began = now
	until = 0.0
	_next_hurt = now + HURT_EVERY
	results.clear()
	zone = Zone.plan(middle, skirmish.street_points(), _chance)
	skirmish.respawns = false
	skirmish.bare = true
	for fighter in skirmish.fighters:
		skirmish.eliminations[fighter] = 0
		if fighter.car:
			garage.let_out(fighter)
	garage.renew()
	changed.emit()
	loot.scatter(_chance)
	var places: Array[Vector3] = []
	for fighter in skirmish.fighters:
		var place := skirmish.free_place(places, START_APART)
		places.append(place.origin)
		fighter.health.immortal = false
		skirmish.bring_back(fighter, place)


func _finish(left: Array[Fighter]) -> void:
	left.sort_custom(func(a: Fighter, b: Fighter) -> bool: # The worst first
		var a_score: int = skirmish.eliminations[a]
		var b_score: int = skirmish.eliminations[b]
		return a_score < b_score if a_score != b_score else a.health.health < b.health.health)
	for i in left.size():
		_note(left[i], left.size() - i)
		left[i].health.immortal = true
	for result in results:
		if result.fighter:
			result.eliminations = skirmish.eliminations[result.fighter]
	phase = Phase.OVER
	began = now
	until = now + RESULTS
	changed.emit()


func _wait() -> void:
	phase = Phase.WAITING
	began = now
	until = 0.0
	zone = null
	skirmish.respawns = true
	skirmish.bare = false
	loot.clear()
	changed.emit()
	for fighter in skirmish.fighters:
		fighter.health.immortal = true
		if fighter.car:
			garage.let_out(fighter)
		skirmish.bring_back(fighter, skirmish.free_place(skirmish.others_than(fighter)))


func _hurt_outside() -> void:
	var circle := zone.circle(seconds())
	var amount := zone.hurts(seconds()) * HURT_EVERY
	var outside := alive().filter(func(fighter: Fighter) -> bool:
		return circle.outside_by(Vector2(fighter.global_position.x, fighter.global_position.z)) > 0.0)
	outside.sort_custom(func(a: Fighter, b: Fighter) -> bool: return a.health.health < b.health.health)
	for fighter: Fighter in outside:
		if alive().size() > 1: # Someone always wins
			var away := Vector2(fighter.global_position.x, fighter.global_position.z) - circle.centre
			fighter.health.drain(amount, fighter.global_position + Vector3(away.x, 0, away.y))


func _on_eliminated(victim: Fighter, _by: Fighter) -> void:
	if phase == Phase.PLAYING and skirmish.decides:
		_note(victim, alive().size() + 1)
		loot.drop_from(victim)


func _note(fighter: Fighter, place: int) -> void:
	results.push_front({"fighter": fighter, "title": fighter.title, "place": place, "eliminations": skirmish.eliminations[fighter],
		"account": fighter.account, "seconds": now - began})
