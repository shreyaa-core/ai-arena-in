class_name PlayerInput
extends RefCounted
## What a player wants to do during one physics step. This is all the match
## server will ever be told (Phase 8), so it holds wishes, never results.

## x is right, y is back, no longer than 1.
var move := Vector2.ZERO
## Direction of view, radians around the vertical axis. 0 is north.
var yaw := 0.0
## Up is positive, radians.
var pitch := 0.0
var jump := false
var crouch := false
var sprint := false
var walk := false
var fire := false
var aim := false
var reload := false
## Get into a car or out of it.
var interact := false
## Use a health kit.
var heal := false
## Number of the gun to take in hand, or -1 to keep the one there is.
var slot := -1


## The keys held down right now. `view` is how the camera is turned.
static func from_keys(view: Vector3, walking: bool) -> PlayerInput:
	var input := PlayerInput.new()
	input.move = Input.get_vector("move_left", "move_right", "move_forward", "move_back")
	input.yaw = view.y
	input.pitch = view.x
	input.jump = _down_or_tapped("jump")
	input.crouch = Input.is_action_pressed("crouch")
	input.sprint = Input.is_action_pressed("sprint")
	input.walk = walking
	input.fire = _down_or_tapped("fire")
	input.aim = Input.is_action_pressed("aim")
	input.reload = _down_or_tapped("reload")
	input.interact = _down_or_tapped("interact")
	input.heal = _down_or_tapped("heal")
	return input


## Also true for a tap so short that the key is up again before this step.
static func _down_or_tapped(action: StringName) -> bool:
	return Input.is_action_pressed(action) or Input.is_action_just_pressed(action)
