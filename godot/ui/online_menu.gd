extends Control
## Join a match on another computer, or start one on this computer.

@onready var _name: LineEdit = %Name
@onready var _address: LineEdit = %Address
@onready var _join: Button = %Join
@onready var _host: Button = %Host
@onready var _back: Button = %Back
@onready var _note: Label = %Note


func _ready() -> void:
	_name.max_length = Wire.NAME_LENGTH
	_name.text = Settings.player_name
	_address.text = Settings.match_address
	_join.pressed.connect(func() -> void: _open(_join, _address.text))
	_address.text_submitted.connect(func(_text: String) -> void: _open(_join, _address.text))
	_host.pressed.connect(_on_host)
	_back.pressed.connect(get_tree().change_scene_to_file.bind("res://ui/main_menu.tscn"))
	_host.visible = not OS.has_feature("web") # A browser cannot run a match
	_note.text = "Leave the address empty for a match on this computer."
	var here := _address_here()
	if _host.visible and here:
		_note.text += "\nPeople on your network can join yours at %s" % here
	(_join if _name.text else _name).grab_focus()


func _open(button: Button, address: String) -> void:
	var title := _name.text.strip_edges()
	Settings.set_match(title if title else "Player", address.strip_edges())
	button.text = "Loading…"
	for each: Button in [_join, _host, _back]:
		each.disabled = true
	for i in 2: # The first 3D picture can take seconds in a browser, so say so first
		await RenderingServer.frame_post_draw
	get_tree().change_scene_to_file("res://net/online_match.tscn")


## The match gets a program of its own, so it goes on when you leave. It ends by
## itself when nobody is left. If one is running already, you join that one.
func _on_host() -> void:
	if OS.create_process(OS.get_executable_path(), Wire.program(["--server", "--quit-when-empty", "--opponents=9"])) < 0:
		_note.text = "The match could not be started"
		return
	_open(_host, "")


static func _address_here() -> String:
	for address in IP.get_local_addresses():
		if address.begins_with("192.168.") or address.begins_with("10."):
			return address
	return ""
