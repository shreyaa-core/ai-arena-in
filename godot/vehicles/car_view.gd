class_name CarView
extends RefCounted
## What can be seen of a car at one moment. The match server sends these.

var position := Vector3.ZERO
var velocity := Vector3.ZERO
var heading := 0.0
var tilt := Vector3.ZERO
var steer := 0.0
var sliding := 0.0
var strength := 1.0 ## Share that is left
var fire_left := 0.0
var is_wreck := false


## Somewhere between two moments. Whatever cannot be in between comes from the later one.
static func between(a: CarView, b: CarView, share: float) -> CarView:
	var view := CarView.new()
	view.position = a.position.lerp(b.position, share)
	view.velocity = a.velocity.lerp(b.velocity, share)
	view.heading = lerp_angle(a.heading, b.heading, share)
	view.tilt = a.tilt.lerp(b.tilt, share)
	view.steer = lerpf(a.steer, b.steer, share)
	view.sliding = lerpf(a.sliding, b.sliding, share)
	view.strength = b.strength
	view.fire_left = b.fire_left
	view.is_wreck = b.is_wreck
	return view
