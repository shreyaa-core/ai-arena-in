class_name Arsenal
extends RefCounted
## The guns someone carries: ammunition, reloading, changing guns and rate of fire.
## Pure bookkeeping in physics steps, so the match server can run it.

const DRAW_SECONDS := 0.45 # Before a gun just taken out can fire
const MOST_MEDKITS := 5
const FIRST_MEDKITS := 2

var guns: Array[Weapon] = []
var current := 0
var loaded: PackedInt32Array = []
var spare: PackedInt32Array = []
var reload_left := 0.0
var shots_fired := 0
var medkits := 0

var _owned := 0 # One bit for each gun
var _wait := 0.0
var _trigger_was_held := false


func _init(carried: Array[Weapon]) -> void:
	assert(not carried.is_empty(), "An arsenal needs at least one gun")
	guns = carried
	refill()


## All guns with full magazines and pockets, the first in hand.
func refill() -> void:
	loaded.clear()
	spare.clear()
	for gun in guns:
		loaded.append(gun.magazine)
		spare.append(gun.reserve)
	_owned = (1 << guns.size()) - 1
	medkits = FIRST_MEDKITS
	_take_out(0)
	_trigger_was_held = true # A trigger still held from before does not count


## Leaves nothing but the gun `slot` with its magazine and one more.
func strip(slot: int) -> void:
	loaded.fill(0)
	spare.fill(0)
	_owned = 0
	medkits = 0
	give(slot, true)
	_trigger_was_held = true


func owns(slot: int) -> bool:
	return slot >= 0 and slot < guns.size() and _owned >> slot & 1


## A gun found somewhere, with its magazine and one more. A second one of the same kind
## only brings rounds. False when it is of no use. `at_once` takes it in hand.
func give(slot: int, at_once: bool) -> bool:
	if owns(slot):
		return _add_to(slot)
	_owned |= 1 << slot
	loaded[slot] = guns[slot].magazine
	spare[slot] = guns[slot].magazine
	if at_once:
		_take_out(slot)
	return true


## One magazine for each gun there is. False when all pockets are full.
func add_rounds() -> bool:
	var added := false
	for slot in guns.size():
		if owns(slot):
			added = _add_to(slot) or added
	return added


## The gun after the one in hand.
func next_slot() -> int:
	var slot := (current + 1) % guns.size()
	while not owns(slot):
		slot = (slot + 1) % guns.size()
	return slot


func has_rounds(slot: int) -> bool:
	return loaded[slot] + spare[slot] > 0


func gun() -> Weapon:
	return guns[current]


## One physics step. `slot` is the wanted gun, or -1. True when a shot leaves the barrel.
func step(delta: float, trigger: bool, reload: bool, slot: int) -> bool:
	var pulled := trigger and not _trigger_was_held
	_trigger_was_held = trigger
	_wait = maxf(_wait - delta, -delta) # What is below 0 counts for the next shot, so the rate is exact
	if owns(slot) and slot != current:
		_take_out(slot)
		return false
	if reload_left > 0.0:
		reload_left -= delta
		if reload_left <= 0.0:
			_finish_reload()
		return false
	if (reload or (trigger and loaded[current] == 0)) and _can_reload():
		reload_left = gun().reload_seconds
		return false
	if _wait > 0.0 or loaded[current] == 0 or not (pulled or (trigger and gun().automatic)):
		return false
	loaded[current] -= 1
	shots_fired += 1
	_wait += gun().shot_seconds
	return true


## 0 when a reload starts, 1 when it ends, -1 when there is none.
func reload_share() -> float:
	return 1.0 - reload_left / gun().reload_seconds if reload_left > 0.0 else -1.0


## Everything the next step depends on, as numbers for the network.
func state() -> PackedFloat32Array:
	var numbers: PackedFloat32Array = [current, reload_left, _wait, float(_trigger_was_held), shots_fired]
	numbers.append_array(PackedFloat32Array(Array(loaded)))
	numbers.append_array(PackedFloat32Array(Array(spare)))
	numbers.append(_owned)
	numbers.append(medkits)
	return numbers


func set_state(numbers: PackedFloat32Array) -> void:
	current = int(numbers[0])
	reload_left = numbers[1]
	_wait = numbers[2]
	_trigger_was_held = numbers[3] > 0.5
	shots_fired = int(numbers[4])
	for i in guns.size():
		loaded[i] = int(numbers[5 + i])
		spare[i] = int(numbers[5 + guns.size() + i])
	_owned = int(numbers[-2])
	medkits = int(numbers[-1])


func _take_out(slot: int) -> void:
	current = slot
	reload_left = 0.0
	_wait = DRAW_SECONDS


func _add_to(slot: int) -> bool:
	var before := spare[slot]
	spare[slot] = mini(before + guns[slot].magazine, guns[slot].reserve)
	return spare[slot] > before


func _can_reload() -> bool:
	return loaded[current] < gun().magazine and spare[current] > 0


func _finish_reload() -> void:
	reload_left = 0.0
	var moved := mini(gun().magazine - loaded[current], spare[current])
	loaded[current] += moved
	spare[current] -= moved
