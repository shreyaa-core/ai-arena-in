class_name Weapon
extends Resource
## Everything that makes one gun different from another. Files are in combat/weapons/.

@export var label := ""
@export var model: PackedScene
@export var sound: AudioStream

@export_group("Damage")
@export var damage := 20.0 ## Per pellet, to the body, up close
@export var pellets := 1
@export var head_factor := 2.0
@export var full_metres := 40.0 ## Full damage up to here, falling to FAR_SHARE at `range_metres`
@export var range_metres := 100.0 ## Shots end here

@export_group("Handling")
@export var automatic := false ## Keeps firing while the trigger is held
@export var shot_seconds := 0.2
@export var magazine := 30
@export var reserve := 120
@export var reload_seconds := 2.0
@export var hip_spread := 1.5 ## Degrees off target at worst, standing still
@export var aim_spread := 0.3
@export var spread_per_shot := 0.25 ## Added by each shot, lost again within a moment
@export var kick := 0.6 ## Degrees the view jumps up per shot
@export var aim_fov := 50.0
@export var scope := false ## Aiming looks through a scope instead of over the shoulder

@export_group("Held")
@export var two_handed := true
@export var support := Vector3.ZERO ## Where the left hand goes, from the trigger hand
@export var muzzle := Vector3.ZERO

const MATERIAL := preload("res://combat/gun_material.tres") # The characters' shader, so browsers prepare nothing new
const FAR_SHARE := 0.5
const LEG_FACTOR := 0.75


## Damage of one pellet that flew `metres` and struck `part`: "head", "body" or "legs".
func damage_at(metres: float, part: String) -> float:
	var worn := clampf(inverse_lerp(full_metres, range_metres, metres), 0.0, 1.0)
	var factor: float = {"head": head_factor, "legs": LEG_FACTOR}.get(part, 1.0)
	return damage * lerpf(1.0, FAR_SHARE, worn) * factor


## The gun as a thing to put in someone's hands.
func build() -> Node3D:
	var gun: Node3D = model.instantiate()
	(gun.get_node("Gun") as MeshInstance3D).material_override = MATERIAL
	return gun
