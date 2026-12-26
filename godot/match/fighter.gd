class_name Fighter
extends Player
## A player with guns and health. Moves like any Player; this adds what combat needs.
##
## Everything happens in `step()` from a PlayerInput, so the match server can run it
## and practice opponents can be played by a script.

signal fired(shooter: Fighter, strikes: Array[Gunfire.Strike])
signal struck(victim: Fighter, amount: float, in_the_head: bool)
signal eliminated(victim: Fighter, by: Fighter)
signal reload_started
signal trigger_clicked ## Nothing left to fire
signal struck_car(car: Car)
signal interacted ## Wants to get into a car or out of it
signal sat_down_or_got_up

const GUNS: Array[Weapon] = [
	preload("res://combat/weapons/rifle.tres"), preload("res://combat/weapons/smg.tres"),
	preload("res://combat/weapons/shotgun.tres"), preload("res://combat/weapons/sniper.tres"),
	preload("res://combat/weapons/pistol.tres"),
]
const AIM_SECONDS := 0.2
const SAFE_SECONDS := 2.5 # After coming back, or until the first shot
const LAYER := 2
const MASK := 7

## The camera of whoever plays this fighter on this computer, if anyone.
var rig: CameraRig
var title := ""
var arsenal := Arsenal.new(GUNS)
## The car this fighter drives, or null.
var car: Car

var _aimed := 0.0 # 0 from the hip, 1 fully aimed
var _aiming := false
var _bloom := 0.0 # Degrees added by recent shots
var _last_hurt_by: Fighter
var _chance := RandomNumberGenerator.new()
var _luck := randi()
var _hitboxes: Array[Hitbox] = []
var _own: Array[RID] = []
var _trigger_was_held := false
var _interact_was_held := false
var _trigger_ready := false # The click that catches the mouse is not a shot

@onready var health: Health = $Health


func _ready() -> void:
	super()
	_hitboxes = Hitbox.dress(character.skeleton(), health)
	for box in _hitboxes:
		_own.append(box.get_rid())
	health.died.connect(_on_died)
	armed = true
	_take_in_hand()


func _process(delta: float) -> void:
	super(delta)
	if rig:
		rig.zoom_fov = arsenal.gun().aim_fov if _aiming else 0.0
		rig.scoped = scoped()


func step(input: PlayerInput, delta: float) -> void:
	if not health.alive():
		super(PlayerInput.new(), delta)
		return
	if input.interact and not _interact_was_held:
		interacted.emit()
	_interact_was_held = input.interact
	if car:
		_steer_car(input)
		return
	super(input, delta)
	_aiming = input.aim and arsenal.reload_left <= 0.0
	_aimed = move_toward(_aimed, float(_aiming), delta / AIM_SECONDS)
	_bloom = lerpf(_bloom, 0.0, 1.0 - exp(-6.0 * delta))

	var before := arsenal.current
	var was_reloading := arsenal.reload_left > 0.0
	var shot := arsenal.step(delta, input.fire, input.reload, input.slot)
	if arsenal.current != before:
		_aimed = 0.0
		_take_in_hand()
	character.show_reload(arsenal.reload_share())
	if arsenal.reload_left > 0.0 and not was_reloading:
		reload_started.emit()
	if shot:
		_fire(input)
	elif input.fire and not _trigger_was_held and arsenal.loaded[arsenal.current] + arsenal.spare[arsenal.current] == 0:
		trigger_clicked.emit()
	_trigger_was_held = input.fire


func eyes() -> Vector3:
	return car.global_position + Vector3.UP * 1.1 if car else super()


## Sits down at the wheel. Whoever drives cannot be seen or struck, only the car.
func get_in(which: Car) -> void:
	car = which
	car.driver = self
	health.safe_left = 0.0
	_aiming = false
	_aimed = 0.0
	_facing_view = 0.0
	visible = false
	_be_solid(false)
	if rig:
		rig.ride = car
	sat_down_or_got_up.emit()


func get_out(where: Transform3D) -> void:
	car.driver = null
	car = null
	if rig:
		rig.ride = null
	visible = true
	place(where)
	if health.alive():
		_be_solid(true)
		sat_down_or_got_up.emit()


## Loses health because of `by`, if anyone. Returns how much.
func lose(amount: float, by: Fighter, from: Vector3) -> float:
	if by:
		_last_hurt_by = by
	var lost := health.take(amount, from)
	if by and by != self and lost > 0.0:
		by.struck.emit(self, lost, false)
	return lost


## Degrees a shot may miss by, right now.
func spread() -> float:
	var gun := arsenal.gun()
	var moving := Vector2(velocity.x, velocity.z).length() / RUN
	var steady := lerpf(gun.hip_spread, gun.aim_spread, _aimed) * (1.0 + 0.8 * moving) + _bloom
	if not is_on_floor():
		return steady * 2.5
	return steady * (0.7 if crouching else 1.0)


func scoped() -> bool:
	return arsenal.gun().scope and _aimed >= 1.0


func come_back(where: Transform3D) -> void:
	place(where)
	collision_mask = MASK
	_be_solid(true)
	armed = true
	_last_hurt_by = null
	_bloom = 0.0
	health.restore(SAFE_SECONDS)
	arsenal.refill()
	character.show_life()
	_take_in_hand()


func _read_keys() -> PlayerInput:
	var input := super()
	if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED:
		_trigger_ready = false
	elif not input.fire:
		_trigger_ready = true
	input.fire = input.fire and _trigger_ready
	input.aim = input.aim and _trigger_ready
	for i in arsenal.guns.size():
		if Input.is_action_just_pressed("weapon_%d" % (i + 1)):
			input.slot = i
	if Input.is_action_just_pressed("weapon_next"):
		input.slot = (arsenal.current + 1) % arsenal.guns.size()
	return input


func _fire(input: PlayerInput) -> void:
	health.safe_left = 0.0
	var gun := arsenal.gun()
	var space := get_world_3d().direct_space_state
	var turned := Basis.from_euler(Vector3(input.pitch, input.yaw, 0))
	var view := eyes() if scoped() else CameraRig.sight_from(space, eyes(), turned)
	_chance.seed = hash([_luck, arsenal.shots_fired]) # The same shot always flies the same way
	var strikes := Gunfire.fire(space, gun, eyes(), view, -turned.z, spread(), _chance, _own)
	_bloom = minf(_bloom + gun.spread_per_shot, 3.0)
	character.show_shot()
	if rig:
		rig.look(Vector2(deg_to_rad(gun.kick) * _chance.randf_range(-0.35, 0.35), -deg_to_rad(gun.kick)))
	fired.emit(self, strikes)

	var struck_cars := {}
	var lost := {} # Fighter -> [amount, in the head]
	for strike in strikes:
		if strike.hitbox:
			var victim: Fighter = strike.hitbox.health.get_parent()
			victim._last_hurt_by = self
			var amount := strike.hitbox.health.take(gun.damage_at(strike.metres, strike.hitbox.part), eyes())
			var sum: Array = lost.get_or_add(victim, [0.0, false])
			sum[0] += amount
			sum[1] = sum[1] or strike.hitbox.part == "head"
		elif strike.body is Car:
			strike.body.take(gun.damage_at(strike.metres, "body"), self, eyes())
			struck_cars[strike.body] = true
	for which: Car in struck_cars:
		struck_car.emit(which)
	for victim: Fighter in lost:
		if lost[victim][0] > 0.0:
			struck.emit(victim, lost[victim][0], lost[victim][1])


func _steer_car(input: PlayerInput) -> void:
	car.throttle = clampf(-input.move.y, -1.0, 1.0)
	car.steering = clampf(input.move.x, -1.0, 1.0)
	car.handbrake = input.jump
	global_position = car.global_position
	rotation.y = car.heading
	velocity = car.velocity
	ground_height = global_position.y


func _be_solid(solid: bool) -> void:
	collision_layer = LAYER if solid else 0
	for box in _hitboxes:
		box.collision_layer = Hitbox.LAYER if solid else 0


func _take_in_hand() -> void:
	var gun := arsenal.gun()
	character.hold(gun.build(), gun.two_handed, gun.support)


func _on_died() -> void:
	_be_solid(false)
	collision_mask = 1 # Still lies on the ground, but in nobody's way
	armed = false
	_facing_view = 0.0
	_aiming = false
	_aimed = 0.0
	character.show_death()
	eliminated.emit(self, _last_hurt_by)
