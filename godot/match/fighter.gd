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
signal healed

const GUNS: Array[Weapon] = [
	preload("res://combat/weapons/rifle.tres"), preload("res://combat/weapons/smg.tres"),
	preload("res://combat/weapons/shotgun.tres"), preload("res://combat/weapons/sniper.tres"),
	preload("res://combat/weapons/pistol.tres"),
]
const PISTOL := 4 # Its number among the guns
const AIM_SECONDS := 0.2
const SAFE_SECONDS := 2.5 # After coming back, or until the first shot
const BLAME_SECONDS := 15.0 # Whoever hurt someone last gets the credit for this long
const KIT_HEALTH := 40.0 # The same as on the website
const KIT_SHIELD := 35.0
const LAYER := 2
const MASK := 7

## The camera of whoever plays this fighter on this computer, if anyone.
var rig: CameraRig
var title := ""
## Who this is on the website, or empty for guests and practice opponents. Only the match server knows.
var account := ""
var arsenal := Arsenal.new(GUNS)
## The car this fighter drives, or null.
var car: Car
## False on a computer that only shows what the match server decides: shots are seen
## and heard at once, but hurt nobody.
var decides := true

var _aimed := 0.0 # 0 from the hip, 1 fully aimed
var _aiming := false
var _bloom := 0.0 # Degrees added by recent shots
var _last_hurt_by: Fighter
var _blame_left := 0.0
var _chance := RandomNumberGenerator.new()
var _luck := randi() & 0x7fffffff
var _hitboxes: Array[Hitbox] = []
var _own: Array[RID] = []
var _trigger_was_held := false
var _interact_was_held := false
var _heal_was_held := false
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
	if input.heal and not _heal_was_held and decides:
		_use_kit()
	_heal_was_held = input.heal
	_blame_left -= delta
	if car:
		_steer_car(input, delta)
		return
	super(input, delta)
	_aiming = input.aim and arsenal.reload_left <= 0.0
	_aimed = move_toward(_aimed, float(_aiming), delta / AIM_SECONDS)
	_bloom = lerpf(_bloom, 0.0, 1.0 - exp(-6.0 * delta))

	var before := arsenal.current
	var was_reloading := arsenal.reload_left > 0.0
	var shot := arsenal.step(delta, input.fire, input.reload, input.slot)
	if arsenal.current != before:
		show_gun()
	character.show_reload(arsenal.reload_share())
	if arsenal.reload_left > 0.0 and not was_reloading:
		reload_started.emit()
	if shot:
		_fire(input)
	elif input.fire and not _trigger_was_held and not arsenal.has_rounds(arsenal.current):
		trigger_clicked.emit()
	_trigger_was_held = input.fire


## Repeats a step that the match server judged differently: the same movement and
## bookkeeping, without showing or firing anything again.
func replay(input: PlayerInput, delta: float) -> void:
	if not health.alive():
		_advance(PlayerInput.new(), delta)
	elif car:
		car.set_block_signals(true)
		_steer_car(input, delta)
		car.set_block_signals(false)
	else:
		_advance(input, delta)
		arsenal.step(delta, input.fire, input.reload, input.slot)


func view() -> FighterView:
	var seen := FighterView.new()
	seen.position = global_position
	seen.velocity = velocity
	seen.yaw = rotation.y
	seen.pitch = view_pitch
	seen.crouching = crouching
	seen.grounded = grounded
	seen.facing_view = facing_view()
	seen.gun = arsenal.current
	seen.reload = arsenal.reload_share()
	seen.car = car
	return seen


## Shows a fighter who is moved elsewhere.
func show_view(seen: FighterView, delta: float) -> void:
	if seen.car != car:
		if car:
			get_out(Transform3D(Basis(Vector3.UP, seen.yaw), seen.position))
		if seen.car and health.alive():
			get_in(seen.car)
	var jumped := global_position.distance_to(seen.position) > 6.0
	global_position = seen.position
	rotation.y = seen.yaw
	velocity = seen.velocity
	view_pitch = seen.pitch
	grounded = seen.grounded
	_facing_view = float(seen.facing_view)
	if jumped:
		reset_physics_interpolation()
	if car:
		return
	crouching = seen.crouching
	_fit_shape()
	eye_height = height() - EYES_BELOW_TOP
	ground_height = _find_ground()
	take_gun(seen.gun)
	if seen.reload >= 0.0 and arsenal.reload_share() < 0.0:
		reload_started.emit()
	arsenal.reload_left = (1.0 - seen.reload) * arsenal.gun().reload_seconds if seen.reload >= 0.0 else 0.0
	character.show_reload(seen.reload)
	character.show_motion(velocity, grounded, crouching, delta, facing_view())
	character.show_aim(facing_view(), view_pitch, delta)


func take_gun(slot: int) -> void:
	if slot != arsenal.current:
		arsenal.current = slot
		show_gun()


## Puts the current gun in the hands you see.
func show_gun() -> void:
	_aimed = 0.0
	_take_in_hand()


## The match server says this fighter was eliminated.
func go_down(by: Fighter) -> void:
	if health.alive():
		blame(by)
		health.health = 0.0
		health.died.emit()


## Takes no part for now: nobody sees or strikes them until they come back.
func sit_out() -> void:
	health.health = 0.0
	visible = false
	armed = false
	collision_mask = 1
	_be_solid(false)


## Remembers who is to be credited if this fighter does not survive.
func blame(by: Fighter) -> void:
	_last_hurt_by = by
	_blame_left = BLAME_SECONDS


func heal() -> void:
	health.heal(KIT_HEALTH, KIT_SHIELD)
	healed.emit()


## Shots of the same number fly the same way wherever this number is the same.
func share_luck(luck: int) -> void:
	_luck = luck


func luck() -> int:
	return _luck


func hitboxes() -> Array[Hitbox]:
	return _hitboxes


## Someone left the match, so nothing may remember them.
func forget(who: Fighter) -> void:
	if _last_hurt_by == who:
		_last_hurt_by = null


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
		rig.ride_looks = car.looks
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
		blame(by)
	var lost := health.take(amount, from)
	if by and by != self and lost > 0.0:
		by.struck.emit(self, lost, false)
	return lost


## Degrees a shot may miss by, right now.
func spread() -> float:
	var gun := arsenal.gun()
	var moving := Vector2(velocity.x, velocity.z).length() / RUN
	var steady := lerpf(gun.hip_spread, gun.aim_spread, _aimed) * (1.0 + 0.8 * moving) + _bloom
	if not grounded:
		return steady * 2.5
	return steady * (0.7 if crouching else 1.0)


func scoped() -> bool:
	return arsenal.gun().scope and _aimed >= 1.0


## `bare` leaves only a pistol and no shield.
func come_back(where: Transform3D, bare := false) -> void:
	if car:
		get_out(where)
	visible = true
	place(where)
	collision_mask = MASK
	_be_solid(true)
	armed = true
	_last_hurt_by = null
	_bloom = 0.0
	health.restore(SAFE_SECONDS)
	arsenal.refill()
	if bare:
		arsenal.strip(PISTOL)
		health.shield = 0.0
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
		input.slot = arsenal.next_slot()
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

	if not decides:
		return
	var struck_cars := {}
	var lost := {} # Fighter -> [amount, in the head]
	for strike in strikes:
		if strike.hitbox:
			var victim: Fighter = strike.hitbox.health.get_parent()
			victim.blame(self)
			var amount := strike.hitbox.health.take(gun.damage_at(strike.metres, strike.hitbox.part), eyes())
			var sum: Array = lost.get_or_add(victim, [0.0, false])
			sum[0] += amount
			sum[1] = sum[1] or strike.hitbox.part == "head"
		elif strike.kind == Gunfire.Hit.CAR:
			strike.car.take(gun.damage_at(strike.metres, "body"), self, eyes())
			struck_cars[strike.car] = true
	for which: Car in struck_cars:
		struck_car.emit(which)
	for victim: Fighter in lost:
		if lost[victim][0] > 0.0:
			struck.emit(victim, lost[victim][0], lost[victim][1])


func _use_kit() -> void:
	if arsenal.medkits > 0 and (health.health < Health.FULL or health.shield < Health.FULL_SHIELD):
		arsenal.medkits -= 1
		heal()


func _steer_car(input: PlayerInput, delta: float) -> void:
	car.throttle = clampf(-input.move.y, -1.0, 1.0)
	car.steering = clampf(input.move.x, -1.0, 1.0)
	car.handbrake = input.jump
	car.step(delta)
	if not car: # It just exploded
		return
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
	eliminated.emit(self, _last_hurt_by if _blame_left > 0.0 else null)
