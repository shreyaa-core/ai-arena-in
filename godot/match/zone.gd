class_name Zone
extends RefCounted
## The safe zone of one round. The whole plan is made when the round starts: circles
## that lie inside one another, the last one a point on a street. Where the edge is
## depends only on the seconds since then, so every computer works it out alike.

const RADII: PackedFloat32Array = [250.0, 150.0, 80.0, 35.0, 8.0, 0.0]
const WAITS: PackedFloat32Array = [60.0, 40.0, 30.0, 25.0, 15.0] ## Seconds before each circle shrinks to the next
const SHRINKS: PackedFloat32Array = [40.0, 30.0, 25.0, 20.0, 15.0] ## Seconds that takes
const HURTS: PackedFloat32Array = [2.0, 4.0, 7.0, 11.0, 16.0] ## Health per second outside

var centres: PackedVector2Array = []


## A circle in the city.
class Circle:
	var centre: Vector2
	var radius: float

	func _init(where: Vector2, how_wide: float) -> void:
		centre = where
		radius = how_wide

	## Metres from `point` to the edge; more than 0 is outside.
	func outside_by(point: Vector2) -> float:
		return point.distance_to(centre) - radius


## Plans a round around `middle`. All later centres are among `points`.
static func plan(middle: Vector2, points: PackedVector2Array, chance: RandomNumberGenerator) -> Zone:
	var zone := Zone.new()
	zone.centres.append(middle)
	for i in range(1, RADII.size()):
		var last := zone.centres[-1]
		var possible: PackedVector2Array = []
		for point in points:
			if point.distance_to(last) <= RADII[i - 1] - RADII[i]:
				possible.append(point)
		zone.centres.append(possible[chance.randi() % possible.size()] if possible else last)
	return zone


## Seconds until the circle is a point.
static func whole_time() -> float:
	var sum := 0.0
	for i in WAITS.size():
		sum += WAITS[i] + SHRINKS[i]
	return sum


## The edge `seconds` after the start.
func circle(seconds: float) -> Circle:
	var now := _stage(seconds)
	var i: int = now[0]
	var share := clampf((now[1] - WAITS[i]) / SHRINKS[i], 0.0, 1.0)
	return Circle.new(centres[i].lerp(centres[i + 1], share), lerpf(RADII[i], RADII[i + 1], share))


## Where the edge is going.
func next_circle(seconds: float) -> Circle:
	var i: int = _stage(seconds)[0]
	return Circle.new(centres[i + 1], RADII[i + 1])


func is_shrinking(seconds: float) -> bool:
	var now := _stage(seconds)
	return now[1] >= WAITS[now[0]]


## Seconds until the edge starts moving, or stops.
func seconds_to_change(seconds: float) -> float:
	var now := _stage(seconds)
	var wait := WAITS[now[0]]
	return maxf(wait - now[1] if now[1] < wait else wait + SHRINKS[now[0]] - now[1], 0.0)


## Health lost per second outside.
func hurts(seconds: float) -> float:
	return HURTS[_stage(seconds)[0]]


## [number of the stage, seconds into it]
func _stage(seconds: float) -> Array:
	var into := maxf(seconds, 0.0)
	for i in WAITS.size() - 1:
		if into < WAITS[i] + SHRINKS[i]:
			return [i, into]
		into -= WAITS[i] + SHRINKS[i]
	return [WAITS.size() - 1, into]
