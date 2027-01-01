class_name PropMaker
extends RefCounted
## Street furniture, modelled in code. Each kind is one mesh, drawn many times at once.
## Every piece stands at the origin and faces +X, towards the road.

enum Kind { BENCH, TEA_STALL, POST_BOX, PLANTER }

const VISIBLE := 110.0
## Width along the pavement, height and depth of the solid part.
const SOLID := {
	Kind.BENCH: Vector3(0.55, 0.5, 1.8), Kind.TEA_STALL: Vector3(1.0, 1.0, 1.9),
	Kind.POST_BOX: Vector3(0.45, 1.5, 0.45), Kind.PLANTER: Vector3(0.8, 0.75, 0.8),
}
const WOOD := Color("8a5a35")
const IRON := Color("37423e")
const CONCRETE := Color("bdb6a8")

static var _made := {}


static func mesh(kind: Kind) -> ArrayMesh:
	if not _made.has(kind):
		var part := MeshPart.new()
		match kind:
			Kind.BENCH:
				_bench(part)
			Kind.TEA_STALL:
				_tea_stall(part)
			Kind.POST_BOX:
				_post_box(part)
			Kind.PLANTER:
				_planter(part)
		var made := ArrayMesh.new()
		part.add_to(made, CityBuilder.CITY_MATERIAL)
		_made[kind] = made
	return _made[kind]


static func _bench(part: MeshPart) -> void:
	for z: float in [-0.7, 0.7]:
		part.box(Vector3(0, 0, z), Vector3(0.45, 0.4, 0.12), Vector2.DOWN, CONCRETE)
		part.box(Vector3(-0.24, 0.4, z), Vector3(0.06, 0.45, 0.08), Vector2.DOWN, IRON)
	for i in 4:
		part.box(Vector3(-0.17 + i * 0.12, 0.4, 0), Vector3(0.1, 0.045, 1.8), Vector2.DOWN, WOOD.lightened(0.08 * (i % 2)))
	for i in 2:
		part.box(Vector3(-0.2, 0.55 + i * 0.16, 0), Vector3(0.035, 0.11, 1.8), Vector2.DOWN, WOOD)


## A cha stall: counter, kettle, jars of biscuits, clay cups, and a lantern under the roof.
static func _tea_stall(part: MeshPart) -> void:
	var paint := Color("2f6f8f")
	part.box(Vector3(0, 0.12, 0), Vector3(0.9, 0.78, 1.8), Vector2.DOWN, paint)
	part.box(Vector3(0.46, 0.3, 0), Vector3(0.02, 0.42, 1.6), Vector2.DOWN, Color("e8b43a"))
	part.box(Vector3(0.05, 0.9, 0), Vector3(1.1, 0.06, 1.95), Vector2.DOWN, WOOD)
	for x: float in [-0.42, 0.45]:
		for z: float in [-0.85, 0.85]:
			part.box(Vector3(x, 0, z), Vector3(0.05, 2.1, 0.05), Vector2.DOWN, IRON)
	for i in 6: # Striped cloth roof
		var z := -1.2 + i * 0.4
		var color := Color("c8402f") if i % 2 else Color("f1e6cf")
		var corners: PackedVector3Array = [Vector3(-0.7, 2.28, z), Vector3(-0.7, 2.28, z + 0.4), Vector3(1.0, 1.98, z + 0.4), Vector3(1.0, 1.98, z)]
		part.quad(corners, Vector3(0.17, 1, 0).normalized(), color)
		part.quad(corners, Vector3(-0.17, -1, 0).normalized(), color.darkened(0.4))
		part.quad([corners[3] + Vector3(0, -0.16, 0), corners[2] + Vector3(0, -0.16, 0), corners[2], corners[3]], Vector3.RIGHT, color.darkened(0.1))
	part.lathe(Vector3(0.05, 0.96, -0.5), [Vector2(0.13, 0), Vector2(0.17, 0.1), Vector2(0.12, 0.24), Vector2(0.03, 0.28), Vector2(0, 0.32)], 10, Color("b9bec2"))
	for i in 3:
		part.lathe(Vector3(-0.2, 0.96, 0.05 + i * 0.27), [Vector2(0.09, 0), Vector2(0.09, 0.22), Vector2(0.06, 0.25), Vector2(0, 0.28)], 8, [Color("d9a34a"), Color("c97b3a"), Color("e6cf95")][i])
	for i in 5:
		part.lathe(Vector3(0.38, 0.96, -0.15 + i * 0.12), [Vector2(0.025, 0), Vector2(0.04, 0.08), Vector2(0, 0.08)], 6, Color("a8552f"))
	part.lathe(Vector3(0.2, 1.72, 0.1), [Vector2(0, 0), Vector2(0.09, 0.05), Vector2(0.09, 0.17), Vector2(0, 0.22)], 8, Surface.tint(Color("ffd08a"), Surface.LIGHT))


static func _post_box(part: MeshPart) -> void:
	var red := Color("c0261c")
	part.lathe(Vector3.ZERO, [Vector2(0.25, 0), Vector2(0.25, 0.14), Vector2(0.21, 0.18)], 14, Color("1d1f22"))
	part.lathe(Vector3(0, 0.18, 0), [Vector2(0.21, 0), Vector2(0.21, 1.08), Vector2(0.27, 1.12), Vector2(0.27, 1.18), Vector2(0.18, 1.29), Vector2(0, 1.34)], 14, red)
	part.box(Vector3(0.2, 1.1, 0), Vector3(0.04, 0.05, 0.22), Vector2.DOWN, Color("141414"))
	part.box(Vector3(0.2, 0.72, 0), Vector3(0.03, 0.2, 0.18), Vector2.DOWN, Color("f1ead8"))


static func _planter(part: MeshPart) -> void:
	part.lathe(Vector3.ZERO, [Vector2(0.28, 0), Vector2(0.4, 0.5), Vector2(0.44, 0.52), Vector2(0.44, 0.6), Vector2(0.36, 0.6), Vector2(0.34, 0.5), Vector2(0, 0.5)], 12, CONCRETE)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	for i in 26: # Leaves and flowers
		var way := Vector3.RIGHT.rotated(Vector3.UP, i * TreeMaker.TURN)
		var out := way * rng.randf_range(0.15, 0.5)
		var side := way.cross(Vector3.UP) * 0.07
		var root := way * 0.08 + Vector3.UP * 0.5
		var tip := root + out + Vector3.UP * rng.randf_range(0.2, 0.55)
		var green := Color("4d7a35").lerp(Color("8fb050"), rng.randf())
		var normal := (tip - root).cross(side).normalized()
		for face: float in [1.0, -1.0]:
			part.quad([root - side * 0.3, root + side * 0.3, tip + side, tip - side], normal * face, green)
		if i % 4 == 0:
			part.box(tip, Vector3(0.07, 0.07, 0.07), Vector2.DOWN, [Color("e2542f"), Color("f0b429"), Color("d94a86")][i / 4 % 3])
