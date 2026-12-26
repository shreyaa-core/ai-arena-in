class_name Player
extends CharacterBody3D
## A person who walks, runs, jumps and crouches. North (-Z) is forward.
##
## `step()` moves the player by one physics step from a PlayerInput and nothing
## else, so the match server can run exactly the same code (Phase 8).

const WALK := 1.6 # Metres per second
const RUN := 4.4
const SPRINT := 7.0
const CROUCH := 2.0
const AIMING := 2.8

const GROUND_GRIP := 32.0 # Change of speed, metres per second each second
const AIR_GRIP := 7.0
const TURN_RATE := 12.0
const AIM_TURN_RATE := 28.0
const FACE_SECONDS := 1.5 # How long someone armed keeps facing the view after a shot

const GRAVITY := 18.0 # Stronger than real, so jumps feel quick
const JUMP_METRES := 1.05
const LATE_JUMP := 0.12 # Seconds after leaving an edge in which a jump still counts
const EARLY_JUMP := 0.12 # Seconds before landing in which a jump is remembered

const RADIUS := 0.35
const TALL := 1.8
const LOW := 1.2
const EYES_BELOW_TOP := 0.18
const LOST_BELOW := -25.0 # Fell off the edge of the map

## Turned off for players moved by someone else: other people, or tests.
@export var listens_to_keys := true
## One of Character.PEOPLE, or empty for the one chosen in the menu.
@export var person := ""

## Has something to aim with, so faces the view while aiming or firing.
var armed := false
var crouching := false
## Height of the eyes above the feet. Crouching lowers it gradually.
var eye_height := TALL - EYES_BELOW_TOP
## Height of the ground straight below, for the shadow.
var ground_height := 0.0
## Standing on something after the last step.
var grounded := false
## Where the player looks, up is positive.
var view_pitch := 0.0

var _start := Transform3D.IDENTITY
var _since_ground := INF
var _since_jump_key := INF
var _jump_was_held := false
var _walking := false
var _facing_view := 0.0 # Seconds left

@onready var character: Character = $Character
@onready var _shape: CollisionShape3D = $Shape
@onready var _capsule: CapsuleShape3D = _shape.shape # Its own copy: the scene marks it local
@onready var _shadow: MeshInstance3D = $Shadow


func _ready() -> void:
	_start = global_transform
	floor_max_angle = deg_to_rad(50.0) # Lets the round foot of the capsule climb a 10 cm kerb
	floor_snap_length = 0.25
	character.become(person if person else Settings.character)
	_stand_or_crouch(false)


func _physics_process(delta: float) -> void:
	if listens_to_keys:
		step(_read_keys(), delta)


func _process(_delta: float) -> void:
	# The lowest quality has no real shadows, and without one people seem to float
	_shadow.visible = not Settings.preset().shadows
	var feet := get_global_transform_interpolated().origin
	_shadow.global_position = Vector3(feet.x, ground_height + 0.03, feet.z)
	_shadow.transparency = clampf((feet.y - ground_height) / 3.0, 0.0, 1.0)


func _read_keys() -> PlayerInput:
	if Input.is_action_just_pressed("walk"):
		_walking = not _walking
	var view := get_viewport().get_camera_3d()
	return PlayerInput.from_keys(view.global_rotation if view else rotation, _walking)


func step(input: PlayerInput, delta: float) -> void:
	_advance(input, delta)
	ground_height = _find_ground()
	character.show_motion(get_real_velocity(), grounded, crouching, delta, facing_view())
	character.show_aim(facing_view(), view_pitch, delta)


## The part of a step that decides where the player is. It shows nothing, so the network
## code can do it again when the match server disagrees.
func _advance(input: PlayerInput, delta: float) -> void:
	view_pitch = input.pitch
	_stand_or_crouch(input.crouch)
	var wish := Vector3(input.move.x, 0, input.move.y).limit_length().rotated(Vector3.UP, input.yaw)
	var flat := Vector3(velocity.x, 0, velocity.z)
	flat = flat.move_toward(wish * _top_speed(input), (GROUND_GRIP if grounded else AIR_GRIP) * delta)
	velocity = Vector3(flat.x, velocity.y - GRAVITY * delta, flat.z)
	_jump_if_asked(input.jump, delta)
	move_and_slide()
	grounded = is_on_floor()

	eye_height = lerpf(eye_height, height() - EYES_BELOW_TOP, 1.0 - exp(-10.0 * delta))
	_facing_view = FACE_SECONDS if armed and (input.aim or input.fire) else maxf(_facing_view - delta, 0.0)
	if facing_view():
		rotation.y = lerp_angle(rotation.y, input.yaw, 1.0 - exp(-AIM_TURN_RATE * delta))
	elif wish.length_squared() > 0.01:
		rotation.y = lerp_angle(rotation.y, atan2(-wish.x, -wish.z), 1.0 - exp(-TURN_RATE * delta))
	if global_position.y < LOST_BELOW:
		place(_start)


## Everything the next step depends on, as numbers for the network.
func motion() -> PackedFloat32Array:
	return [global_position.x, global_position.y, global_position.z, velocity.x, velocity.y, velocity.z,
		rotation.y, eye_height, minf(_since_ground, 9.0), minf(_since_jump_key, 9.0), _facing_view,
		float(crouching), float(_jump_was_held), float(grounded)]


func set_motion(from: PackedFloat32Array) -> void:
	global_position = Vector3(from[0], from[1], from[2])
	velocity = Vector3(from[3], from[4], from[5])
	rotation.y = from[6]
	eye_height = from[7]
	_since_ground = from[8]
	_since_jump_key = from[9]
	_facing_view = from[10]
	crouching = from[11] > 0.5
	_jump_was_held = from[12] > 0.5
	grounded = from[13] > 0.5
	_fit_shape()


## Puts the player somewhere at once, standing still.
func place(where: Transform3D) -> void:
	global_transform = where
	velocity = Vector3.ZERO
	reset_physics_interpolation()


## Looking where the camera looks, and walking sideways or backwards if need be.
func facing_view() -> bool:
	return _facing_view > 0.0


func eyes() -> Vector3:
	return global_position + Vector3.UP * eye_height


func height() -> float:
	return _capsule.height


func _top_speed(input: PlayerInput) -> float:
	if crouching:
		return CROUCH
	if input.walk:
		return WALK
	if armed and input.aim:
		return AIMING
	# Sprinting works forwards and diagonally, not sideways, backwards or while shooting
	return SPRINT if input.sprint and input.move.y < -0.5 and not (armed and input.fire) else RUN


func _jump_if_asked(held: bool, delta: float) -> void:
	_since_ground = 0.0 if grounded else _since_ground + delta
	_since_jump_key = 0.0 if held and not _jump_was_held else _since_jump_key + delta
	_jump_was_held = held
	if _since_jump_key <= EARLY_JUMP and _since_ground <= LATE_JUMP and not crouching:
		velocity.y = sqrt(2.0 * GRAVITY * JUMP_METRES)
		_since_ground = INF
		_since_jump_key = INF


func _stand_or_crouch(wanted: bool) -> void:
	if crouching and not wanted and not _has_headroom():
		return
	crouching = wanted
	_fit_shape()


func _fit_shape() -> void:
	_capsule.height = LOW if crouching else TALL
	_shape.position.y = _capsule.height / 2.0


func _has_headroom() -> bool:
	var standing := CapsuleShape3D.new()
	standing.radius = RADIUS - 0.03
	standing.height = TALL - 0.1
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = standing
	query.transform = Transform3D(Basis(), global_position + Vector3.UP * (TALL / 2.0 + 0.05))
	query.collision_mask = collision_mask
	query.exclude = [get_rid()]
	return get_world_3d().direct_space_state.intersect_shape(query, 1).is_empty()


func _find_ground() -> float:
	if grounded:
		return global_position.y
	var from := global_position + Vector3.UP * 0.3
	var query := PhysicsRayQueryParameters3D.create(from, from + Vector3.DOWN * 40.0, collision_mask, [get_rid()])
	var hit := get_world_3d().direct_space_state.intersect_ray(query)
	return hit.position.y if hit else global_position.y - 40.0
