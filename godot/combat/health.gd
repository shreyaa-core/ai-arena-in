class_name Health
extends Node
## Health and shield. The shield takes part of each hit until it is used up.

signal hurt(amount: float, from: Vector3)
signal died

const FULL := 100.0
const FULL_SHIELD := 50.0
const SHIELD_TAKES := 0.6 # Share of a hit, the same as on the website

var health := FULL
var shield := FULL_SHIELD
## Seconds in which nothing hurts, given after coming back.
var safe_left := 0.0
## Between rounds nothing hurts at all.
var immortal := false


func _physics_process(delta: float) -> void:
	safe_left = maxf(safe_left - delta, 0.0)


func alive() -> bool:
	return health > 0.0


## Takes `amount` off. `from` is where it came from. Returns what was really lost.
func take(amount: float, from: Vector3) -> float:
	if not alive() or immortal or safe_left > 0.0 or amount <= 0.0:
		return 0.0
	var by_shield := minf(shield, amount * SHIELD_TAKES)
	shield -= by_shield
	return by_shield + _lose(amount - by_shield, by_shield, from)


## Takes `amount` of health off, whatever protects against shots.
func drain(amount: float, from: Vector3) -> float:
	return _lose(amount, 0.0, from) if alive() and not immortal else 0.0


func heal(some_health: float, some_shield: float) -> void:
	health = minf(health + some_health, FULL)
	shield = minf(shield + some_shield, FULL_SHIELD)


func _lose(amount: float, by_shield: float, from: Vector3) -> float:
	var by_body := minf(health, amount)
	health -= by_body
	if health < 0.01: # No one survives on a rounding error
		health = 0.0
	hurt.emit(by_shield + by_body, from)
	if not alive():
		died.emit()
	return by_body


func restore(safe_seconds := 0.0) -> void:
	health = FULL
	shield = FULL_SHIELD
	safe_left = safe_seconds
