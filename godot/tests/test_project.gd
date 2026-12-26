extends TestCase
## The project itself: settings, input, layers, and that every file loads.

const ACTIONS: PackedStringArray = [
	"move_forward", "move_back", "move_left", "move_right", "jump", "crouch", "sprint",
	"fire", "aim", "reload", "interact", "heal", "punch", "kick",
	"weapon_1", "weapon_2", "weapon_3", "weapon_next", "inventory", "map", "pause",
]


func test_every_action_has_a_key_and_no_key_is_shared() -> void:
	var owner := {}
	for action in ACTIONS:
		check(InputMap.has_action(action), "%s is missing" % action)
		if not InputMap.has_action(action):
			continue
		var events := InputMap.action_get_events(action)
		check(not events.is_empty(), "%s has no key" % action)
		for event in events:
			check(not owner.has(event.as_text()), "%s is used by %s and %s" % [event.as_text(), owner.get(event.as_text()), action])
			owner[event.as_text()] = action


func test_physics_layers_are_named() -> void:
	var names: PackedStringArray = []
	for i in range(1, 7):
		names.append(ProjectSettings.get_setting("layer_names/3d_physics/layer_%d" % i, ""))
	equal(names, PackedStringArray(["world", "player", "vehicle", "hitbox", "pickup", "trigger"]), "layers")


func test_runs_in_a_browser() -> void:
	# Browsers only support the Compatibility renderer
	equal(ProjectSettings.get_setting("rendering/renderer/rendering_method"), "gl_compatibility", "renderer")
	equal(ProjectSettings.get_setting("rendering/renderer/rendering_method.web", "gl_compatibility"), "gl_compatibility", "web renderer")


func test_every_script_and_scene_loads() -> void:
	var count := 0
	for path in _files("res://"):
		if path.get_extension() in ["gd", "tscn", "tres"]:
			count += 1
			var resource := load(path)
			check(resource != null, "%s does not load" % path)
			if resource is GDScript:
				check(resource.can_instantiate(), "%s has errors" % path)
	check(count >= 8, "only %d files found" % count)


func _files(folder: String) -> PackedStringArray:
	var found: PackedStringArray = []
	for file in DirAccess.get_files_at(folder):
		found.append(folder.path_join(file))
	for sub in DirAccess.get_directories_at(folder):
		if not sub.begins_with(".") and not FileAccess.file_exists(folder.path_join(sub).path_join(".gdignore")):
			found.append_array(_files(folder.path_join(sub)))
	return found
