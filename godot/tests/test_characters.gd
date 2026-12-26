extends TestCase
## The five people: complete, right side up, and with feet that do not slide.

const CLIPS: PackedStringArray = ["idle", "walk", "run", "sprint", "crouch_idle", "crouch_walk", "jump", "fall", "die"]


func test_everyone_has_a_body_and_every_move() -> void:
	for person: String in Character.PEOPLE:
		var character := _open(person)
		equal(character.person, person, "person")
		var skeleton: Skeleton3D = character.find_children("*", "Skeleton3D", true, false)[0]
		var player: AnimationPlayer = character.find_children("*", "AnimationPlayer", true, false)[0]
		for clip in CLIPS:
			check(player.has_animation(clip), "%s has no %s" % [person, clip])
			var animation := player.get_animation(clip)
			for track in animation.get_track_count():
				var bone := animation.track_get_path(track).get_concatenated_subnames()
				check(skeleton.find_bone(bone) >= 0, "%s has no joint %s" % [person, bone])
		character.free()


func test_unknown_person_becomes_the_default() -> void:
	var character := _open("nobody")
	equal(character.person, Character.DEFAULT, "person")
	character.free()


func test_feet_stay_on_the_ground_and_do_not_slide() -> void:
	for person: String in Character.PEOPLE:
		for state: Array in [[Player.WALK, false], [3.0, false], [Player.RUN, false], [Player.SPRINT, false], [Player.CROUCH, true]]:
			var character := _open(person)
			var skeleton: Skeleton3D = character.find_children("*", "Skeleton3D", true, false)[0]
			var mixer: AnimationTree = character.find_children("*", "AnimationTree", true, false)[0]
			mixer.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
			for i in 60:
				character.show_motion(Vector3(0, 0, -state[0]), true, state[1], 0.1)
			var toes := [skeleton.find_bone("LeftToeBase"), skeleton.find_bone("RightToeBase")]
			var before: Array[Vector3] = []
			var lowest := INF
			var slides: Array[float] = []
			for frame in 121:
				mixer.advance(1.0 / 60.0)
				var now: Array[Vector3] = []
				for toe: int in toes:
					now.append(character.global_transform.affine_inverse() * (skeleton.global_transform * skeleton.get_bone_global_pose(toe).origin))
				if frame:
					var foot := 0 if now[0].y < now[1].y else 1
					lowest = minf(lowest, now[foot].y)
					if now[foot].y < 0.03: # On the ground: should move backwards exactly as fast as the player goes forwards
						slides.append((now[foot].z - before[foot].z) * 60.0 - state[0])
				before = now
			slides.sort()
			var name := "%s at %.1f m/s" % [person, state[0]]
			check(lowest > -0.03, "%s: toes %.3f m under the ground" % [name, -lowest])
			check(slides.size() > 10, "%s: feet hardly touch the ground" % name)
			if slides:
				var middle := slides[slides.size() / 2]
				check(absf(middle) < 0.35, "%s: feet slide %.2f m/s" % [name, middle])
			character.free()


func _open(person: String) -> Character:
	var character := Character.new()
	tree.root.add_child(character)
	character.become(person)
	return character
