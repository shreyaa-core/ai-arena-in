extends SceneTree
## Runs every tests/test_*.gd and exits with 1 if anything fails:
##   godot --headless --path godot --script res://tests/run_tests.gd
## Names after `--` run only those files: `-- test_settings test_project`

const FOLDER := "res://tests"


## Engine and script errors do not stop a test, so they are collected as failures.
class ErrorCatcher extends Logger:
	var lock := Mutex.new()
	var seen: PackedStringArray = []

	func _log_error(_function: String, file: String, line: int, code: String, rationale: String,
			_editor_notify: bool, error_type: int, _backtraces: Array[ScriptBacktrace]) -> void:
		if error_type == ERROR_TYPE_WARNING:
			return
		lock.lock()
		seen.append("%s (%s:%d)" % [rationale if rationale else code, file, line])
		lock.unlock()

	func take() -> PackedStringArray:
		lock.lock()
		var result := seen
		seen = PackedStringArray()
		lock.unlock()
		return result


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	var catcher := ErrorCatcher.new()
	OS.add_logger(catcher)
	var passed := 0
	var failed := 0
	var only := OS.get_cmdline_user_args()
	for file in DirAccess.get_files_at(FOLDER):
		if only and not file.get_basename() in only:
			continue
		if not file.begins_with("test_") or file.get_extension() != "gd" or file == "test_case.gd":
			continue
		var script: GDScript = load(FOLDER.path_join(file))
		if script == null or not script.can_instantiate():
			failed += 1
			print("FAIL  %s does not load: %s" % [file, "; ".join(catcher.take())])
			continue
		for method in script.get_script_method_list():
			if not method.name.begins_with("test_"):
				continue
			var case: TestCase = script.new()
			case.tree = self
			await case.call(method.name)
			await process_frame
			case.failures.append_array(catcher.take())
			if case.failures.is_empty():
				passed += 1
				print("ok    %s: %s" % [file, method.name])
			else:
				failed += 1
				print("FAIL  %s: %s\n        %s" % [file, method.name, "\n        ".join(case.failures)])
	OS.remove_logger(catcher)
	print("%d passed, %d failed" % [passed, failed])
	quit(1 if failed or not passed else 0)
