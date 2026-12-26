class_name CameraRig
extends Node3D
## Looks over a player's right shoulder, or follows the car they drive. The mouse
## turns it; walls push it closer.
## Runs once per picture instead of per physics step, so looking around never lags.

const LOOK := 0.0025 # Radians per pixel at look speed 1
const LOWEST := -1.25
const HIGHEST := 1.1

const SHOULDER := Vector3(0.55, 0.12, 0) # From the eyes, seen from behind
const BACK := 2.9
const BACK_AIMING := 1.7
const ROOM := 0.2 # Kept free around the camera
const PULL_BACK_RATE := 5.0
const HIDE_BELOW := 0.75 # Metres at which the player would fill the picture

const RIDE_HEIGHT := 1.7 # Above the ground, when following a car
const RIDE_BACK := 6.3
const RIDE_PITCH := -0.16
const RIDE_REST := 1.0 # Seconds without the mouse before it turns behind the car again
const RIDE_TURN_RATE := 3.0
const RIDE_FAST := 30.0 # Metres per second at which the view is widest

const FOV := 70.0
const SPRINT_FOV := 77.0

@export var target: Player

## The car to follow instead of the player, or null.
var ride: CharacterBody3D
## The visible part of that car.
var ride_looks: Node3D
## Set by whoever carries the gun: the angle of view while aiming, or 0.
var zoom_fov := 0.0
## Looking through a scope: straight from the eyes, without the player in the picture.
var scoped := false

var yaw := 0.0
var pitch := -0.12
var _distance := BACK
var _side := 1.0 # Share of the way to the shoulder, after walls
var _untouched := INF # Seconds since the mouse last turned it

@onready var camera: Camera3D = $Camera


func _ready() -> void:
	yaw = target.global_rotation.y
	_follow(1000.0)


func _process(delta: float) -> void:
	_follow(delta)


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
		look(event.screen_relative * LOOK * Settings.look_speed * camera.fov / FOV)


## x turns right, y looks down, in radians.
func look(turn: Vector2) -> void:
	_untouched = 0.0
	yaw = wrapf(yaw - turn.x, -PI, PI)
	pitch = clampf(pitch - turn.y, LOWEST, HIGHEST)


## Goes to the target at once, for example after `Player.place()`.
func jump_to_target() -> void:
	_distance = BACK
	_side = 1.0
	_follow(1000.0)


func _follow(delta: float) -> void:
	_untouched += delta
	if ride:
		_follow_ride(delta)
		return
	var gently := 1.0 - exp(-PULL_BACK_RATE * delta)
	var turned := Basis.from_euler(Vector3(pitch, yaw, 0))
	# What is seen of the target, not its body, which the match server may correct with a jerk
	var eyes := target.character.get_global_transform_interpolated().origin + Vector3.UP * target.eye_height
	var space := get_world_3d().direct_space_state
	# Closer at once, so no wall is ever in the picture; back again gently
	var side := 0.0 if scoped else free_share(space, eyes, turned * SHOULDER)
	_side = side if side < _side else lerpf(_side, side, gently)
	global_transform = Transform3D(turned, eyes + turned * SHOULDER * _side)
	var back := BACK_AIMING if zoom_fov else BACK
	var free := 0.0 if scoped else back * free_share(space, global_position, turned.z * back)
	_distance = lerpf(_distance, free, 1.0 - exp(-2.0 * PULL_BACK_RATE * delta))
	if free < back:
		_distance = minf(_distance, free)
	camera.position = Vector3(0, 0, _distance)
	target.character.visible = not scoped and eyes.distance_to(camera.global_position) > HIDE_BELOW

	var speed := Vector2(target.velocity.x, target.velocity.z).length()
	var rush := clampf(inverse_lerp(Player.RUN, Player.SPRINT, speed), 0.0, 1.0)
	var fov := zoom_fov if zoom_fov else lerpf(FOV, SPRINT_FOV, rush)
	camera.fov = fov if scoped else lerpf(camera.fov, fov, 1.0 - exp(-12.0 * delta))


func _follow_ride(delta: float) -> void:
	var car := ride_looks.get_global_transform_interpolated()
	var speed := Vector2(ride.velocity.x, ride.velocity.z).length()
	if _untouched > RIDE_REST and ride.velocity.dot(-car.basis.z) > -0.5: # Not in reverse
		var gently := 1.0 - exp(-RIDE_TURN_RATE * delta)
		yaw = lerp_angle(yaw, car.basis.get_euler().y, gently)
		pitch = lerpf(pitch, RIDE_PITCH, gently)
	var turned := Basis.from_euler(Vector3(pitch, yaw, 0))
	global_transform = Transform3D(turned, car.origin + Vector3.UP * RIDE_HEIGHT)
	var free := RIDE_BACK * free_share(get_world_3d().direct_space_state, global_position, turned.z * RIDE_BACK)
	_distance = minf(lerpf(_distance, free, 1.0 - exp(-PULL_BACK_RATE * delta)), free)
	camera.position = Vector3(0, 0, _distance)
	camera.fov = lerpf(camera.fov, lerpf(FOV, SPRINT_FOV, clampf(speed / RIDE_FAST, 0.0, 1.0)), 1.0 - exp(-4.0 * delta))


## Where the line of sight starts: beside the right shoulder, or nearer when a wall is
## there. The match server uses this too, to know what is under someone's crosshair.
static func sight_from(space: PhysicsDirectSpaceState3D, eyes: Vector3, turned: Basis) -> Vector3:
	return eyes + turned * SHOULDER * free_share(space, eyes, turned * SHOULDER)


## How much of the way from `start` along `reach` is free of walls.
static func free_share(space: PhysicsDirectSpaceState3D, start: Vector3, reach: Vector3) -> float:
	var ball := SphereShape3D.new()
	ball.radius = ROOM
	var query := PhysicsShapeQueryParameters3D.new()
	query.shape = ball
	query.transform = Transform3D(Basis(), start)
	query.motion = reach
	query.collision_mask = 1
	return space.cast_motion(query)[0]
