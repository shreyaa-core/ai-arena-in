extends TestCase
## Quality levels: applied, saved, and safe when the saved file is broken.

const SettingsScript := preload("res://core/settings.gd")
const FILE := "user://test_settings.cfg"


func test_quality_is_applied_and_remembered() -> void:
	var settings := _open()
	settings.set_quality(SettingsScript.Quality.HIGH)
	equal(tree.root.scaling_3d_scale, 1.0, "render scale")
	equal(tree.root.msaa_3d, Viewport.MSAA_2X, "smoothing")
	_close(settings)

	var again := _open()
	equal(again.quality, SettingsScript.Quality.HIGH, "quality after restart")
	_close(again)
	DirAccess.remove_absolute(FILE)


func test_player_choices_are_remembered_together() -> void:
	var settings := _open()
	settings.set_character("leo")
	settings.set_look_speed(99.0)
	settings.set_quality(SettingsScript.Quality.MEDIUM)
	_close(settings)

	var again := _open()
	equal(again.character, "leo", "character after restart")
	equal(again.look_speed, SettingsScript.FASTEST_LOOK, "look speed is kept within its limits")
	equal(again.quality, SettingsScript.Quality.MEDIUM, "quality after restart")
	_close(again)
	DirAccess.remove_absolute(FILE)


func test_broken_player_choices_fall_back() -> void:
	for value: Variant in [99, "fast", NAN, null]:
		var file := ConfigFile.new()
		file.set_value("player", "character", 5)
		file.set_value("player", "look_speed", value)
		file.save(FILE)
		var settings := _open()
		equal(settings.character, "", "character")
		equal(settings.look_speed, 1.0, "look speed for saved value %s" % value)
		_close(settings)
	DirAccess.remove_absolute(FILE)


func test_missing_or_broken_file_falls_back_to_low() -> void:
	for value: Variant in [null, 99, "ultra", 1.5]:
		if value != null:
			var file := ConfigFile.new()
			file.set_value("graphics", "quality", value)
			file.save(FILE)
		var settings := _open()
		equal(settings.quality, SettingsScript.Quality.LOW, "quality for saved value %s" % value)
		_close(settings)
	DirAccess.remove_absolute(FILE)


func test_scene_follows_the_preset() -> void:
	var settings := _open()
	var camera := Camera3D.new()
	var sun := DirectionalLight3D.new()
	for level: int in SettingsScript.PRESETS:
		settings.set_quality(level)
		settings.apply_to_scene(camera, sun)
		equal(camera.far, SettingsScript.PRESETS[level].view_distance, "view distance")
		equal(sun.shadow_enabled, SettingsScript.PRESETS[level].shadows, "shadows")
	camera.free()
	sun.free()
	_close(settings)
	DirAccess.remove_absolute(FILE)


func _open() -> Node:
	var settings := SettingsScript.new()
	tree.root.add_child(settings)
	settings.load_from(FILE)
	return settings


func _close(settings: Node) -> void:
	settings.free()
	tree.root.get_node("Settings").load_from(SettingsScript.DEFAULT_PATH)
