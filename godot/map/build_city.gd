extends SceneTree
## Rebuilds map/kolkata_city.scn from map/kolkata.res. Run it after importing the
## map again or changing how the city is built:
##   godot --headless --path godot --quit-after 2 --script res://map/build_city.gd

const MAP := "res://map/kolkata.res"
const RESULT := "res://map/kolkata_city.scn"


func _initialize() -> void:
	var started := Time.get_ticks_msec()
	var builder := CityBuilder.new()
	var city := builder.build(load(MAP))
	var scene := PackedScene.new()
	var error := scene.pack(city)
	if error == OK:
		error = ResourceSaver.save(scene, RESULT, ResourceSaver.FLAG_COMPRESS)
	if error != OK:
		printerr("Could not save %s: %s" % [RESULT, error_string(error)])
	else:
		print("Saved %s (%d KB) in %.1f s" % [RESULT, FileAccess.get_size(RESULT) / 1024, (Time.get_ticks_msec() - started) / 1000.0])
		print("%d blocks, %.1f square metres of ground left unfilled" % [city.get_child_count(), builder.unfilled])
		print("%d trees, %d street lamps, %d pieces of street furniture" % [builder.tree_count, builder.lamp_count, builder.prop_count])
	city.free()
	quit(0 if error == OK else 1)
