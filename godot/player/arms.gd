class_name Arms
extends SkeletonModifier3D
## Turns the upper body towards what the player looks at, and holds a gun in both hands.
## Runs after the animation, so every way of moving works with every gun.
##
## The skeleton faces +Z with +X to its left. Things held use Godot's usual directions,
## -Z forward and +X right, seen from the base of the neck.

const SPINE: PackedStringArray = ["Spine", "Spine1", "Spine2"]
const FIST := 1.05 # How far each finger joint is bent, in radians
const FINGERS: PackedStringArray = ["Index", "Middle", "Ring", "Pinky"]

## Held up to the eye, and held low while running about.
static var AIMED := Transform3D(Basis(), Vector3(0.12, -0.03, -0.15))
static var CARRIED := Transform3D(Basis.from_euler(Vector3(-0.5, 0.75, 0.15)), Vector3(0.14, -0.3, -0.2))
static var AIMED_SMALL := Transform3D(Basis(), Vector3(0.07, 0.03, -0.46))
static var CARRIED_SMALL := Transform3D(Basis.from_euler(Vector3(-0.75, 0.3, 0.0)), Vector3(0.12, -0.33, -0.27))
static var RELOADED := Transform3D(Basis.from_euler(Vector3(0.35, 0.35, 0.5)), Vector3(0.1, -0.2, -0.24))

## Each wrist seen from what the hand grips. Columns: fingers, palm, across.
static var TRIGGER_HAND := Transform3D(Basis(Vector3(0, -0.17, -0.985), Vector3(-1, 0, 0), Vector3(0, 0.985, -0.17)), Vector3(0.028, 0.012, 0.088))
static var UNDER_HAND := Transform3D(Basis(Vector3(0.77, 0, -0.64), Vector3(0, 1, 0), Vector3(0.64, 0, 0.77)), Vector3(-0.065, -0.035, 0.055))
static var SIDE_HAND := Transform3D(Basis(Vector3(0.2, 0, -0.98), Vector3(0.98, 0, 0.2), Vector3(0, -1, 0)), Vector3(-0.052, -0.022, 0.075))

var item: Node3D
var two_handed := true
var support := Vector3.ZERO

## What to show, all eased by Character.
var aim := 0.0 # 0 carried, 1 aimed
var pitch := 0.0 # Radians, up is positive
var twist := 0.0 # Radians the upper body turns away from the legs
var recoil := 0.0 # 0 to 1
var reload := -1.0 # Share of a reload that is done, or -1

var _bones := {}
var _upright := {} # Standing straight: how joints are turned, seen from the skeleton
var _reloading := 0.0


func hold(what: Node3D, with_both: bool, left_hand: Vector3) -> void:
	if item:
		item.queue_free()
	item = what
	two_handed = with_both
	support = left_hand
	get_skeleton().add_child(item)


## A place on the gun, such as where shots come out, seen from the world.
func point_on_item(point: Vector3) -> Vector3:
	return item.global_transform * point


func _ready() -> void:
	var skeleton := get_skeleton()
	for bone: String in ["Neck", "Head", "LeftArm", "LeftForeArm", "LeftHand", "RightArm", "RightForeArm", "RightHand", "Spine", "Spine1", "Spine2"]:
		_bones[bone] = skeleton.find_bone(bone)
		_upright[bone] = skeleton.get_bone_global_rest(_bones[bone]).basis.orthonormalized()
	# Animations leave the fingers alone, so they are bent once
	for side: String in ["Left", "Right"]:
		for finger in FINGERS:
			for joint in 3:
				var bone := skeleton.find_bone("%sHand%s%d" % [side, finger, joint + 1])
				skeleton.set_bone_pose_rotation(bone, skeleton.get_bone_rest(bone).basis.get_rotation_quaternion() * Quaternion(Vector3.BACK, FIST))


func _process_modification_with_delta(delta: float) -> void:
	var skeleton := get_skeleton()
	if not item or not skeleton:
		return
	_reloading = move_toward(_reloading, float(reload >= 0.0), delta * 5.0)

	# Turn the spine, a third in each joint
	var view := Basis.from_euler(Vector3(-pitch, twist, 0))
	var chest := skeleton.get_bone_global_pose(_bones.Spine2).basis.orthonormalized()
	var wanted: Basis = view * _upright.Spine2
	var turn := Quaternion(wanted * chest.inverse())
	var third := Quaternion.IDENTITY.slerp(turn, aim / 3.0)
	var before: Array[Basis] = []
	for bone in SPINE:
		before.append(skeleton.get_bone_global_pose(_bones[bone]).basis.orthonormalized())
	var turned := Quaternion.IDENTITY
	for i in SPINE.size():
		turned = third * turned
		_turn(skeleton, _bones[SPINE[i]], Basis(turned) * before[i])
	var head := skeleton.get_bone_global_pose(_bones.Head).basis.orthonormalized()
	_turn(skeleton, _bones.Head, Basis(Quaternion(head).slerp(Quaternion(view * _upright.Head), aim)))

	# Place the gun in front of the chest
	chest = skeleton.get_bone_global_pose(_bones.Spine2).basis.orthonormalized()
	var frame := Transform3D(chest * (_upright.Spine2 as Basis).inverse() * Basis(Vector3.UP, PI), skeleton.get_bone_global_pose(_bones.Neck).origin)
	var held := (CARRIED if two_handed else CARRIED_SMALL).interpolate_with(AIMED if two_handed else AIMED_SMALL, aim)
	held = held.interpolate_with(RELOADED, smoothstep(0.0, 1.0, _reloading))
	held = held * Transform3D(Basis(Vector3.RIGHT, 0.09 * recoil), Vector3(0, 0.01, 0.05) * recoil)
	item.transform = frame * held

	_reach(skeleton, "Right", item.transform * TRIGGER_HAND)
	var left := Transform3D(Basis(), support) * UNDER_HAND if two_handed else SIDE_HAND
	if _reloading > 0.0:
		# To the pocket for a new magazine and back up
		var pocket := Transform3D(left.basis, Vector3(-0.16, -0.3, 0.12))
		var away := sin(PI * clampf(reload * 1.25, 0.0, 1.0)) if reload >= 0.0 else 0.0
		left = left.interpolate_with(pocket, away)
	_reach(skeleton, "Left", item.transform * left)


## Bends an arm so the hand arrives at `goal`, elbow down and outwards.
func _reach(skeleton: Skeleton3D, side: String, goal: Transform3D) -> void:
	var upper: int = _bones[side + "Arm"]
	var fore: int = _bones[side + "ForeArm"]
	var hand: int = _bones[side + "Hand"]
	var shoulder := skeleton.get_bone_global_pose(upper).origin
	var a := skeleton.get_bone_rest(fore).origin.length()
	var b := skeleton.get_bone_rest(hand).origin.length()
	var line := goal.origin - shoulder
	var reach := clampf(line.length(), 0.08, a + b - 0.003)
	var straight := line.normalized()
	var outwards := Vector3(1.0 if side == "Left" else -1.0, 0, 0)
	var pole := (Vector3.DOWN + outwards * 0.55).slide(straight).normalized()
	var bend := acos(clampf((a * a + reach * reach - b * b) / (2.0 * a * reach), -1.0, 1.0))
	var elbow := shoulder + (straight * cos(bend) + pole * sin(bend)) * a
	var wrist := shoulder + straight * reach
	var first := (elbow - shoulder).normalized()
	var second := (wrist - elbow).normalized()
	var hinge := second.cross(first).normalized() # Arms bend around their own -z
	_turn(skeleton, upper, Basis(first, hinge.cross(first), hinge))
	_turn(skeleton, fore, Basis(second, hinge.cross(second), hinge))
	_turn(skeleton, hand, goal.basis)


## Turns one joint so that it stands as `basis`, seen from the skeleton.
func _turn(skeleton: Skeleton3D, bone: int, basis: Basis) -> void:
	var parent := skeleton.get_bone_global_pose(skeleton.get_bone_parent(bone)).basis.orthonormalized()
	skeleton.set_bone_pose_rotation(bone, Quaternion((parent.inverse() * basis).orthonormalized()))
