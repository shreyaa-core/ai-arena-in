class_name TreeMaker
extends RefCounted
## Trees of Kolkata, grown in code: a trunk with real branches and a crown of leaf
## sprays. Every tree is 1 unit tall and scaled when planted. The far version is
## the same shape with far fewer, larger sprays.

enum Species { RAIN_TREE, GULMOHAR, DEBDARU, PALM }
enum { BARK, LEAVES, STRAND, FROND } # Pictures in leaves.png

## Metres tall, least and most.
const HEIGHTS := {
	Species.RAIN_TREE: Vector2(9, 15), Species.GULMOHAR: Vector2(7, 10.5),
	Species.DEBDARU: Vector2(8, 13), Species.PALM: Vector2(8, 13),
}
const BARKS := {
	Species.RAIN_TREE: Color("a08a74"), Species.GULMOHAR: Color("b5a28e"),
	Species.DEBDARU: Color("a4927d"), Species.PALM: Color("a39683"),
}
const TURN := 2.39996 # Golden angle: spreads things evenly around

static var _made := {}


static func mesh(species: Species, near: bool) -> ArrayMesh:
	var key := species * 2 + int(near)
	if not _made.has(key):
		var part := MeshPart.new()
		var rng := RandomNumberGenerator.new()
		rng.seed = 31 + species
		match species:
			Species.RAIN_TREE:
				_grow_broad(part, rng, near, species, {
					"fork": 0.34, "trunk": 0.034, "blobs": 10, "spread": 0.42, "low": 0.56, "high": 0.8, "size": 0.19,
					"flat": 0.62, "dark": Color("44702f"), "light": Color("b4cc6a"), "bloom": 0.0})
			Species.GULMOHAR:
				_grow_broad(part, rng, near, species, {
					"fork": 0.36, "trunk": 0.032, "blobs": 9, "spread": 0.38, "low": 0.62, "high": 0.8, "size": 0.17,
					"flat": 0.6, "dark": Color("4a7a30"), "light": Color("a9c862"), "bloom": 0.6})
			Species.DEBDARU:
				_grow_debdaru(part, rng, near)
			Species.PALM:
				_grow_palm(part, rng, near)
		var made := ArrayMesh.new()
		part.add_to(made, preload("res://map/materials/tree.tres"))
		_made[key] = made
	return _made[key]


static func _grow_broad(part: MeshPart, rng: RandomNumberGenerator, near: bool, species: Species, k: Dictionary) -> void:
	var bark := Surface.tint(BARKS[species], BARK)
	var fork := Vector3(rng.randf_range(-0.03, 0.03), k.fork, rng.randf_range(-0.03, 0.03))
	part.limb([Vector3(0, -0.03, 0), Vector3(0.012, k.fork * 0.5, -0.01), fork], k.trunk * 1.3, k.trunk * 0.8, 8 if near else 4, bark)
	var centre := Vector3(0, (k.low + k.high) / 2.0, 0)
	for i: int in k.blobs:
		var angle: float = i * TAU / (k.blobs - 1) + rng.randf() * 0.5
		var up := 1.0 if i == 0 else rng.randf_range(0.0, 0.75)
		var out: float = 0.0 if i == 0 else k.spread * rng.randf_range(0.62, 0.95) * (1.0 - up * 0.3)
		var blob := Vector3(cos(angle) * out, lerpf(k.low, k.high, up), sin(angle) * out)
		var radius: float = k.size * rng.randf_range(0.85, 1.1)
		if near or i % 2 == 0:
			var elbow := fork.lerp(blob, 0.5) + Vector3(0, -0.03, 0)
			part.limb([fork - Vector3(0, 0.03, 0), elbow, blob], k.trunk * 0.55, k.trunk * 0.12, 5 if near else 3, bark)
		var cards := 30 if near else 7
		var size := 0.092 if near else 0.17
		for n in cards:
			var y := 1.0 - 2.0 * (n + 0.5) / cards
			var turn := n * TURN + rng.randf() * 0.6
			var away := Vector3(cos(turn) * sqrt(1.0 - y * y), y, sin(turn) * sqrt(1.0 - y * y))
			var depth := rng.randf_range(0.6, 1.0)
			var at: Vector3 = blob + away * radius * depth * Vector3(1, k.flat, 1)
			var normal := ((at - centre).normalized() * 0.7 + away * 0.6 + Vector3.UP * 0.35).normalized()
			var lit := clampf((at.y - k.low + 0.12) * 1.5 + (depth - 0.6) * 0.7 + rng.randf() * 0.2, 0.0, 1.0)
			var color: Color = k.dark.lerp(k.light, lit)
			if k.bloom > 0.0 and y > -0.2 and rng.randf() < k.bloom:
				color = Color("e2492a").lerp(Color("ff9a50"), rng.randf() * 0.6 + lit * 0.3)
			_spray(part, rng, at, away, size * rng.randf_range(0.8, 1.25), normal, Surface.tint(color, LEAVES))


## Tall and slim, with leaves hanging down all around.
static func _grow_debdaru(part: MeshPart, rng: RandomNumberGenerator, near: bool) -> void:
	part.limb([Vector3(0, -0.03, 0), Vector3(0.004, 0.5, 0), Vector3(0, 0.95, 0)], 0.021, 0.005, 7 if near else 3, Surface.tint(BARKS[Species.DEBDARU], BARK))
	var cards := 190 if near else 44
	for i in cards:
		var t := (i + 0.5) / cards
		var y := lerpf(0.2, 1.0, t)
		var angle := i * TURN
		var out := Vector3(cos(angle), 0, sin(angle))
		var reach := 0.115 * pow(sin(PI * lerpf(0.16, 0.97, t)), 0.7) * rng.randf_range(0.55, 1.0)
		var tall := 0.075 if near else 0.13
		var wide := 0.05 if near else 0.095
		var down := (Vector3.DOWN + out * 0.45).normalized()
		var side := Vector3.UP.cross(out).rotated(out, rng.randf_range(-0.3, 0.3))
		var normal := (out * 0.9 + Vector3.UP * 0.5).normalized()
		var color := Color("3c682f").lerp(Color("94b957"), clampf(reach * 5.0 + t * 0.25 + rng.randf() * 0.2, 0.0, 1.0))
		_card(part, out * reach + Vector3(0, y - tall * 0.6, 0), side * wide, down * tall, normal, Surface.tint(color, STRAND))


static func _grow_palm(part: MeshPart, rng: RandomNumberGenerator, near: bool) -> void:
	var top := Vector3(0.07, 0.84, 0.03)
	part.limb([Vector3(0, -0.03, 0), Vector3(0.0, 0.4, 0.01), top], 0.021, 0.012, 7 if near else 3, Surface.tint(BARKS[Species.PALM], BARK))
	var fronds := 22 if near else 11
	var pieces := 3 if near else 1
	for i in fronds:
		var angle := i * TURN
		var rise := lerpf(1.0, -0.25, i / float(fronds)) # New fronds stand up, old ones hang
		var out := Vector3(cos(angle), 0, sin(angle))
		var side := Vector3(-sin(angle), 0, cos(angle)) * 0.062
		var length := rng.randf_range(0.3, 0.36)
		var color := Color("5a8a38").lerp(Color("c3cf70"), rng.randf_range(0.1, 0.55) + maxf(rise, 0.0) * 0.2)
		var from := top
		for piece in pieces:
			var bend := rise - (piece + 0.5) / pieces * 1.5
			var to := from + (out + Vector3.UP * bend).normalized() * length / pieces
			var normal := (Vector3.UP + out * 0.4).normalized()
			var u0 := piece / float(pieces)
			var u1 := (piece + 1) / float(pieces)
			part.quad([from - side, to - side, to + side, from + side], normal, Surface.tint(color, FROND),
				[Vector2(u0, 0.02), Vector2(u1, 0.02), Vector2(u1, 0.98), Vector2(u0, 0.98)])
			from = to


## A square of leaves facing roughly `away`.
static func _spray(part: MeshPart, rng: RandomNumberGenerator, at: Vector3, away: Vector3, size: float, normal: Vector3, color: Color) -> void:
	var facing := (away + Vector3(rng.randf() - 0.5, rng.randf() - 0.5, rng.randf() - 0.5) * 1.3).normalized()
	var u := facing.cross(Vector3(rng.randf() - 0.5, rng.randf() - 0.5, rng.randf() - 0.5) + Vector3(0.01, 0, 0)).normalized()
	_card(part, at, u * size, facing.cross(u) * size, normal, color)


static func _card(part: MeshPart, at: Vector3, u: Vector3, v: Vector3, normal: Vector3, color: Color) -> void:
	part.quad([at - u - v, at + u - v, at + u + v, at - u + v], normal, color, [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)])
