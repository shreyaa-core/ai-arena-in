extends SceneTree
## Rebuilds map/kolkata.res from the GeoJSON file. Run it after changing that file:
##   godot --headless --path godot --script res://map/import_city.gd

const SOURCE := "res://../public/data/esplanade-parkstreet.geojson"
const RESULT := "res://map/kolkata.res"
const ORIGIN_LONGITUDE := 88.35064
const ORIGIN_LATITUDE := 22.5596


func _initialize() -> void:
	quit(_run())


func _run() -> int:
	var path := ProjectSettings.globalize_path(SOURCE).simplify_path()
	var geojson: Variant = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not geojson is Dictionary or not geojson.has("features"):
		printerr("Not a readable GeoJSON file: ", path)
		return 1
	var importer := GeoJsonImporter.new()
	var city := importer.run(geojson, ORIGIN_LONGITUDE, ORIGIN_LATITUDE)
	city.source_md5 = FileAccess.get_md5(path)
	var error := ResourceSaver.save(city, RESULT, ResourceSaver.FLAG_COMPRESS)
	if error != OK:
		printerr("Could not save %s: %s" % [RESULT, error_string(error)])
		return 1
	print("Saved %s (%d KB)" % [RESULT, FileAccess.get_size(RESULT) / 1024])
	print("%d features: %d buildings, %d roads, %d areas, %d waterways, %d skipped" % [
		geojson.features.size(), city.buildings.size(), city.roads.size(),
		city.areas.size(), city.waterways.size(), importer.skipped.size(),
	])
	for line in importer.skipped:
		print("  skipped ", line)
	return 0
