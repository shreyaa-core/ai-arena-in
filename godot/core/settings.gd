extends Node
## Player settings: saved on this device and applied to the running game.
## Autoloaded as `Settings`.

signal quality_changed(quality: Quality)

enum Quality { LOW, MEDIUM, HIGH }

const DEFAULT_PATH := "user://settings.cfg"
const SHADOW_FADE_METRES := 70.0
const SLOWEST_LOOK := 0.2
const FASTEST_LOOK := 3.0

## What each quality level costs. `view_distance` is in metres.
## A sun with shadows is drawn as an extra pass in the Compatibility renderer and
## comes out brighter, so each level sets the energy that gives the same picture.
const PRESETS := {
	Quality.LOW: {
		"label": "Low", "render_scale": 0.7, "msaa": Viewport.MSAA_DISABLED,
		"shadows": false, "shadow_size": 1024, "sun_energy": 0.62, "view_distance": 300.0,
	},
	Quality.MEDIUM: {
		"label": "Medium", "render_scale": 0.85, "msaa": Viewport.MSAA_DISABLED,
		"shadows": true, "shadow_size": 1024, "sun_energy": 0.12, "view_distance": 450.0,
	},
	Quality.HIGH: {
		"label": "High", "render_scale": 1.0, "msaa": Viewport.MSAA_2X,
		"shadows": true, "shadow_size": 2048, "sun_energy": 0.12, "view_distance": 700.0,
	},
}

var quality := Quality.LOW
## One of Character.PEOPLE; empty until the player picks one.
var character := ""
## How far the view turns for the same mouse movement. 1 is normal.
var look_speed := 1.0
## Name the others see in a match over the network.
var player_name := ""
## Where the last match was, as typed.
var match_address := ""

var _pass := "" # Never saved
var _pass_address := ""

var _path := DEFAULT_PATH


func _ready() -> void:
	load_from(DEFAULT_PATH)


## Reads settings from `path`; anything missing or invalid falls back to its default.
func load_from(path: String) -> void:
	_path = path
	var file := ConfigFile.new()
	file.load(path) # Without a file, every value below is its default
	var saved: Variant = file.get_value("graphics", "quality", Quality.LOW)
	quality = saved if saved is int and PRESETS.has(saved) else Quality.LOW
	saved = file.get_value("player", "character", "")
	character = saved if saved is String else ""
	saved = file.get_value("player", "look_speed", 1.0)
	look_speed = clampf(saved, SLOWEST_LOOK, FASTEST_LOOK) if saved is float and is_finite(saved) else 1.0
	player_name = _saved_text(file, "name")
	match_address = _saved_text(file, "match_address")
	_apply()


func _saved_text(file: ConfigFile, key: String) -> String:
	var saved: Variant = file.get_value("player", key, "")
	return (saved as String).left(120) if saved is String else ""


## Uses a quality level without saving it.
func preview(value: Quality) -> void:
	quality = value
	_apply()


func set_quality(value: Quality) -> void:
	preview(value)
	_save()


func set_character(value: String) -> void:
	character = value
	_save()


func set_look_speed(value: float) -> void:
	look_speed = clampf(value, SLOWEST_LOOK, FASTEST_LOOK)
	_save()


## The proof of who this is goes only to the match the website named, not to any address
## someone types.
func set_pass(player_pass: String, address: String) -> void:
	_pass = player_pass
	_pass_address = address


func pass_for(address: String) -> String:
	return _pass if address == _pass_address else ""


func set_match(title: String, address: String) -> void:
	player_name = title
	match_address = address
	_save()


func preset() -> Dictionary:
	return PRESETS[quality]


## Scenes call this for their own camera and sun, now and on `quality_changed`.
func apply_to_scene(camera: Camera3D, sun: DirectionalLight3D) -> void:
	var p := preset()
	camera.far = p.view_distance
	var environment := camera.get_world_3d().environment if camera.is_inside_tree() else null
	if environment: # Haze hides the edge of what is drawn
		environment.fog_depth_begin = p.view_distance * 0.2
		environment.fog_depth_end = p.view_distance * 0.97
	sun.shadow_enabled = p.shadows
	sun.light_energy = p.sun_energy
	sun.directional_shadow_max_distance = SHADOW_FADE_METRES


func _apply() -> void:
	var p := preset()
	var view := get_viewport()
	view.scaling_3d_scale = p.render_scale
	view.msaa_3d = p.msaa
	RenderingServer.directional_shadow_atlas_set_size(p.shadow_size, true)
	quality_changed.emit(quality)


func _save() -> void:
	var file := ConfigFile.new()
	file.set_value("graphics", "quality", quality)
	file.set_value("player", "character", character)
	file.set_value("player", "look_speed", look_speed)
	file.set_value("player", "name", player_name)
	file.set_value("player", "match_address", match_address)
	var error := file.save(_path)
	if error != OK:
		push_warning("Settings could not be saved: %s" % error_string(error))
