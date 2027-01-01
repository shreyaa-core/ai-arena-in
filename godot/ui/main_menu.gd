extends Control
## First screen of the game.

@onready var _quality: OptionButton = %Quality
@onready var _time_of_day: OptionButton = %TimeOfDay
@onready var _character: OptionButton = %Character
@onready var _look_speed: HSlider = %LookSpeed
@onready var _online: Button = %Online
@onready var _fight: Button = %Fight
@onready var _drive: Button = %Drive
@onready var _walk: Button = %Walk
@onready var _map_check: Button = %MapCheck
@onready var _city_check: Button = %CityCheck
@onready var _render_check: Button = %RenderCheck
@onready var _quit: Button = %Quit


static var _asked_website := false


func _ready() -> void:
	if "--server" in OS.get_cmdline_user_args(): # The finished game can also run a match
		get_tree().change_scene_to_file.call_deferred("res://net/server.tscn")
		return
	if "--matchmaker" in OS.get_cmdline_user_args(): # or send people to matches
		get_tree().change_scene_to_file.call_deferred("res://net/matchmaker.tscn")
		return
	var wishes := Website.read(Website.query()) if not _asked_website else {}
	_asked_website = true # Only when the page opens, not on every return to this menu
	if wishes.has("character"):
		Settings.set_character(wishes["character"])
	if wishes.has("name") or wishes.has("match"):
		Settings.set_match(wishes.get("name", Settings.player_name), wishes.get("match", Settings.match_address))
	if wishes.has("match"):
		Settings.set_pass(Website.player_pass(), wishes["match"])
		_open_3d.call_deferred(_online, "res://net/online_match.tscn")
	else:
		RenderingServer.frame_post_draw.connect(Website.ready_to_show, CONNECT_ONE_SHOT)
	for id: Settings.Quality in Settings.PRESETS:
		_quality.add_item(Settings.PRESETS[id].label, id)
	_quality.select(_quality.get_item_index(Settings.quality))
	_quality.item_selected.connect(
		func(index: int) -> void: Settings.set_quality(_quality.get_item_id(index) as Settings.Quality)
	)
	_time_of_day.add_item("Day")
	_time_of_day.add_item("Evening")
	_time_of_day.select(int(Settings.evening))
	_time_of_day.item_selected.connect(func(index: int) -> void: Settings.set_evening(index == 1))
	for person: String in Character.PEOPLE:
		_character.add_item(Character.PEOPLE[person].label)
		_character.set_item_metadata(-1, person)
	_character.select(maxi(Character.PEOPLE.keys().find(Settings.character), 0))
	_character.item_selected.connect(
		func(index: int) -> void: Settings.set_character(_character.get_item_metadata(index))
	)
	_look_speed.min_value = Settings.SLOWEST_LOOK
	_look_speed.max_value = Settings.FASTEST_LOOK
	_look_speed.set_value_no_signal(Settings.look_speed)
	_look_speed.value_changed.connect(Settings.set_look_speed)
	_online.pressed.connect(get_tree().change_scene_to_file.bind("res://ui/online_menu.tscn"))
	_fight.pressed.connect(_open_3d.bind(_fight, "res://dev/combat_check.tscn"))
	_drive.pressed.connect(_open_3d.bind(_drive, "res://dev/drive_check.tscn"))
	_walk.pressed.connect(_open_3d.bind(_walk, "res://dev/walk_check.tscn"))
	_map_check.pressed.connect(get_tree().change_scene_to_file.bind("res://dev/map_check.tscn"))
	_city_check.pressed.connect(_open_3d.bind(_city_check, "res://dev/city_check.tscn"))
	_render_check.pressed.connect(_open_3d.bind(_render_check, "res://dev/render_check.tscn"))
	_quit.pressed.connect(get_tree().quit)
	_quit.visible = not OS.has_feature("web") # A browser tab cannot close itself
	_online.grab_focus()


func _open_3d(button: Button, scene: String) -> void:
	# The first 3D frame can take seconds in a browser while shaders compile, so say so first
	button.text = "Loading…"
	button.disabled = true
	for i in 2:
		await RenderingServer.frame_post_draw
	get_tree().change_scene_to_file(scene)
