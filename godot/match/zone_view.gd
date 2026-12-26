class_name ZoneView
extends Node3D
## The edge of the safe zone as a wall of light.

const TALL := 70.0
const COLOR := Color(0.25, 0.6, 1.0, 0.28)
const FOOT_COLOR := Color(0.6, 0.85, 1.0, 0.75)

var rounds: Round

var _wall := MeshInstance3D.new()
var _foot := MeshInstance3D.new()


func _ready() -> void:
	physics_interpolation_mode = Node.PHYSICS_INTERPOLATION_MODE_OFF
	_dress(_wall, TALL, COLOR)
	_dress(_foot, 0.5, FOOT_COLOR)
	visible = false


func _process(_delta: float) -> void:
	visible = rounds != null and rounds.zone != null
	if visible:
		var circle := rounds.zone.circle(rounds.seconds())
		position = Vector3(circle.centre.x, 0, circle.centre.y)
		scale = Vector3(maxf(circle.radius, 0.05), 1, maxf(circle.radius, 0.05))


func _dress(part: MeshInstance3D, tall: float, color: Color) -> void:
	var tube := CylinderMesh.new()
	tube.top_radius = 1.0
	tube.bottom_radius = 1.0
	tube.height = tall
	tube.cap_top = false
	tube.cap_bottom = false
	tube.radial_segments = 128
	tube.rings = 1
	var material := ShaderMaterial.new()
	material.shader = ShotEffects.SHADER
	material.set_shader_parameter("color", color)
	material.set_shader_parameter("softness", 0.0)
	part.mesh = tube
	part.material_override = material
	part.position.y = tall / 2.0 - 0.3
	part.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(part)
