class_name FlyoverMaker
extends RefCounted
## A raised road: ramps at both ends, deck with side walls, and pillars.

const DECK_METRES := 5.6 # Road surface above the street
const RAMP_METRES := 120.0
const HALF_WIDTH := 3.4 # The two directions run only 8 m apart
const WALL_THICK := 0.22
const WALL_HIGH := 0.9
const SLAB := 0.9
const STEP := 6.0
const OVERLAP := 0.05 # Walls reach a little below the road, so no light shows through the joint
const PILLAR_EVERY := 5 # Steps
const PILLAR := Vector2(2.2, 1.3)
const SOLID_BELOW := 2.2 # Ramps lower than this are filled in underneath
const CONCRETE := Color("cfcdc7")

var _line: PackedVector2Array = []
var _street := 0.0


func _init(line: PackedVector2Array, street_height: float) -> void:
	_line = _even_steps(line)
	_street = street_height


## The parts of the line where the ramp is still level with the street.
func street_ends() -> Array[PackedVector2Array]:
	return [_line.slice(0, 5), _line.slice(-5)]


func height_at(index: int) -> float:
	var from_end := minf(index, _line.size() - 1 - index) * _line[0].distance_to(_line[1])
	return lerpf(_street, DECK_METRES, smoothstep(0.0, RAMP_METRES, from_end))


## Calls `pick.call(point)` for the { ground, building, lines } parts each stretch belongs to,
## plus the offset of their block, so long flyovers are split like the rest.
func add(pick: Callable, plan: StreetPlan) -> void:
	var with_pillar := pillars(plan)
	for i in _line.size() - 1:
		var parts: Dictionary = pick.call(_line[i].lerp(_line[i + 1], 0.5))
		var a := _section(i, parts.offset)
		var b := _section(i + 1, parts.offset)
		_add_stretch(parts, a, b)
		if a.solid != b.solid:
			_close_end(parts.building, a if a.solid else b, a.facing if a.solid else -a.facing)
		if i in with_pillar:
			var foot := Vector3(a.at.x, -0.3, a.at.y)
			parts.building.box(foot, Vector3(PILLAR.x, a.height - SLAB + 0.3, PILLAR.y), a.facing, CONCRETE)
		if i % 2 == 0:
			var side: Vector3 = a.right * 0.08
			var start := Vector3(a.at.x, a.height + 0.015, a.at.y)
			var end := start.lerp(Vector3(b.at.x, b.height + 0.015, b.at.y), 0.5)
			parts.lines.quad([start - side, start + side, end + side, end - side], Vector3.UP, Color.WHITE)


## Steps that get a pillar: evenly spaced, moved a little where one
## would stand in a lane, and left out where the street below has no room at all.
func pillars(plan: StreetPlan) -> PackedInt32Array:
	var result: PackedInt32Array = []
	for due in range(0, _line.size() - 1, PILLAR_EVERY):
		if _is_solid(due):
			continue
		for shift: int in [0, 1, -1, 2, -2]:
			if due + shift < _line.size() - 1 and not _is_solid(due + shift) and not _blocks_lane(due + shift, plan):
				if not due + shift in result:
					result.append(due + shift)
				break
	return result


func _blocks_lane(index: int, plan: StreetPlan) -> bool:
	var section := _section(index, Vector2.ZERO)
	var side := Vector2(section.right.x, section.right.z) * PILLAR.x / 2.0
	return [-1.0, 0.0, 1.0].any(func(k: float) -> bool: return plan.is_carriageway(section.at + side * k))


func _is_solid(index: int) -> bool:
	return height_at(index) - SLAB < SOLID_BELOW


func _add_stretch(parts: Dictionary, a: Dictionary, b: Dictionary) -> void:
	var metres: float = Surface.METRES[Surface.ROAD]
	var across := HALF_WIDTH * 2.0 / metres
	var from: float = a.index * STEP / metres
	var to: float = b.index * STEP / metres
	var up := Vector3.UP
	parts.ground.quad([_at(a, -1, 0), _at(a, 1, 0), _at(b, 1, 0), _at(b, -1, 0)], up, Surface.ASPHALT,
		[Vector2(0, from), Vector2(across, from), Vector2(across, to), Vector2(0, to)])
	for side: float in [-1.0, 1.0]:
		var outwards: Vector3 = a.right * side
		var outer := side * (HALF_WIDTH + WALL_THICK) / HALF_WIDTH
		var low_a: float = -0.3 - a.height if a.solid or b.solid else -SLAB
		var low_b: float = -0.3 - b.height if a.solid or b.solid else -SLAB
		parts.building.quad([_at(a, side, -OVERLAP), _at(b, side, -OVERLAP), _at(b, side, WALL_HIGH), _at(a, side, WALL_HIGH)], -outwards, CONCRETE)
		parts.building.quad([_at(a, side, WALL_HIGH), _at(b, side, WALL_HIGH), _at(b, outer, WALL_HIGH), _at(a, outer, WALL_HIGH)], up, CONCRETE)
		parts.building.quad([_at(a, outer, low_a), _at(b, outer, low_b), _at(b, outer, WALL_HIGH), _at(a, outer, WALL_HIGH)], outwards, CONCRETE)
	if not a.solid and not b.solid:
		var edge := (HALF_WIDTH + WALL_THICK) / HALF_WIDTH
		parts.building.quad([_at(a, -edge, -SLAB), _at(a, edge, -SLAB), _at(b, edge, -SLAB), _at(b, -edge, -SLAB)], Vector3.DOWN, CONCRETE.darkened(0.25))


## Wall under the deck where the filled-in ramp stops and the open part begins.
func _close_end(part: MeshPart, section: Dictionary, facing: Vector2) -> void:
	# The solid part reaches one step further than its last solid section
	var edge := (HALF_WIDTH + WALL_THICK) / HALF_WIDTH
	var other := section.duplicate()
	other.at = section.at + facing * _line[0].distance_to(_line[1])
	part.quad([_at(other, -edge, -0.3 - section.height), _at(other, edge, -0.3 - section.height), _at(other, edge, 0.0), _at(other, -edge, 0.0)],
		Vector3(facing.x, 0, facing.y), CONCRETE.darkened(0.1))


func _section(index: int, offset: Vector2) -> Dictionary:
	var facing := (_line[mini(index + 1, _line.size() - 1)] - _line[maxi(index - 1, 0)]).normalized()
	var height := height_at(index)
	return {
		"index": index, "at": _line[index] - offset, "height": height, "facing": facing,
		"right": Vector3(-facing.y, 0, facing.x), "solid": _is_solid(index),
	}


## `across` is -1 to 1 over the carriageway; `up` is metres above its surface.
func _at(section: Dictionary, across: float, up: float) -> Vector3:
	return Vector3(section.at.x, section.height + up, section.at.y) + section.right * across * HALF_WIDTH


static func _even_steps(line: PackedVector2Array) -> PackedVector2Array:
	var length := 0.0
	for i in line.size() - 1:
		length += line[i].distance_to(line[i + 1])
	var count := maxi(2, roundi(length / STEP))
	var result: PackedVector2Array = [line[0]]
	var walked := 0.0
	var i := 0
	for n in range(1, count):
		var target := length * n / count
		while walked + line[i].distance_to(line[i + 1]) < target:
			walked += line[i].distance_to(line[i + 1])
			i += 1
		result.append(line[i].move_toward(line[i + 1], target - walked))
	result.append(line[-1])
	return result
