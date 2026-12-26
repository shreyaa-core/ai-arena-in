extends Matchmaker
## Runs the matchmaker without a window:
##   godot --headless --path godot res://net/matchmaker.tscn
##   AIArena.exe --headless -- --matchmaker
## After `--`: `--port=<number>`, `--address=<network card, or * for all>`,
## `--matches=<at most>`, `--opponents=<practice opponents in each>`,
## `--public=<address of a match, with {port} in it>`.

var _port := Wire.PORT
var _address := "*"
var _opponents := 9


func _ready() -> void:
	Engine.max_fps = Wire.TICKS
	for argument in OS.get_cmdline_user_args():
		var value := argument.get_slice("=", 1)
		match argument.get_slice("=", 0):
			"--port":
				_port = value.to_int()
				first_port = _port + 1
			"--address":
				_address = value
			"--matches":
				most_matches = clampi(value.to_int(), 1, 50)
			"--opponents":
				_opponents = clampi(value.to_int(), 0, Wire.MAX_FIGHTERS - 1)
			"--public":
				public_address = value
	OS.set_environment(Ticket.SECRET_NAME, secret) # Handed down to the matches, seen by nobody else
	start_match = _start_program
	told.connect(func(text: String) -> void: print("%s  %s" % [Time.get_time_string_from_system(), text]))
	var error := open(_port, _address)
	if error != OK:
		printerr("Cannot open port %d: %s" % [_port, error_string(error)])
		get_tree().quit(1)
		return
	told.emit("Matchmaker open on port %d, up to %d matches" % [_port, most_matches])


func _start_program(port: int) -> int:
	return OS.create_process(OS.get_executable_path(), Wire.program(["--server", "--quit-when-empty",
		"--port=%d" % port, "--address=%s" % _address, "--opponents=%d" % _opponents, "--report-to=%d" % _port]))
