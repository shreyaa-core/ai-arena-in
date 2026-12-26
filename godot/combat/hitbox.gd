class_name Hitbox
extends Area3D
## A part of a body that shots can strike. It follows a joint of the skeleton.

const LAYER := 8 # Physics layer 4, "hitbox"

var health: Health
var part := "body" ## "head", "body" or "legs"


## Puts hitboxes on a character's skeleton and returns them.
static func dress(skeleton: Skeleton3D, owner_health: Health) -> Array[Hitbox]:
	var boxes: Array[Hitbox] = []
	# Along a joint is its +x. Length reaches to the next joint.
	for piece: Array in [
		["Head", "head", 0.13, 0.27, 0.09], ["Spine", "body", 0.19, 0.62, 0.2],
		["LeftUpLeg", "legs", 0.1, 0.46, 0.2], ["RightUpLeg", "legs", 0.1, 0.46, 0.2],
		["LeftLeg", "legs", 0.08, 0.5, 0.22], ["RightLeg", "legs", 0.08, 0.5, 0.22],
	]:
		var joint := BoneAttachment3D.new()
		skeleton.add_child(joint)
		joint.bone_name = piece[0]
		var box := Hitbox.new()
		box.health = owner_health
		box.part = piece[1]
		box.collision_layer = LAYER
		box.collision_mask = 0
		box.monitoring = false
		var shape := CollisionShape3D.new()
		var capsule := CapsuleShape3D.new()
		capsule.radius = piece[2]
		capsule.height = piece[3]
		shape.shape = capsule
		shape.position.x = piece[4]
		shape.rotation.z = PI / 2.0
		box.add_child(shape)
		joint.add_child(box)
		boxes.append(box)
	return boxes
