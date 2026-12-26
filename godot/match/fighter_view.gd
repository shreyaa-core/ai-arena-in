class_name FighterView
extends RefCounted
## What others can see of a fighter at one moment. The match server sends these, so
## it holds nothing they should not know, such as health.

var position := Vector3.ZERO
var velocity := Vector3.ZERO
var yaw := 0.0
var pitch := 0.0
var crouching := false
var grounded := true
var facing_view := false
var gun := 0
var reload := -1.0 ## Share of a reload that is done, or -1
var car: Car


## Somewhere between two moments. Whatever cannot be in between comes from the earlier one.
static func between(a: FighterView, b: FighterView, share: float) -> FighterView:
	var view := FighterView.new()
	view.position = a.position.lerp(b.position, share)
	view.velocity = a.velocity.lerp(b.velocity, share)
	view.yaw = lerp_angle(a.yaw, b.yaw, share)
	view.pitch = lerpf(a.pitch, b.pitch, share)
	view.crouching = a.crouching
	view.grounded = a.grounded
	view.facing_view = a.facing_view
	view.gun = a.gun
	view.reload = a.reload
	view.car = a.car
	return view
