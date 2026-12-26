class_name Car
extends CharacterBody3D
## A car that anyone can drive by setting `throttle`, `steering` and `handbrake`.
## North (-Z) is forward, and its origin lies on the ground between the wheels.
##
## `step()` moves it by one physics step from those three and nothing else, so the
## match server can run exactly the same code (Phase 8). It is not a loose physics
## object: that would never move the same way twice on two computers. Four rays feel
## the ground, springs carry the body over kerbs, and tyres grip sideways up to a limit.
##
## It knows nothing about people. `driver` is only remembered for others to read, and
## whoever drives must call `step()`; without a driver the car does that itself.

signal crashed(metres_per_second: float, where: Vector3)
signal ran_into(body: Node3D) ## Someone on foot is in the way of the moving car
signal hurt(amount: float, by: Node, from: Vector3)
signal caught_fire
signal wrecked

const LAYER := 4 # Physics layer 3, "vehicle"
const MASK := 5 # World and other vehicles
const WORLD := 1
const ON_FOOT := 2

const REVERSE_SPEED := 7.0
const BRAKES := 15.0 # Change of speed, metres per second each second
const HANDBRAKE := 7.0
const ROLLING := 1.5
const SLIDING_GRIP := 0.3 # Share of the grip left with the handbrake on

const STEER_ANGLE := 0.6 # Radians, standing still
const STEER_RATE := 4.0 # Full lock takes a quarter of a second
const GRIP_FOR_TURNING := 0.85 # So steering alone never makes it slide
const SLIDE_TURN := 1.45 # Turns this much quicker with the handbrake on

const SPRING := 160.0
const DAMPING := 18.0
const DROOP := 0.25 # Metres the wheels reach down before they leave the ground
const FEEL_FROM := 0.8 # Metres above and below at which the ground is looked for
const GRAVITY := 18.0
const FLOOR_CLEARANCE := 0.32 # The solid body starts here, above every kerb
const LOST_BELOW := -25.0

const HARMLESS_CRASH := 6.0 # Metres per second
const CRASH_DAMAGE := 14.0 # For each metre per second above that
const FIRE_SECONDS := 4.0
const WHEELS: PackedStringArray = ["WheelFrontLeft", "WheelFrontRight", "WheelBackLeft", "WheelBackRight"]
const PAINT := preload("res://vehicles/car_material.tres")
const SOOT := preload("res://vehicles/wreck_material.tres")

@export var model: CarModel

## Wishes of the driver, from -1 to 1. Nothing else moves the car.
var throttle := 0.0
var steering := 0.0
var handbrake := false

var driver: Node3D
var strength := 0.0
## Seconds until a burning car explodes. 0 when it is not burning.
var fire_left := 0.0
var is_wreck := false
var last_hurt_by: Node
## False on a computer that only shows what the match server decides.
var decides := true

var heading := 0.0 # Radians around the vertical axis
var on_ground := false
## Metres per second at which the tyres slide sideways.
var sliding := 0.0
var home := Transform3D.IDENTITY

var _steer := 0.0
var _tilt := Vector3.ZERO # x: nose up, z: leaning left, radians
var _lean := Vector3.ZERO # Only seen: the body moves on its springs
var _still_for := 0.0
var _box := AABB()
var _wheels: Array[MeshInstance3D] = []
var _wheel_places: Array[Vector3] = []
var _rolled := 0.0
var _body: MeshInstance3D

## The visible part. Moves with the car, except to hide a correction by the server.
var looks: Node3D
@onready var _shape: CollisionShape3D = $Shape
@onready var _shadow: MeshInstance3D = $Shadow
@onready var armour: Area3D = $Armour ## What shots strike


func _ready() -> void:
	looks = model.scene.instantiate()
	add_child(looks)
	_body = looks.get_node("Body")
	_box = _body.get_aabb()
	for wheel in WHEELS:
		_wheels.append(looks.get_node(wheel))
		_wheel_places.append(_wheels[-1].position)
	for part: MeshInstance3D in [_body] + _wheels:
		part.visibility_range_end = 260.0 if part == _body else 130.0
	var box: BoxShape3D = _shape.shape # Its own copy: the scene marks it local
	# A little narrower than it looks: mirrors do not stop a car
	box.size = Vector3(_box.size.x - 0.12, _box.end.y - FLOOR_CLEARANCE - 0.1, _box.size.z - 0.06)
	_shape.position = Vector3(0, FLOOR_CLEARANCE + box.size.y / 2.0, _box.get_center().z)
	$Armour/Shape.shape = box
	$Armour/Shape.position = _shape.position
	(_shadow.mesh as PlaneMesh).size = Vector2(_box.size.x * 1.5, _box.size.z * 1.2)
	home = global_transform
	restore()


func _physics_process(delta: float) -> void:
	if not driver:
		step(delta)


func _process(_delta: float) -> void:
	_shadow.visible = not Settings.preset().shadows # The lowest quality has no real ones


func step(delta: float) -> void:
	if fire_left > 0.0 and decides:
		fire_left -= delta
		if fire_left <= 0.0:
			_become_wreck()
	if not driver or fire_left > 0.0 or is_wreck:
		throttle = 0.0
		steering = 0.0
		handbrake = handbrake if driver else true
	if is_resting():
		return
	_feel_ground(delta)
	_drive(delta)
	_place_body()
	_move(delta)
	_look_for_people()
	_show(delta)
	var still := on_ground and velocity.length() < 0.15 and throttle == 0.0 and absf(steering) < 0.01
	_still_for = _still_for + delta if still else 0.0
	if global_position.y < LOST_BELOW:
		place(home)


## A car nobody uses costs nothing.
func is_resting() -> bool:
	return _still_for > 0.6 and driver == null


## Puts the car somewhere at once, standing still. Only the direction of `where` counts.
func place(where: Transform3D) -> void:
	heading = where.basis.get_euler().y
	_tilt = Vector3.ZERO
	_steer = 0.0
	velocity = Vector3.ZERO
	_still_for = 0.0
	global_transform = Transform3D(Basis(Vector3.UP, heading), where.origin)
	reset_physics_interpolation()


## As good as new, where it was first parked.
func restore() -> void:
	strength = model.strength
	fire_left = 0.0
	is_wreck = false
	last_hurt_by = null
	_paint(PAINT)
	place(home)


## Damage from shots, crashes or explosions. `by` is whoever caused it, if anyone.
func take(amount: float, by: Node, from: Vector3) -> void:
	if is_wreck or amount <= 0.0 or not decides:
		return
	if by:
		last_hurt_by = by
	strength = maxf(strength - amount, 0.0)
	hurt.emit(amount, by, from)
	if strength <= 0.0 and fire_left <= 0.0:
		fire_left = FIRE_SECONDS
		_still_for = 0.0
		caught_fire.emit()


## Everything the next step depends on, as numbers for the network.
func motion() -> PackedFloat32Array:
	return [global_position.x, global_position.y, global_position.z, velocity.x, velocity.y, velocity.z,
		heading, _tilt.x, _tilt.z, _steer]


func set_motion(from: PackedFloat32Array) -> void:
	velocity = Vector3(from[3], from[4], from[5])
	heading = from[6]
	_tilt = Vector3(from[7], 0, from[8])
	_steer = from[9]
	_still_for = 0.0
	global_position = Vector3(from[0], from[1], from[2])
	_place_body()


func view() -> CarView:
	var seen := CarView.new()
	seen.position = global_position
	seen.velocity = velocity
	seen.heading = heading
	seen.tilt = _tilt
	seen.steer = _steer
	seen.sliding = sliding
	seen.strength = strength_share()
	seen.fire_left = fire_left
	seen.is_wreck = is_wreck
	return seen


## Shows a car that is moved elsewhere.
func show_view(seen: CarView, delta: float) -> void:
	show_strength(seen)
	var jumped := global_position.distance_to(seen.position) > 6.0
	velocity = seen.velocity
	heading = seen.heading
	_tilt = seen.tilt
	_steer = seen.steer
	sliding = seen.sliding
	global_position = seen.position
	_place_body()
	_show(delta)
	if jumped:
		reset_physics_interpolation()


func show_strength(seen: CarView) -> void:
	strength = seen.strength * model.strength
	fire_left = seen.fire_left
	if seen.is_wreck != is_wreck:
		is_wreck = seen.is_wreck
		_paint(SOOT if is_wreck else PAINT)


## Another car or an explosion shoves it.
func push(change: Vector3) -> void:
	velocity += change
	_still_for = 0.0


## Can be got into.
func is_free() -> bool:
	return driver == null and not is_wreck and fire_left <= 0.0


## Metres per second forwards; negative in reverse.
func speed() -> float:
	return velocity.dot(-Basis(Vector3.UP, heading).z)


func strength_share() -> float:
	return strength / model.strength


## Metres from the outside of the car.
func distance_to(point: Vector3) -> float:
	var inside := global_transform.affine_inverse() * point
	return inside.distance_to(inside.clamp(_box.position, _box.end))


## Half its width, its height and half its length.
func extents() -> Vector3:
	return Vector3(_box.size.x / 2.0, _box.end.y, _box.size.z / 2.0)


func _feel_ground(delta: float) -> void:
	var space := get_world_3d().direct_space_state
	var heights: PackedFloat32Array = []
	var touching := 0
	for i in 4:
		var wheel := global_transform * Vector3(_wheel_places[i].x, 0, _wheel_places[i].z)
		var up := Vector3.UP * FEEL_FROM
		var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(wheel + up, wheel - up, WORLD))
		var found: bool = not hit.is_empty() and hit.normal.y > 0.5
		touching += int(found)
		heights.append(hit.position.y if found else wheel.y - DROOP)
	var ground := (heights[0] + heights[1] + heights[2] + heights[3]) / 4.0
	var above := global_position.y - ground
	on_ground = touching >= 2 and above < DROOP

	var long := _wheel_places[2].z - _wheel_places[0].z
	var wide := _wheel_places[1].x - _wheel_places[0].x
	if on_ground:
		var nose_up := atan2((heights[0] + heights[1] - heights[2] - heights[3]) / 2.0, long)
		var left_down := atan2((heights[1] + heights[3] - heights[0] - heights[2]) / 2.0, wide)
		_tilt = _tilt.lerp(Vector3(nose_up, 0, left_down), 1.0 - exp(-12.0 * delta))
		var climbing := speed() * tan(nose_up) # Follows a ramp instead of lagging behind it
		velocity.y += (-above * SPRING - (velocity.y - climbing) * DAMPING) * delta
	else:
		velocity.y -= GRAVITY * delta
	for i in 4:
		var drop := (global_transform.affine_inverse() * Vector3(global_position.x, heights[i], global_position.z)).y
		var seat := _wheel_places[i].y + clampf(drop, -0.12, 0.12)
		_wheels[i].position.y = lerpf(_wheels[i].position.y, seat, 1.0 - exp(-25.0 * delta))


func _drive(delta: float) -> void:
	_steer = move_toward(_steer, steering, STEER_RATE * delta)
	sliding = 0.0
	if not on_ground:
		return
	var turned := Basis(Vector3.UP, heading)
	var along := velocity.dot(-turned.z)
	var grip := model.grip * (SLIDING_GRIP if handbrake else 1.0)

	# Turning, never faster than the tyres can hold
	var length := _wheel_places[2].z - _wheel_places[0].z
	var turning := along * tan(_steer * STEER_ANGLE) / length
	var most := model.grip * GRIP_FOR_TURNING / maxf(absf(along), 1.0)
	turning = clampf(turning, -most, most) * (SLIDE_TURN if handbrake else 1.0)
	heading = wrapf(heading - turning * delta, -PI, PI)

	turned = Basis(Vector3.UP, heading)
	along = velocity.dot(-turned.z)
	var before := along
	if throttle != 0.0 and along * throttle < -0.5:
		along = move_toward(along, 0.0, BRAKES * absf(throttle) * delta)
	elif throttle > 0.0:
		var pull := model.acceleration * throttle * (1.0 - pow(clampf(along / model.top_speed, 0.0, 1.0), 2.0))
		along += pull * delta * (0.4 if handbrake else 1.0)
	elif throttle < 0.0:
		along = move_toward(along, REVERSE_SPEED * throttle, model.acceleration * 0.7 * delta)
	else:
		along = move_toward(along, 0.0, (ROLLING + absf(along) * 0.06) * delta)
	if handbrake:
		along = move_toward(along, 0.0, HANDBRAKE * delta)

	var aside := velocity.dot(turned.x)
	sliding = maxf(absf(aside) - 0.8, 0.0)
	aside = move_toward(aside, 0.0, grip * delta)
	var flat := -turned.z * along + turned.x * aside
	velocity = Vector3(flat.x, velocity.y, flat.z)

	var speeding_up := (along - before) / delta
	var lean := Vector3(speeding_up * 0.0035, 0, -turning * along * 0.006)
	_lean = _lean.lerp(lean.clampf(-0.09, 0.09), 1.0 - exp(-7.0 * delta))


func _place_body() -> void:
	global_basis = Basis(Vector3.UP, heading) * Basis.from_euler(_tilt)


func _move(delta: float) -> void:
	var before := velocity
	move_and_slide()
	var hardest := 0.0
	var where := Vector3.ZERO
	for i in get_slide_collision_count():
		var touch := get_slide_collision(i)
		var way := touch.get_normal()
		if way.y > 0.7:
			continue # The ground
		way = Vector3(way.x, 0, way.z).normalized()
		var other := touch.get_collider() as Car
		var closing := -(before - (other.velocity if other else Vector3.ZERO)).dot(way)
		if closing <= 0.0:
			continue
		if other: # Equally heavy, so both end up equally fast
			other.push(-way * closing * 0.55)
			velocity = before + way * closing * 0.55
			before = velocity
			if closing > HARMLESS_CRASH:
				other.take((closing - HARMLESS_CRASH) * CRASH_DAMAGE, driver, touch.get_position())
		if closing > hardest:
			hardest = closing
			where = touch.get_position()
		if not other: # The engine keeps the speed into a wall; take it out, and bounce a little
			velocity += way * (closing * 0.12 - minf(velocity.dot(way), 0.0))
	if hardest <= 0.0:
		return
	velocity.y = minf(velocity.y, maxf(before.y, 0.0)) # Walls do not throw it up
	velocity = velocity.move_toward(Vector3(0, velocity.y, 0), 4.0 * delta)
	# Scraping along a wall turns the car along it
	var flat := Vector3(velocity.x, 0, velocity.z)
	if flat.length() > 2.0:
		var way := flat * signf(speed())
		heading = rotate_toward(heading, atan2(-way.x, -way.z), 1.2 * delta)
	if hardest > 2.0:
		crashed.emit(hardest, where)
	if hardest > HARMLESS_CRASH:
		take((hardest - HARMLESS_CRASH) * CRASH_DAMAGE, null, where)


func _look_for_people() -> void:
	if velocity.length() < 2.0:
		return
	var query := PhysicsShapeQueryParameters3D.new()
	var box := BoxShape3D.new()
	box.size = Vector3(_box.size.x, _box.end.y - 0.2, _box.size.z + 0.3)
	query.shape = box
	query.transform = global_transform * Transform3D(Basis(), Vector3(0, 0.2 + box.size.y / 2.0, _box.get_center().z))
	query.transform.origin += velocity * get_physics_process_delta_time()
	query.collision_mask = ON_FOOT
	for hit in get_world_3d().direct_space_state.intersect_shape(query, 8):
		var body: Node3D = hit.collider
		var way := body.global_position - global_position
		if way.y < extents().y - 0.3 and way.dot(velocity) > 0.0: # Not someone standing on the roof
			ran_into.emit(body)


func _show(delta: float) -> void:
	_body.rotation = _lean
	_rolled = wrapf(_rolled - speed() * delta / _wheel_places[0].y, -PI, PI)
	for i in 4:
		var turned := -_steer * STEER_ANGLE * 0.8 if i < 2 else 0.0
		_wheels[i].basis = Basis(Vector3.UP, turned) * Basis(Vector3.RIGHT, _rolled)


func _become_wreck() -> void:
	is_wreck = true
	fire_left = 0.0
	_paint(SOOT)
	wrecked.emit()


func _paint(material: Material) -> void:
	for part: MeshInstance3D in [_body] + _wheels:
		part.material_override = material
