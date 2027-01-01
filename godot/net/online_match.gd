extends Node3D
## A match with other people, in the real city. The match itself runs on a server.
## `-- --join=<address>` skips the menu, `-- --lag=<milliseconds>` pretends the
## connection is slow.

const KEYS_ON_FOOT := "Left mouse: fire   Right mouse: aim\nR: reload   1 to 5 or Q: change gun\nG: health kit   E: get into a car   M: map   T: day or evening\nShift: sprint   C: crouch   Space: jump\nEsc: leave"
const KEYS_IN_CAR := "W, S: drive, brake and reverse   A, D: steer\nSpace: handbrake   Mouse: look around   E: get out   Esc: leave"

@export var city: CityMap

@onready var me: Fighter = $Fighter
@onready var rig: CameraRig = $CameraRig
@onready var client: MatchClient = $MatchClient
@onready var _overlay: Label = $Overlay
@onready var _notice: Label = $Notice


func _ready() -> void:
	$Credit.text = CityMap.CREDIT
	Settings.quality_changed.connect(_on_quality_changed)
	_on_quality_changed(Settings.quality)
	me.rig = rig
	me.title = "You"
	client.me = me
	client.skirmish = $Skirmish
	client.garage = $Garage
	client.loot = $Loot
	client.rounds = $Round
	$Round.set_up($Skirmish, $Garage, $Loot)
	client.joined.connect(_on_joined)
	client.ended.connect(_on_ended)
	client.told.connect(func(text: String) -> void: _notice.text = text)
	client.someone_joined.connect(func(fighter: Fighter) -> void:
		$ShotEffects.watch(fighter)
		$LootView.listen_to(fighter))
	$LootView.watch($Loot)
	$LootView.listen_to(me)
	$ZoneView.rounds = $Round
	$Watcher.me = me
	$Watcher.rig = rig
	$Watcher.rounds = $Round
	$Skirmish.came_back.connect(_on_came_back)
	$ShotEffects.watch(me)
	$ShotEffects.warm_up(rig.camera)
	$CarEffects.listen_to(me)
	$CarEffects.warm_up(rig.camera)
	$Hud.hide()

	var address: String = Settings.match_address
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--join="):
			address = argument.trim_prefix("--join=")
		elif argument.begins_with("--lag="):
			client.extra_delay = argument.trim_prefix("--lag=").to_float() / 1000.0
	_notice.text = "Joining the match at %s…" % MatchClient.full_address(address)
	client.join(address, Settings.player_name, Settings.pass_for(address))
	for i in 3: # The first pictures take longest
		await RenderingServer.frame_post_draw
	Website.ready_to_show()


func _exit_tree() -> void:
	client.leave()
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func _process(_delta: float) -> void:
	if client.is_in:
		_overlay.text = "%d FPS   %s   %s   %d in the match   %d ms\n%s" % [
			Engine.get_frames_per_second(), Settings.preset().label,
			city.street_at(Vector2(me.global_position.x, me.global_position.z)), client.fighters.size(),
			roundi(client.answer_seconds * 1000.0), _keys(),
		]


## The keys, except in the middle of a round.
func _keys() -> String:
	if $Round.is_on and $Round.phase == Round.Phase.PLAYING and $Round.seconds() > 15.0:
		return ""
	return KEYS_IN_CAR if me.car else KEYS_ON_FOOT


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("pause"):
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
		else:
			get_tree().change_scene_to_file("res://ui/online_menu.tscn")
	elif event is InputEventMouseButton and event.pressed and client.is_in:
		if $Watcher.whom and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and event.button_index == MOUSE_BUTTON_LEFT:
			$Watcher.watch_next()
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
		_notice.text = ""


func _on_joined() -> void:
	$CarEffects.watch($Garage)
	$Hud.show_fight(me, $Skirmish, $Garage, city, $Round, $Loot, $Watcher)
	$Hud.show()
	_face_my_way()
	_notice.text = "Click to start"


func _on_ended(why: String) -> void:
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	$Hud.hide()
	_overlay.text = ""
	_notice.text = "%s.\nEsc: back" % why


func _on_came_back(fighter: Fighter) -> void:
	if fighter == me:
		if $Watcher.whom:
			$Watcher.stop()
		_face_my_way()


func _face_my_way() -> void:
	rig.yaw = me.rotation.y
	rig.pitch = 0.0
	rig.jump_to_target()


func _on_quality_changed(_quality: Settings.Quality) -> void:
	Settings.apply_to_scene(rig.camera, $Daylight/Sun)
