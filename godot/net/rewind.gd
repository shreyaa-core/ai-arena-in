class_name Rewind
extends RefCounted
## Remembers where everything that can be shot was during the last half second.
##
## A player sees the others a little in the past, because their positions take time to
## arrive. When that player fires, the server puts the targets back to where they were
## on that player's screen, checks the shot, and returns them. So aiming at someone
## hits them, whatever the delay.

const TICKS := 36 # Beyond this, someone with a slow connection has to aim ahead

var _past := {} # Tick -> { Area3D: Transform3D }
var _moved := {}


func remember(tick: int, areas: Array[Area3D]) -> void:
	var places := {}
	for area in areas:
		places[area] = area.global_transform
	_past[tick] = places
	_past.erase(tick - TICKS)


## Puts everything back to `tick`, except what belongs to the shooter.
func to(tick: float, latest: int, own: Array[Hitbox]) -> void:
	var mine: Array = own # Holds only hitboxes, but is asked about cars too
	mine = Array(mine, TYPE_NIL, "", null)
	var places: Dictionary = _past.get(clampi(roundi(tick), latest - TICKS + 1, latest), {})
	for area: Variant in places:
		if is_instance_valid(area) and area.is_inside_tree() and not area in mine:
			PhysicsServer3D.area_set_transform(area.get_rid(), places[area])
			_moved[area] = true


func to_now() -> void:
	for area: Area3D in _moved:
		PhysicsServer3D.area_set_transform(area.get_rid(), area.global_transform)
	_moved.clear()
