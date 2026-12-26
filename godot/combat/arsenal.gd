class_name Arsenal
extends RefCounted
## The guns someone carries: ammunition, reloading, changing guns and rate of fire.
## Pure bookkeeping in physics steps, so the match server can run it (Phase 8).

const DRAW_SECONDS := 0.45 # Before a gun just taken out can fire

var guns: Array[Weapon] = []
var current := 0
var loaded: PackedInt32Array = []
var spare: PackedInt32Array = []
var reload_left := 0.0
var shots_fired := 0

var _wait := 0.0
var _trigger_was_held := false


func _init(carried: Array[Weapon]) -> void:
	assert(not carried.is_empty(), "An arsenal needs at least one gun")
	guns = carried
	refill()


## Full magazines and pockets, first gun in hand.
func refill() -> void:
	loaded.clear()
	spare.clear()
	for gun in guns:
		loaded.append(gun.magazine)
		spare.append(gun.reserve)
	current = 0
	reload_left = 0.0
	_wait = DRAW_SECONDS
	_trigger_was_held = true # A trigger still held from before does not count


func gun() -> Weapon:
	return guns[current]


## One physics step. `slot` is the wanted gun, or -1. True when a shot leaves the barrel.
func step(delta: float, trigger: bool, reload: bool, slot: int) -> bool:
	var pulled := trigger and not _trigger_was_held
	_trigger_was_held = trigger
	_wait = maxf(_wait - delta, -delta) # What is below 0 counts for the next shot, so the rate is exact
	if slot >= 0 and slot < guns.size() and slot != current:
		current = slot
		reload_left = 0.0
		_wait = DRAW_SECONDS
		_trigger_was_held = trigger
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


func _can_reload() -> bool:
	return loaded[current] < gun().magazine and spare[current] > 0


func _finish_reload() -> void:
	reload_left = 0.0
	var moved := mini(gun().magazine - loaded[current], spare[current])
	loaded[current] += moved
	spare[current] -= moved
