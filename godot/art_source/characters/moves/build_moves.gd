extends SceneTree
## Turns Microsoft Rocketbox motion capture (MIT licence) into the game's animations.
## See ../README.md for how to fetch the recordings and run this.
##
## The recordings and the characters have the same skeleton under other names, so
## joints are copied as they are. The library has no crouched walk, no jump and no one
## who is shot; those are made here from the recorded walk and idle.

const FPS := 30.0
## Name in the game -> recording. "m_" or "f_" goes in front.
const CLIPS := {"idle": "idle_neutral_01", "walk": "walk_neutral", "run": "run_neutral", "sprint": "run_fast_01", "crouch_idle": "crouch_idle"}
const STRIDES: PackedStringArray = ["walk", "run", "sprint"] # Forward movement; stored without it, one second per cycle
const CROUCH_HIPS := 0.62
const CROUCH_STRIDE := 0.8
const DIE_SECONDS := 0.9

const BONES := {
	"Hips": ["Bip01 Pelvis", ""], "Spine": ["Bip01 Spine", "Hips"], "Spine1": ["Bip01 Spine1", "Spine"], "Spine2": ["Bip01 Spine2", "Spine1"],
	"Neck": ["Bip01 Neck", "Spine2"], "Head": ["Bip01 Head", "Neck"],
}
const LIMBS := { # For each side, with L or R and Left or Right filled in
	"%sUpLeg": ["Bip01 %s Thigh", "Spine"], "%sLeg": ["Bip01 %s Calf", "%sUpLeg"], "%sFoot": ["Bip01 %s Foot", "%sLeg"], "%sToeBase": ["Bip01 %s Toe0", "%sFoot"],
	"%sShoulder": ["Bip01 %s Clavicle", "Neck"], "%sArm": ["Bip01 %s UpperArm", "%sShoulder"], "%sForeArm": ["Bip01 %s Forearm", "%sArm"], "%sHand": ["Bip01 %s Hand", "%sForeArm"],
}
const FINGERS: PackedStringArray = ["Thumb", "Index", "Middle", "Ring", "Pinky"]

var _bones := {} # name -> { source: String, parent: String, offset: Vector3 }, parents first


## One moment of a character: where the hips are, and how every joint is turned.
class Pose:
	var hips := Vector3.ZERO
	var turns := {}

	func copy() -> Pose:
		var other := Pose.new()
		other.hips = hips
		other.turns = turns.duplicate()
		return other


func _initialize() -> void:
	var folder := OS.get_cmdline_user_args()[0]
	_list_bones()
	for kind: Array in [["m_", "moves_male"], ["f_", "moves_female"]]:
		var library := AnimationLibrary.new()
		var strides := {}
		var moments := {}
		for clip: String in CLIPS:
			moments[clip] = _record("res://%s%s.fbx" % [kind[0], CLIPS[clip]])
			if clip in STRIDES:
				strides[clip] = moments[clip][-1].hips.z - moments[clip][0].hips.z
				moments[clip] = _in_step(moments[clip])
			library.add_animation(clip, _animation(moments[clip], 1.0 if clip in STRIDES else (moments[clip].size() - 1) / FPS, true))
		library.add_animation("crouch_walk", _animation(moments.walk.map(_crouched), 1.0, true))
		strides["crouch_walk"] = strides.walk * CROUCH_STRIDE
		library.add_animation("jump", _animation([_jumping(moments.idle[0])], 1.0, true))
		library.add_animation("fall", _animation([_falling(moments.idle[0])], 1.0, true))
		library.add_animation("die", _animation(_collapsing(moments.idle[0]), DIE_SECONDS, false))
		library.set_meta("strides", strides) # Metres covered by one cycle
		var path := folder.path_join(kind[1] + ".res")
		var error := ResourceSaver.save(library, path, ResourceSaver.FLAG_COMPRESS)
		print("%s: %s, strides %s" % [path, error_string(error), strides])
	quit()


func _list_bones() -> void:
	for bone: String in BONES:
		_bones[bone] = {"source": BONES[bone][0], "parent": BONES[bone][1]}
	for side: Array in [["Left", "L"], ["Right", "R"]]:
		for bone: String in LIMBS:
			var parent: String = LIMBS[bone][1]
			_bones[bone % side[0]] = {"source": LIMBS[bone][0] % side[1], "parent": parent % side[0] if "%s" in parent else parent}
		for finger in 5:
			for joint in 3:
				_bones["%sHand%s%d" % [side[0], FINGERS[finger], joint + 1]] = {
					"source": "Bip01 %s Finger%d%s" % [side[1], finger, str(joint) if joint else ""],
					"parent": "%sHand%s%d" % [side[0], FINGERS[finger], joint] if joint else side[0] + "Hand",
				}


func _record(path: String) -> Array[Pose]:
	var scene: Node = load(path).instantiate()
	var skeleton: Skeleton3D = scene.find_children("*", "Skeleton3D", true, false)[0]
	var animation := (scene.find_children("*", "AnimationPlayer", true, false)[0] as AnimationPlayer).get_animation("Take 001")
	var tracks := {}
	for track in animation.get_track_count():
		var target := animation.track_get_path(track)
		if target.get_subname_count() == 1:
			tracks["%s/%d" % [target.get_subname(0), animation.track_get_type(track)]] = track
	var turn := func(bone: String, at: float) -> Quaternion:
		var track: int = tracks.get("%s/%d" % [bone, Animation.TYPE_ROTATION_3D], -1)
		return animation.rotation_track_interpolate(track, at) if track >= 0 else skeleton.get_bone_rest(skeleton.find_bone(bone)).basis.get_rotation_quaternion()
	for bone: String in _bones:
		var index := skeleton.find_bone(_bones[bone].source)
		assert(index >= 0, "%s has no %s" % [path, _bones[bone].source])
		_bones[bone].offset = skeleton.get_bone_rest(index).origin
	var moments: Array[Pose] = []
	for frame in roundi(animation.length * FPS) + 1:
		var at := minf(frame / FPS, animation.length)
		var pose := Pose.new()
		pose.hips = animation.position_track_interpolate(tracks["Bip01/%d" % Animation.TYPE_POSITION_3D], at)
		for bone: String in _bones:
			pose.turns[bone] = turn.call(_bones[bone].source, at)
		pose.turns.Hips = turn.call("Bip01", at) * pose.turns.Hips
		moments.append(pose)
	scene.free()
	return moments


## Takes out the forward movement and starts the cycle where the left foot is
## furthest forward, so different gaits can be blended.
func _in_step(moments: Array[Pose]) -> Array[Pose]:
	var last := moments.size() - 1
	var travel := moments[last].hips.z - moments[0].hips.z
	var first := 0
	var furthest := -INF
	for i in last:
		moments[i].hips.z -= travel * i / last
		var ahead: float = _places(moments[i]).LeftFoot.origin.z - moments[i].hips.z
		if ahead > furthest:
			furthest = ahead
			first = i
	var result: Array[Pose] = []
	for i in last + 1:
		result.append(moments[(first + i) % last])
	return result


## The same step, low to the ground.
func _crouched(walking: Pose) -> Pose:
	var pose := walking.copy()
	var before := _places(walking)
	pose.hips.y += CROUCH_HIPS - 0.9
	_lean(pose, "Spine", Vector3.RIGHT, 0.42)
	_lean(pose, "Neck", Vector3.RIGHT, -0.34)
	for side: String in ["Left", "Right"]:
		var foot: Transform3D = before[side + "Foot"]
		var out := 0.05 if side == "Left" else -0.05
		var ground := Vector3(foot.origin.x + out, foot.origin.y, walking.hips.z + (foot.origin.z - walking.hips.z) * CROUCH_STRIDE)
		_put_foot(pose, side, Transform3D(foot.basis, ground))
		_lean(pose, side + "Arm", Vector3.RIGHT, -0.35)
		_bend(pose, side + "ForeArm", -0.5)
	return pose


func _jumping(standing: Pose) -> Pose:
	var pose := standing.copy()
	_hang_foot(pose, standing, "Left", Vector3(0.1, -0.52, 0.2), 0.35)
	_hang_foot(pose, standing, "Right", Vector3(-0.1, -0.74, -0.2), 0.8)
	_lean(pose, "Spine", Vector3.RIGHT, 0.12)
	_lean(pose, "LeftArm", Vector3.RIGHT, 0.35)
	_lean(pose, "RightArm", Vector3.RIGHT, -0.75)
	_bend(pose, "LeftForeArm", -0.9)
	_bend(pose, "RightForeArm", -1.1)
	return pose


func _falling(standing: Pose) -> Pose:
	var pose := standing.copy()
	_hang_foot(pose, standing, "Left", Vector3(0.14, -0.66, 0.16), 0.35)
	_hang_foot(pose, standing, "Right", Vector3(-0.14, -0.76, -0.08), 0.5)
	_lean(pose, "Spine", Vector3.RIGHT, 0.18)
	_lean(pose, "LeftArm", Vector3.BACK, 0.75)
	_lean(pose, "RightArm", Vector3.BACK, -0.75)
	_bend(pose, "LeftForeArm", -0.5)
	_bend(pose, "RightForeArm", -0.5)
	return pose


## Knees give way, then flat on the back.
func _collapsing(standing: Pose) -> Array[Pose]:
	var level := _places(standing)
	var buckled := standing.copy()
	buckled.hips = Vector3(0, 0.5, -0.22)
	buckled.turns.Hips = Quaternion(Vector3.RIGHT, -0.35) * standing.turns.Hips
	_lean(buckled, "Spine1", Vector3.RIGHT, 0.5)
	_lean(buckled, "Neck", Vector3.RIGHT, 0.4)
	var lying := standing.copy()
	lying.hips = Vector3(0, 0.12, -0.5)
	lying.turns.Hips = Quaternion(Vector3.RIGHT, -PI / 2.0) * standing.turns.Hips
	_lean(lying, "Neck", Vector3.UP, 0.5)
	for side: Array in [["Left", 1.0], ["Right", -1.0]]:
		_put_foot(buckled, side[0], level[side[0] + "Foot"])
		var ahead := 0.86 if side[0] == "Left" else 0.62
		var toes_up := Basis(Vector3.BACK, -0.5 * side[1]) * Basis(Vector3.RIGHT, -1.35)
		_put_foot(lying, side[0], Transform3D(toes_up * level[side[0] + "Foot"].basis, lying.hips + Vector3(0.16 * side[1], -0.03, ahead)))
		_lean(buckled, side[0] + "Arm", Vector3.BACK, 0.7 * side[1])
		_lean(lying, side[0] + "Arm", Vector3.UP, -0.75 * side[1])
		_bend(lying, side[0] + "ForeArm", -0.4)
	var result: Array[Pose] = []
	var frames := roundi(DIE_SECONDS * FPS)
	for i in frames + 1:
		var at := float(i) / frames
		result.append(_between(standing, buckled, smoothstep(0.0, 0.42, at)) if at < 0.42 else _between(buckled, lying, pow((at - 0.42) / 0.58, 1.7)))
	return result


func _between(from: Pose, to: Pose, share: float) -> Pose:
	var pose := Pose.new()
	pose.hips = from.hips.lerp(to.hips, share)
	for bone: String in from.turns:
		pose.turns[bone] = Quaternion(from.turns[bone]).slerp(to.turns[bone], share)
	return pose


func _hang_foot(pose: Pose, standing: Pose, side: String, from_hips: Vector3, toes_down: float) -> void:
	var level: Basis = _places(standing)[side + "Foot"].basis
	_put_foot(pose, side, Transform3D(Basis(Vector3.RIGHT, toes_down) * level, pose.hips + from_hips))


# ---------- moving joints ----------

## Where every joint is, seen from the ground below the character.
func _places(pose: Pose) -> Dictionary:
	var result := {}
	for bone: String in _bones:
		var own := Transform3D(Basis(pose.turns[bone]), _bones[bone].offset)
		result[bone] = Transform3D(own.basis, pose.hips) if bone == "Hips" else result[_bones[bone].parent] * own
	return result


## Turns a joint, and all that hangs on it, around an axis of the world.
func _lean(pose: Pose, bone: String, axis: Vector3, angle: float) -> void:
	_turn_to(pose, bone, Basis(axis, angle) * _places(pose)[bone].basis)


func _turn_to(pose: Pose, bone: String, basis: Basis) -> void:
	var parent: Basis = _places(pose)[_bones[bone].parent].basis
	pose.turns[bone] = (parent.inverse() * basis).orthonormalized().get_rotation_quaternion()


## Elbows and knees only fold around their own z.
func _bend(pose: Pose, bone: String, angle: float) -> void:
	pose.turns[bone] = pose.turns[bone] * Quaternion(Vector3.BACK, angle)


## Folds a leg so its ankle reaches `goal`, keeping the knee's side.
func _put_foot(pose: Pose, side: String, goal: Transform3D) -> void:
	var places := _places(pose)
	var hip: Vector3 = places[side + "UpLeg"].origin
	var thigh: float = _bones[side + "Leg"].offset.length()
	var shin: float = _bones[side + "Foot"].offset.length()
	var reach := clampf(hip.distance_to(goal.origin), 0.2, thigh + shin - 0.004)
	var knee := acos(clampf((thigh * thigh + shin * shin - reach * reach) / (2.0 * thigh * shin), -1.0, 1.0))
	pose.turns[side + "Leg"] = Quaternion(Vector3.BACK, -(PI - knee))
	places = _places(pose)
	var now: Vector3 = (places[side + "Foot"].origin - hip).normalized()
	var turn := Basis(Quaternion(now, (goal.origin - hip).normalized()))
	_turn_to(pose, side + "UpLeg", turn * places[side + "UpLeg"].basis)
	_turn_to(pose, side + "Foot", goal.basis)


# ---------- saving ----------

func _animation(moments: Array, length: float, loops: bool) -> Animation:
	var result := Animation.new()
	result.length = length
	result.loop_mode = Animation.LOOP_LINEAR if loops else Animation.LOOP_NONE
	var last := maxi(moments.size() - 1, 1)
	var hips := result.add_track(Animation.TYPE_POSITION_3D)
	result.track_set_path(hips, "Skeleton3D:Hips")
	for i in moments.size():
		result.position_track_insert_key(hips, length * i / last, moments[i].hips)
	for bone: String in _bones:
		if "Hand" in bone and not bone.ends_with("Hand"):
			continue # Fingers are bent by whatever is held, see player/arms.gd
		var track := result.add_track(Animation.TYPE_ROTATION_3D)
		result.track_set_path(track, "Skeleton3D:" + bone)
		for i in moments.size():
			result.rotation_track_insert_key(track, length * i / last, moments[i].turns[bone].normalized())
	result.optimize(0.004, 0.004, 3)
	return result
