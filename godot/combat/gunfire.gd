class_name Gunfire
extends RefCounted
## Works out what a shot strikes. Shots arrive at once; there is no bullet in flight.

const STOPS := 1 | Hitbox.LAYER # World, bodies and the armour of cars

enum Hit { NOTHING, WALL, PERSON, CAR }


## Where one pellet ended.
class Strike:
	var point := Vector3.ZERO
	var normal := Vector3.UP
	var metres := 0.0
	var kind := Hit.NOTHING
	var hitbox: Hitbox ## Only for people
	var car: Node3D ## Only for cars


## The crosshair and the gun are not in the same place. So this first finds the point
## under the crosshair, on the line from `view` along `direction`, and then fires at it
## from the `eye`. A wall right in front of the shooter therefore stops the shot.
static func fire(space: PhysicsDirectSpaceState3D, gun: Weapon, eye: Vector3, view: Vector3, direction: Vector3,
		spread_degrees: float, chance: RandomNumberGenerator, own: Array[RID]) -> Array[Strike]:
	var strikes: Array[Strike] = []
	var frame := Basis.looking_at(direction, Vector3.UP if absf(direction.y) < 0.99 else Vector3.RIGHT)
	for i in gun.pellets:
		var off := deg_to_rad(spread_degrees) * sqrt(chance.randf()) # sqrt: evenly over the circle
		var around := chance.randf() * TAU
		var way := frame * Vector3(cos(around) * tan(off), sin(around) * tan(off), -1.0).normalized()
		var target := _ray(space, view, view + way * gun.range_metres, own).point
		var line := (target - eye).normalized()
		strikes.append(_ray(space, eye, eye + line * gun.range_metres, own))
	return strikes


static func _ray(space: PhysicsDirectSpaceState3D, from: Vector3, to: Vector3, own: Array[RID]) -> Strike:
	var query := PhysicsRayQueryParameters3D.create(from, to, STOPS, own)
	query.collide_with_areas = true
	var hit := space.intersect_ray(query)
	var strike := Strike.new()
	strike.point = hit.position if hit else to
	strike.metres = from.distance_to(strike.point)
	if hit:
		strike.normal = hit.normal
		strike.hitbox = hit.collider as Hitbox
		if strike.hitbox:
			strike.kind = Hit.PERSON
		elif hit.collider is Area3D: # The only other thing on that layer
			strike.kind = Hit.CAR
			strike.car = hit.collider.get_parent()
		else:
			strike.kind = Hit.WALL
	return strike
