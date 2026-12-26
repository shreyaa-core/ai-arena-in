class_name Character
extends Node3D
## The body you see: one of five people, moving to match what its owner does.
##
## Knows nothing about input or physics. Whoever owns it calls `show_motion()`
## each physics step, so your own player and other people's look the same.

const FOLDER := "res://assets/characters/"

## Saved name -> the name on screen, and the recordings that fit the skeleton.
const PEOPLE := {
	"vikram": {"label": "Vikram", "moves": "moves_male"},
	"ananya": {"label": "Ananya", "moves": "moves_female"},
	"aisha": {"label": "Aisha", "moves": "moves_female"},
	"kenji": {"label": "Kenji", "moves": "moves_male"},
	"leo": {"label": "Leo", "moves": "moves_male"},
}
const DEFAULT := "vikram"

const GAITS: PackedStringArray = ["walk", "run", "sprint"]
const BLEND_RATE := 9.0 # How quickly one way of moving gives way to another, per second
const STARTS_WALKING := 0.7 # Metres per second at which the standing pose is fully gone

var person := ""
var _strides := {}
var _tree: AnimationTree
var _model: Node3D
## What is shown now: eased towards the real movement.
var _gait := 0.0
var _moving := 0.0
var _low := 0.0
var _airborne := 0.0
var _falling := 0.0
var _legs := 0.0 # Radians the legs turn away from the view to walk sideways
var _backwards := false
var _dead := 0.0
var _is_dead := false
var _arms: Arms


## Becomes one of PEOPLE; an unknown name gives the default.
func become(who: String) -> void:
	person = who if PEOPLE.has(who) else DEFAULT
	if _model:
		_model.free()
		_tree.free()
	_model = (load(FOLDER + person + ".glb") as PackedScene).instantiate()
	_model.rotation.y = PI # The recordings face south, the game's forward is north
	add_child(_model)
	var body: MeshInstance3D = _model.find_child("Body")
	var material := ShaderMaterial.new()
	material.shader = preload("res://assets/characters/character.gdshader")
	material.set_shader_parameter("picture", load(FOLDER + person + ".png"))
	body.material_override = material

	var moves: AnimationLibrary = load(FOLDER + PEOPLE[person].moves + ".res")
	_strides = moves.get_meta("strides")
	var player := AnimationPlayer.new()
	player.add_animation_library("", moves)
	_model.add_child(player)
	_tree = AnimationTree.new()
	_tree.tree_root = _blend_tree()
	add_child(_tree)
	_tree.anim_player = _tree.get_path_to(player)
	_tree.root_node = _tree.get_path_to(_model)
	_tree.active = true
	_arms = Arms.new()
	skeleton().add_child(_arms)


## `velocity` in metres per second. Feet are played at the pace that covers
## exactly that ground, so they do not slide.
func show_motion(velocity: Vector3, grounded: bool, crouching: bool, delta: float, facing_view := false) -> void:
	var speed := Vector2(velocity.x, velocity.z).length()
	var ease_in := 1.0 - exp(-BLEND_RATE * delta)
	_gait = lerpf(_gait, _gait_for(speed), ease_in)
	_moving = lerpf(_moving, clampf(speed / STARTS_WALKING, 0.0, 1.0), ease_in)
	_low = lerpf(_low, float(crouching), ease_in)
	_airborne = lerpf(_airborne, float(not grounded), 1.0 - exp(-BLEND_RATE * 1.6 * delta))
	_falling = lerpf(_falling, clampf(-velocity.y / 4.0, 0.0, 1.0), ease_in)

	_turn_legs(velocity if facing_view else Vector3.ZERO, ease_in)
	_dead = move_toward(_dead, float(_is_dead), delta * 8.0)
	_tree.set("parameters/dead/blend_amount", _dead)
	speed *= -1.0 if _backwards else 1.0

	_tree.set("parameters/gait/blend_position", _gait)
	_tree.set("parameters/pace/scale", speed / stride(_gait))
	_tree.set("parameters/low_pace/scale", speed / float(_strides.crouch_walk))
	_tree.set("parameters/upright/blend_amount", _moving)
	_tree.set("parameters/crouched/blend_amount", _moving)
	_tree.set("parameters/height/blend_amount", _low)
	_tree.set("parameters/air/blend_amount", _falling)
	_tree.set("parameters/out/blend_amount", _airborne)


func skeleton() -> Skeleton3D:
	return _model.get_node("Skeleton3D")


## Puts a gun in the hands. Its trigger hand is at (0, 0, 0) and it points to -Z;
## `support` is where the left hand goes if it is `two_handed`.
func hold(item: Node3D, two_handed: bool, support: Vector3) -> void:
	_arms.hold(item, two_handed, support)
	item.visible = not _is_dead


## Eases the held gun up to the eye or down again. `pitch` in radians, up is positive.
func show_aim(aiming: bool, pitch: float, delta: float) -> void:
	_arms.aim = lerpf(_arms.aim, float(aiming), 1.0 - exp(-14.0 * delta))
	_arms.pitch = pitch
	_arms.twist = -_legs
	_arms.recoil = lerpf(_arms.recoil, 0.0, 1.0 - exp(-14.0 * delta))


func show_shot() -> void:
	_arms.recoil = 1.0


## `share` of a reload that is done, or -1 for none.
func show_reload(share: float) -> void:
	_arms.reload = share


func point_on_item(point: Vector3) -> Vector3:
	return _arms.point_on_item(point)


func show_death() -> void:
	_is_dead = true
	_arms.active = false
	if _arms.item:
		_arms.item.visible = false
	_tree.set("parameters/from_start/seek_request", 0.0)


func show_life() -> void:
	_is_dead = false
	_dead = 0.0
	_arms.active = true
	if _arms.item:
		_arms.item.visible = true


## Walking sideways turns the legs and not the chest; beyond a right angle the
## legs turn the other way and step backwards.
func _turn_legs(velocity: Vector3, ease_in: float) -> void:
	var wanted := 0.0
	if Vector2(velocity.x, velocity.z).length() > 0.3:
		var local := velocity.rotated(Vector3.UP, -global_rotation.y)
		wanted = atan2(-local.x, -local.z)
		_backwards = absf(wanted) > (1.5 if _backwards else 1.7)
		if _backwards:
			wanted = wrapf(wanted + PI, -PI, PI)
	else:
		_backwards = false
	_legs = lerpf(_legs, wanted, ease_in)
	_model.rotation.y = PI + _legs


## Metres one cycle covers for a mix of GAITS: 0 is walking, 1 running, 2 sprinting.
func stride(gait: float) -> float:
	var lower := clampi(floori(gait), 0, GAITS.size() - 2)
	return lerpf(_strides[GAITS[lower]], _strides[GAITS[lower + 1]], gait - lower)


## The mix that looks natural at a speed, from the player's own three speeds.
func _gait_for(speed: float) -> float:
	if speed < Player.RUN:
		return clampf(inverse_lerp(Player.WALK, Player.RUN, speed), 0.0, 1.0)
	return 1.0 + clampf(inverse_lerp(Player.RUN, Player.SPRINT, speed), 0.0, 1.0)


## idle ─┐                       crouch_idle ─┐
## gait ─┴ upright ─┐            crouch_walk ─┴ crouched ─┐     jump ─┐
##                  └──────── height ─────────────────────┘     fall ─┴ air ─┐
##                              └────────────────────── out ─────────────────┘
##                                                       └ dead ┬─ from_start ── die
func _blend_tree() -> AnimationNodeBlendTree:
	var gait := AnimationNodeBlendSpace1D.new()
	gait.min_space = 0.0
	gait.max_space = GAITS.size() - 1.0
	gait.sync = true # All gaits stay on the same foot
	for i in GAITS.size():
		gait.add_blend_point(_clip(GAITS[i]), i, -1, GAITS[i])

	var tree := AnimationNodeBlendTree.new()
	tree.add_node("gait", gait)
	for clip: String in ["idle", "crouch_idle", "crouch_walk", "jump", "fall", "die"]:
		tree.add_node(clip, _clip(clip))
	for pace: String in ["pace", "low_pace"]:
		tree.add_node(pace, AnimationNodeTimeScale.new())
	for blend: String in ["upright", "crouched", "height", "air", "out", "dead"]:
		tree.add_node(blend, AnimationNodeBlend2.new())
	tree.connect_node("pace", 0, "gait")
	tree.connect_node("low_pace", 0, "crouch_walk")
	tree.add_node("from_start", AnimationNodeTimeSeek.new())
	tree.connect_node("from_start", 0, "die")
	for link: Array in [
		["upright", "idle", "pace"], ["crouched", "crouch_idle", "low_pace"],
		["height", "upright", "crouched"], ["air", "jump", "fall"], ["out", "height", "air"],
		["dead", "out", "from_start"],
	]:
		tree.connect_node(link[0], 0, link[1])
		tree.connect_node(link[0], 1, link[2])
	tree.connect_node("output", 0, "dead")
	return tree


func _clip(clip: String) -> AnimationNodeAnimation:
	var node := AnimationNodeAnimation.new()
	node.animation = clip
	return node
