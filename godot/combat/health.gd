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


func _physics_process(delta: float) -> void:
	safe_left = maxf(safe_left - delta, 0.0)


func alive() -> bool:
	return health > 0.0


## Takes `amount` off. `from` is where it came from. Returns what was really lost.
func take(amount: float, from: Vector3) -> float:
	if not alive() or safe_left > 0.0 or amount <= 0.0:
		return 0.0
	var by_shield := minf(shield, amount * SHIELD_TAKES)
	var by_body := minf(health, amount - by_shield)
	shield -= by_shield
	health -= by_body
	if health < 0.01: # No one survives on a rounding error
		health = 0.0
	hurt.emit(by_shield + by_body, from)
	if not alive():
		died.emit()
	return by_shield + by_body


func restore(safe_seconds := 0.0) -> void:
	health = FULL
	shield = FULL_SHIELD
	safe_left = safe_seconds
