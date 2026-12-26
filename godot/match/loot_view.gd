class_name LootView
extends Node3D
## Shows what lies in the streets, each thing with a soft light above it so that it can
## be seen from afar. Changes nothing in the game.

const SEEN_FROM := 70.0 # Metres
const LIGHTS := {
	Loot.Kind.GUN: Color(1.0, 0.75, 0.15, 0.5), Loot.Kind.AMMUNITION: Color(1.0, 0.45, 0.15, 0.45),
	Loot.Kind.MEDKIT: Color(0.3, 1.0, 0.45, 0.5), Loot.Kind.SHIELD: Color(0.3, 0.65, 1.0, 0.5),
}
const PICKED_UP := preload("res://assets/sounds/pickup.wav")
const HEALED := preload("res://assets/sounds/heal.wav")

# The boxes take their colours from a strip of these
const COLORS: Array[Color] = [
	Color(0.93, 0.93, 0.9), Color(0.8, 0.07, 0.07), Color(0.29, 0.33, 0.19), Color(0.85, 0.65, 0.12),
	Color(0.1, 0.27, 0.6), Color(0.45, 0.75, 1.0), Color(0.16, 0.17, 0.18),
]
enum { WHITE, RED, OLIVE, YELLOW, BLUE, LIGHT_BLUE, DARK }

var _shown := {} # Id -> Node3D
var _lights := {} # Kind -> Material
var _light: ArrayMesh
var _boxes := {} # Kind -> Mesh
var _box_material := ShaderMaterial.new()
var _voices: Array[AudioStreamPlayer3D] = []
var _next_voice := 0


func _ready() -> void:
	_light = _make_light()
	for kind: Loot.Kind in LIGHTS:
		var material := ShaderMaterial.new()
		material.shader = ShotEffects.SHADER
		material.set_shader_parameter("color", LIGHTS[kind])
		material.set_shader_parameter("softness", 1.0)
		_lights[kind] = material
	var strip := Image.create_empty(COLORS.size(), 1, false, Image.FORMAT_RGBA8)
	for i in COLORS.size():
		strip.set_pixel(i, 0, COLORS[i])
	_box_material.shader = Weapon.MATERIAL.shader
	_box_material.set_shader_parameter("picture", ImageTexture.create_from_image(strip))
	_boxes[Loot.Kind.MEDKIT] = _boxes_of([
		[Vector3(0, 0.17, 0), Vector3(0.46, 0.34, 0.2), WHITE], [Vector3(0, 0.36, 0), Vector3(0.16, 0.05, 0.06), DARK],
		[Vector3(0, 0.17, 0), Vector3(0.22, 0.07, 0.212), RED], [Vector3(0, 0.17, 0), Vector3(0.07, 0.22, 0.212), RED],
	])
	_boxes[Loot.Kind.AMMUNITION] = _boxes_of([
		[Vector3(0, 0.13, 0), Vector3(0.44, 0.26, 0.24), OLIVE], [Vector3(0, 0.27, 0), Vector3(0.46, 0.03, 0.26), DARK],
		[Vector3(0, 0.13, 0), Vector3(0.448, 0.06, 0.248), YELLOW],
	])
	_boxes[Loot.Kind.SHIELD] = _boxes_of([
		[Vector3(0, 0.27, 0), Vector3(0.4, 0.42, 0.13), BLUE], [Vector3(-0.13, 0.52, 0), Vector3(0.09, 0.1, 0.13), BLUE],
		[Vector3(0.13, 0.52, 0), Vector3(0.09, 0.1, 0.13), BLUE], [Vector3(0, 0.29, 0), Vector3(0.26, 0.2, 0.16), LIGHT_BLUE],
	])
	for i in 4:
		var voice := AudioStreamPlayer3D.new()
		voice.unit_size = 8.0
		voice.max_distance = 60.0
		voice.attenuation_filter_cutoff_hz = 20500
		add_child(voice)
		_voices.append(voice)


func watch(loot: Loot) -> void:
	loot.appeared.connect(_on_appeared)
	loot.taken.connect(func(item: Loot.Item, by: Fighter) -> void:
		_remove(item.id)
		if by:
			_play(PICKED_UP, item.place))
	loot.cleared.connect(func() -> void:
		for id: int in _shown.keys():
			_remove(id))
	for item: Loot.Item in loot.items.values():
		_on_appeared(item)


func listen_to(fighter: Fighter) -> void:
	fighter.healed.connect(func() -> void: _play(HEALED, fighter.eyes()))


func _on_appeared(item: Loot.Item) -> void:
	_remove(item.id)
	var thing := Node3D.new()
	thing.position = item.place
	thing.rotation.y = item.id * 2.4
	if item.kind == Loot.Kind.GUN:
		var gun := Fighter.GUNS[item.gun].build()
		gun.position = Vector3(0, 0.35, 0.25)
		gun.rotation.x = 0.12
		(gun.get_node("Gun") as GeometryInstance3D).visibility_range_end = SEEN_FROM
		thing.add_child(gun)
	else:
		thing.add_child(_new_part(_boxes[item.kind], _box_material))
	thing.add_child(_new_part(_light, _lights[item.kind]))
	add_child(thing)
	_shown[item.id] = thing


func _new_part(mesh: Mesh, material: Material) -> MeshInstance3D:
	var part := MeshInstance3D.new()
	part.mesh = mesh
	part.material_override = material
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	part.visibility_range_end = SEEN_FROM
	return part


func _remove(id: int) -> void:
	if _shown.has(id):
		_shown[id].queue_free()
		_shown.erase(id)


func _play(sound: AudioStream, where: Vector3) -> void:
	var voice := _voices[_next_voice]
	_next_voice = (_next_voice + 1) % _voices.size()
	voice.stream = sound
	voice.global_position = where
	voice.play()


## A soft spot on the ground and a soft upright glow, seen from every side.
func _make_light() -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	_add_square(tool, Vector3(0, 0.03, 0), Vector3(0.75, 0, 0), Vector3(0, 0, 0.75))
	for turned: Vector3 in [Vector3(0.16, 0, 0), Vector3(0, 0, 0.16)]:
		_add_square(tool, Vector3(0, 0.9, 0), turned, Vector3(0, 1.5, 0))
	return tool.commit()


func _add_square(tool: SurfaceTool, centre: Vector3, right: Vector3, up: Vector3) -> void:
	for corner: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]:
		tool.set_uv(corner)
		tool.set_normal(Vector3.UP)
		tool.add_vertex(centre + right * (corner.x * 2.0 - 1.0) + up * (corner.y * 2.0 - 1.0))


## `parts` are [centre, size, colour].
func _boxes_of(parts: Array) -> ArrayMesh:
	var tool := SurfaceTool.new()
	tool.begin(Mesh.PRIMITIVE_TRIANGLES)
	for part: Array in parts:
		var box := BoxMesh.new()
		box.size = part[1]
		var arrays := box.get_mesh_arrays()
		var uv: PackedVector2Array = arrays[Mesh.ARRAY_TEX_UV]
		uv.fill(Vector2((part[2] + 0.5) / COLORS.size(), 0.5))
		arrays[Mesh.ARRAY_TEX_UV] = uv
		var one := ArrayMesh.new()
		one.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays)
		tool.append_from(one, 0, Transform3D(Basis(), part[0]))
	return tool.commit()
