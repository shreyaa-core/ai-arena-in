extends MatchServer
## Runs a match without a window:
##   godot --headless --path godot res://net/server.tscn
##   AIArena.exe --headless -- --server
## After `--`: `--port=<number>`, `--address=<network card, or * for all>`,
## `--opponents=<practice opponents>`, `--quit-when-empty`, `--endless` for a fight
## without rounds. With the environment variable CITY_GAME_SECRET it knows people by their
## account and sends results to CITY_GAME_WEBSITE. A matchmaker adds `--report-to=<its port>`.

const EMPTY_SECONDS := 60.0

var _quits_when_empty := false
var _empty_for := 0.0


func _ready() -> void:
	super()
	Engine.max_fps = Wire.TICKS # Without a window nothing else slows it down
	var port := Wire.PORT
	var address := "*"
	var matchmaker := 0
	plays_rounds = true
	for argument in OS.get_cmdline_user_args():
		if argument.begins_with("--port="):
			port = argument.trim_prefix("--port=").to_int()
		elif argument.begins_with("--address="):
			address = argument.trim_prefix("--address=")
		elif argument.begins_with("--opponents="):
			opponent_count = clampi(argument.trim_prefix("--opponents=").to_int(), 0, Wire.MAX_FIGHTERS)
		elif argument == "--quit-when-empty":
			_quits_when_empty = true
		elif argument == "--endless":
			plays_rounds = false
		elif argument.begins_with("--report-to="):
			matchmaker = argument.trim_prefix("--report-to=").to_int()
	if plays_rounds:
		car_count = 16
	told.connect(func(text: String) -> void: print("%s  %s" % [Time.get_time_string_from_system(), text]))
	var error := await open(port, address)
	if error != OK:
		printerr("Cannot open port %d: %s. Is a match already running?" % [port, error_string(error)])
		get_tree().quit(1)
		return
	pass_secret = OS.get_environment(PlayerPass.SECRET_NAME)
	if pass_secret and plays_rounds:
		post = ResultPost.new()
		post.secret = pass_secret
		if OS.has_environment(ResultPost.WEBSITE_NAME):
			post.website = OS.get_environment(ResultPost.WEBSITE_NAME)
		post.told.connect(told.emit)
		add_child(post)
	told.emit("Match open on port %d" % port)
	if matchmaker:
		secret = OS.get_environment(Ticket.SECRET_NAME)
		if secret.is_empty():
			printerr("The matchmaker gave no secret")
			get_tree().quit(1)
			return
		var reporter := MatchReporter.new()
		reporter.server = self
		reporter.match_port = port
		reporter.matchmaker_port = matchmaker
		reporter.secret = secret
		add_child(reporter)


func _process(delta: float) -> void:
	_empty_for = 0.0 if person_count() else _empty_for + delta
	if _quits_when_empty and _empty_for > EMPTY_SECONDS and not (post and post.is_busy()):
		told.emit("Nobody is here any more")
		close()
		get_tree().quit()
