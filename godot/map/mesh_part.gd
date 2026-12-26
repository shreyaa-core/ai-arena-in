class_name MeshPart
extends RefCounted
## Collects triangles that share one material, then turns them into a mesh and a
## collision shape. Triangles are turned to face the given normal, so callers
## need not care about point order.

var _vertices: PackedVector3Array = []
var _normals: PackedVector3Array = []
var _uvs: PackedVector2Array = []
var _colors: PackedColorArray = []
var _indices: PackedInt32Array = []
var _solid_indices: PackedInt32Array = []

## Turn off for things that shots and players pass through, such as cloth.
var solid := true


func is_empty() -> bool:
	return _indices.is_empty()


## Corners in order around the edge, with matching `uvs`. Without them, the picture
## is laid out in metres from the first corner.
func quad(corners: PackedVector3Array, normal: Vector3, color: Color, uvs: PackedVector2Array = []) -> void:
	if uvs.is_empty():
		var size := Vector2(corners[0].distance_to(corners[1]), corners[1].distance_to(corners[2])) / 8.0
		uvs = [Vector2.ZERO, Vector2(size.x, 0), size, Vector2(0, size.y)]
	var base := _vertices.size()
	for i in 4:
		_point(corners[i], normal, uvs[i], color)
	_triangle(base, base + 1, base + 2, normal)
	_triangle(base, base + 2, base + 3, normal)


## A level polygon at height `y`. The picture is laid out in metres,
## see Surface.METRES.
## Returns the area filled, so callers can tell when a shape failed.
func level(polygon: PackedVector2Array, y: float, color: Color, normal := Vector3.UP) -> float:
	var triangles := Geometry2D.triangulate_polygon(polygon)
	if triangles.is_empty():
		# An outline that touches itself. Cut it up until the parts are simple
		var filled := 0.0
		if absf(StreetPlan.area_of(polygon)) > StreetPlan.SMALLEST_PIECE:
			for half in StreetPlan.halves(polygon, StreetPlan.box_of(polygon).get_center()):
				filled += level(half, y, color, normal)
		return filled
	var base := _vertices.size()
	var metres: float = Surface.METRES.get(Surface.layer_of(color), 8.0)
	for point in polygon:
		_point(Vector3(point.x, y, point.y), normal, point / metres, color)
	var area := 0.0
	for i in range(0, triangles.size(), 3):
		var a := polygon[triangles[i]]
		var b := polygon[triangles[i + 1]]
		var c := polygon[triangles[i + 2]]
		area += absf((b - a).cross(c - a)) / 2.0
		_triangle(base + triangles[i], base + triangles[i + 1], base + triangles[i + 2], normal)
	return area


## A closed box standing on its base; `facing` is the direction of its length.
func box(base: Vector3, size: Vector3, facing: Vector2, color: Color) -> void:
	var along := Vector3(facing.x, 0, facing.y) * size.z / 2.0
	var across := Vector3(-facing.y, 0, facing.x) * size.x / 2.0
	var up := Vector3(0, size.y, 0)
	for side: Array in [[along, across], [-along, across], [across, along], [-across, along]]:
		var a: Vector3 = base + side[0] - side[1]
		var b: Vector3 = base + side[0] + side[1]
		quad([a, b, b + up, a + up], side[0].normalized(), color)
	quad([base + up - along - across, base + up - along + across, base + up + along + across, base + up + along - across], Vector3.UP, color)


## A round shape standing on `base`: `profile` lists radius and height, bottom first.
func lathe(base: Vector3, profile: PackedVector2Array, sides: int, color: Color) -> void:
	for i in profile.size() - 1:
		var low := profile[i]
		var high := profile[i + 1]
		var slope := (high - low).normalized()
		for side in sides:
			var a := Vector3.RIGHT.rotated(Vector3.UP, TAU * side / sides)
			var b := Vector3.RIGHT.rotated(Vector3.UP, TAU * (side + 1) / sides)
			var normal_a := (a * slope.y - Vector3.UP * slope.x).normalized()
			var normal_b := (b * slope.y - Vector3.UP * slope.x).normalized()
			_smooth_quad(
				[base + a * low.x + Vector3.UP * low.y, base + b * low.x + Vector3.UP * low.y, base + b * high.x + Vector3.UP * high.y, base + a * high.x + Vector3.UP * high.y],
				[normal_a, normal_b, normal_b, normal_a], color, Rect2(side / float(sides), low.y / 8.0, 1.0 / sides, (high.y - low.y) / 8.0))


## A tapering branch through `points`.
func limb(points: PackedVector3Array, thick: float, thin: float, sides: int, color: Color) -> void:
	var rings: Array[PackedVector3Array] = []
	var normals: Array[PackedVector3Array] = []
	for i in points.size():
		var along := (points[mini(i + 1, points.size() - 1)] - points[maxi(i - 1, 0)]).normalized()
		var side := along.cross(Vector3.RIGHT if absf(along.y) > 0.9 else Vector3.UP).normalized()
		var radius := lerpf(thick, thin, i / float(points.size() - 1))
		var ring: PackedVector3Array = []
		var out: PackedVector3Array = []
		for n in sides + 1:
			out.append(side.rotated(along, TAU * n / sides))
			ring.append(points[i] + out[-1] * radius)
		rings.append(ring)
		normals.append(out)
	for i in points.size() - 1:
		for n in sides:
			_smooth_quad([rings[i][n], rings[i][n + 1], rings[i + 1][n + 1], rings[i + 1][n]],
				[normals[i][n], normals[i][n + 1], normals[i + 1][n + 1], normals[i + 1][n]], color, Rect2(n / float(sides), i, 1.0 / sides, 1.0))


func add_to(mesh: ArrayMesh, material: Material) -> void:
	if is_empty():
		return
	var arrays := []
	arrays.resize(Mesh.ARRAY_MAX)
	arrays[Mesh.ARRAY_VERTEX] = _vertices
	arrays[Mesh.ARRAY_NORMAL] = _normals
	arrays[Mesh.ARRAY_TEX_UV] = _uvs
	arrays[Mesh.ARRAY_COLOR] = _colors
	arrays[Mesh.ARRAY_INDEX] = _indices
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays, [], {}, Mesh.ARRAY_FLAG_COMPRESS_ATTRIBUTES)
	mesh.surface_set_material(mesh.get_surface_count() - 1, material)


## Three points per solid triangle, for collision.
func faces() -> PackedVector3Array:
	var result: PackedVector3Array = []
	result.resize(_solid_indices.size())
	for i in _solid_indices.size():
		result[i] = _vertices[_solid_indices[i]]
	return result


func _point(position: Vector3, normal: Vector3, uv: Vector2, color: Color) -> void:
	_vertices.append(position)
	_normals.append(normal)
	_uvs.append(uv)
	_colors.append(color)


func _smooth_quad(corners: PackedVector3Array, normals: PackedVector3Array, color: Color, picture: Rect2) -> void:
	var base := _vertices.size()
	var uvs: PackedVector2Array = [picture.position, Vector2(picture.end.x, picture.position.y), picture.end, Vector2(picture.position.x, picture.end.y)]
	for i in 4:
		_point(corners[i], normals[i], uvs[i], color)
	var facing := normals[0] + normals[1] + normals[2] + normals[3]
	_triangle(base, base + 1, base + 2, facing)
	_triangle(base, base + 2, base + 3, facing)


func _triangle(a: int, b: int, c: int, normal: Vector3) -> void:
	# Godot draws the side from which the points run clockwise
	var turn := (_vertices[b] - _vertices[a]).cross(_vertices[c] - _vertices[a]).dot(normal)
	if turn == 0.0:
		return
	var points: PackedInt32Array = [a, c, b] if turn > 0.0 else [a, b, c]
	_indices.append_array(points)
	if solid:
		_solid_indices.append_array(points)
