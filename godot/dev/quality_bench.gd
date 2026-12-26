class_name QualityBench
extends RefCounted
## Measures every quality level from every given view, prints the results and quits.

const WARMUP := 1.0
const SECONDS := 3.0


## `views` maps a name to a Callable that moves the camera there.
static func run(tree: SceneTree, views: Dictionary) -> void:
	DisplayServer.window_set_vsync_mode(DisplayServer.VSYNC_DISABLED)
	Engine.max_fps = 0
	var before := Settings.quality
	for quality: Settings.Quality in Settings.PRESETS:
		Settings.set_quality(quality)
		for view: String in views:
			views[view].call()
			await tree.create_timer(WARMUP).timeout
			var frames := Engine.get_frames_drawn()
			var started := Time.get_ticks_usec()
			await tree.create_timer(SECONDS).timeout
			var fps := (Engine.get_frames_drawn() - frames) * 1_000_000.0 / (Time.get_ticks_usec() - started)
			print("BENCH %s, %s: %.0f fps, %d draw calls, %d triangles" % [
				Settings.preset().label, view, fps,
				Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
				Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
			])
	Settings.set_quality(before)
	tree.quit()
