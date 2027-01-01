class_name TankMaker
extends RefCounted
## The water tank on the Maidan, with stone slopes one can walk out of and a fountain.
## The map file has no water there. The real Maidan has tanks like this one, but size and
## place are made up.

const OUTLINE := Rect2(-98, 4, 56, 76)
const COPING := 1.2 # Stone edge, metres wide
const SLOPE := 4.0
const FLOOR := -1.1
const LEVEL := -0.4
const GRID := 2.0 # Metres between the points of the water, which make its waves
const WATER := preload("res://map/materials/water.tres")
const DROP := preload("res://map/materials/drop.gdshader")
const FLIGHT := preload("res://map/materials/flight.gdshader")
const STONE := Color("cfc2a8")
const BASIN := 3.2


static func shape() -> PackedVector2Array:
	return [OUTLINE.position, Vector2(OUTLINE.end.x, OUTLINE.position.y), OUTLINE.end, Vector2(OUTLINE.position.x, OUTLINE.end.y)]


## Stone and fountain. Returns the area covered, as seen from above.
static func add_stone(part: MeshPart, offset: Vector2) -> float:
	var outer := Rect2(OUTLINE.position - offset, OUTLINE.size)
	var top := outer.grow(-COPING)
	var bottom := top.grow(-SLOPE)
	_ring(part, outer, 0.0, top, 0.0, Surface.tint(STONE, Surface.PAVEMENT))
	_ring(part, top, 0.0, bottom, FLOOR, Surface.tint(STONE.darkened(0.25), Surface.PAVEMENT))
	part.level([bottom.position, Vector2(bottom.end.x, bottom.position.y), bottom.end, Vector2(bottom.position.x, bottom.end.y)], FLOOR,
		Surface.tint(Color("8f8b74"), Surface.EARTH))
	var middle := Vector3(outer.get_center().x, FLOOR, outer.get_center().y)
	part.lathe(middle, [
		Vector2(BASIN, 0), Vector2(BASIN, 1.15), Vector2(BASIN - 0.3, 1.25), Vector2(BASIN - 0.45, 1.05), Vector2(0.55, 1.0), Vector2(0.4, 2.2),
		Vector2(1.5, 2.75), Vector2(1.55, 2.9), Vector2(1.35, 2.85), Vector2(0.25, 2.7), Vector2(0.2, 3.5), Vector2(0.0, 3.6),
	], 20, STONE.lightened(0.15))
	return OUTLINE.get_area()


static func _ring(part: MeshPart, outer: Rect2, outer_height: float, inner: Rect2, inner_height: float, color: Color) -> void:
	var a: PackedVector2Array = [outer.position, Vector2(outer.end.x, outer.position.y), outer.end, Vector2(outer.position.x, outer.end.y)]
	var b: PackedVector2Array = [inner.position, Vector2(inner.end.x, inner.position.y), inner.end, Vector2(inner.position.x, inner.end.y)]
	for i in 4:
		var n := (i + 1) % 4
		var across := absf(b[i].distance_to(b[n]))
		var corners: PackedVector3Array = [Vector3(a[i].x, outer_height, a[i].y), Vector3(a[n].x, outer_height, a[n].y), Vector3(b[n].x, inner_height, b[n].y), Vector3(b[i].x, inner_height, b[i].y)]
		var normal := (corners[1] - corners[0]).cross(corners[3] - corners[0]).normalized()
		var wide := Vector2((a[n] - a[i]).length() - across, 0) / 2.0 / 8.0
		var deep := (corners[3] - corners[0]).length() / 8.0
		part.quad(corners, normal * signf(normal.y), color, [Vector2.ZERO, Vector2(across / 8.0 + wide.x * 2.0, 0), Vector2(across / 8.0 + wide.x, deep), Vector2(wide.x, deep)])


## The surface as a grid. Red of the colour is the distance to the shore, 1 is 12 m.
static func water() -> MeshInstance3D:
	var reach := SLOPE * LEVEL / FLOOR # Where the water meets the slope
	var area := Rect2(-OUTLINE.size / 2.0, OUTLINE.size).grow(-COPING - reach)
	var across := ceili(area.size.x / GRID)
	var along := ceili(area.size.y / GRID)
	var points: PackedVector3Array = []
	var normals: PackedVector3Array = []
	var colors: PackedColorArray = []
	var indices: PackedInt32Array = []
	for z in along + 1:
		for x in across + 1:
			var at := area.position + area.size * Vector2(x / float(across), z / float(along))
			var shore := minf(minf(at.x - area.position.x, area.end.x - at.x), minf(at.y - area.position.y, area.end.y - at.y))
			points.append(Vector3(at.x, 0, at.y))
			normals.append(Vector3.UP)
			colors.append(Color(clampf(shore / 12.0, 0.0, 1.0), 0, 0))
			if x < across and z < along:
				var i := z * (across + 1) + x
				indices.append_array([i, i + 1, i + across + 2, i, i + across + 2, i + across + 1])
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = points
	arrays[Mesh.ARRAY_NORMAL] = normals
	arrays[Mesh.ARRAY_COLOR] = colors
	arrays[Mesh.ARRAY_INDEX] = indices
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
	mesh.surface_set_material(0, WATER)
	var node := MeshInstance3D.new()
	node.name = "Water"
	node.mesh = mesh
	node.position = Vector3(0, LEVEL, 0)
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	node.visibility_range_end = 260.0
	return node


## Drops thrown up from the middle.
static func fountain() -> GPUParticles3D:
	var white := Color(0.86, 0.93, 0.97, 0.5)
	var how := flight({"spread": deg_to_rad(13.0), "speed": Vector2(6.0, 7.6), "size": Vector2(0.5, 1.3), "first": white, "middle": white, "last": white})
	var drop := QuadMesh.new()
	drop.size = Vector2(0.13, 0.2)
	var look := ShaderMaterial.new()
	look.shader = DROP
	drop.material = look
	var node := GPUParticles3D.new()
	node.name = "Fountain"
	node.amount = 260
	node.lifetime = 1.55
	node.preprocess = 1.5
	node.process_material = how
	node.draw_pass_1 = drop
	node.position = Vector3(0, FLOOR + 3.6, 0)
	node.visibility_aabb = AABB(Vector3(-4, -4, -4), Vector3(8, 8, 8))
	node.visibility_range_end = 140.0
	node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return node


## How particles fly, see the uniforms of flight.gdshader.
static func flight(values: Dictionary) -> ShaderMaterial:
	var how := ShaderMaterial.new()
	how.shader = FLIGHT
	for key: String in values:
		how.set_shader_parameter(key, values[key])
	return how
