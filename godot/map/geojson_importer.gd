class_name GeoJsonImporter
extends RefCounted
## Turns OpenStreetMap GeoJSON (exported from Overpass) into a CityMap.
## Every feature ends up in the map or in `skipped`, so nothing is lost silently.

## Tag values that become areas, by tag.
const AREA_KINDS := {
	"leisure": ["park", "garden", "pitch", "stadium", "swimming_pool"],
	"landuse": [
		"grass", "forest", "recreation_ground",
		"residential", "commercial", "retail", "industrial", "railway", "construction",
	],
}
## Points closer together than this are the same point, in metres.
const MIN_STEP := 0.05

## One line for each feature left out: "way/123: reason".
var skipped: PackedStringArray = []

var _metres_per_longitude := 0.0
var _metres_per_latitude := 0.0
var _origin_longitude := 0.0
var _origin_latitude := 0.0


func run(geojson: Dictionary, origin_longitude: float, origin_latitude: float) -> CityMap:
	skipped.clear()
	_set_origin(origin_longitude, origin_latitude)
	var city := CityMap.new()
	city.origin_longitude = origin_longitude
	city.origin_latitude = origin_latitude
	city.source_date = str(geojson.get("timestamp", ""))
	for feature: Dictionary in geojson.get("features", []):
		var problem := _add(city, feature)
		if problem:
			skipped.append("%s: %s" % [feature.get("id", "no id"), problem])
	city.bounds = _bounds(city)
	return city


## Metres east (x) and south (y) of the origin. True to scale on the WGS84 globe
## that GPS uses; over this district it is off by less than half a metre.
func project(longitude: float, latitude: float) -> Vector2:
	return Vector2(
		(longitude - _origin_longitude) * _metres_per_longitude,
		(_origin_latitude - latitude) * _metres_per_latitude
	)


func _set_origin(longitude: float, latitude: float) -> void:
	_origin_longitude = longitude
	_origin_latitude = latitude
	# Length of one degree at this latitude
	var phi := deg_to_rad(latitude)
	_metres_per_latitude = 111132.92 - 559.82 * cos(2.0 * phi) + 1.175 * cos(4.0 * phi)
	_metres_per_longitude = 111412.84 * cos(phi) - 93.5 * cos(3.0 * phi) + 0.118 * cos(5.0 * phi)


## Adds one feature. Returns why it could not be added, or "".
func _add(city: CityMap, feature: Dictionary) -> String:
	var tags: Dictionary = feature.get("properties", {})
	var geometry: Dictionary = feature.get("geometry", {})
	var entry := {"id": str(feature.get("id", "")).get_slice("/", 1).to_int(), "name": _name(tags), "kind": ""}
	match geometry.get("type", ""):
		"Polygon":
			if geometry.coordinates.size() != 1:
				return "has a hole, which is not supported"
			var outline := _outline(geometry.coordinates[0])
			if outline.size() < 3 or Geometry2D.triangulate_polygon(outline).is_empty():
				return "outline cannot be filled"
			entry.outline = outline
			return _add_polygon(city, entry, tags)
		"LineString":
			entry.line = _line(geometry.coordinates)
			if entry.line.size() < 2:
				return "line is too short"
			return _add_line(city, entry, tags)
	return "%s shapes are not supported" % geometry.get("type", "missing")


func _add_polygon(city: CityMap, entry: Dictionary, tags: Dictionary) -> String:
	if tags.has("building"):
		entry.kind = str(tags.building)
		entry.height = _number(tags.get("height"))
		entry.levels = int(_number(tags.get("building:levels")))
		city.buildings.append(entry)
		return ""
	if tags.has("highway"):
		entry.kind = "plaza"
	for tag: String in AREA_KINDS:
		if entry.kind == "" and tags.get(tag, "") in AREA_KINDS[tag]:
			entry.kind = tags[tag]
	if entry.kind == "":
		return "no known area type"
	city.areas.append(entry)
	return ""


func _add_line(city: CityMap, entry: Dictionary, tags: Dictionary) -> String:
	if tags.has("waterway"):
		entry.kind = str(tags.waterway)
		city.waterways.append(entry)
		return ""
	if not tags.has("highway"):
		return "no known line type"
	entry.kind = str(tags.highway)
	entry.width = _number(tags.get("width"))
	entry.lanes = int(_number(tags.get("lanes")))
	entry.oneway = tags.get("oneway", "no") == "yes"
	entry.layer = int(str(tags.get("layer", "0")))
	entry.bridge = tags.get("bridge", "no") != "no"
	entry.tunnel = tags.get("tunnel", "no") == "yes" # "building_passage" is an archway at street level
	city.roads.append(entry)
	return ""


func _name(tags: Dictionary) -> String:
	return str(tags.get("name:en", tags.get("name", ""))).strip_edges()


## Reads "12", "12.5" or "12 m". Anything else, or a negative number, is unknown: 0.
func _number(value: Variant) -> float:
	var text := str(value).trim_suffix("m").strip_edges()
	return maxf(text.to_float(), 0.0) if text.is_valid_float() else 0.0


func _line(coordinates: Array) -> PackedVector2Array:
	var points: PackedVector2Array = []
	for pair: Array in coordinates:
		var point := project(pair[0], pair[1]).snappedf(0.01)
		if points.is_empty() or points[-1].distance_to(point) >= MIN_STEP:
			points.append(point)
	return points


## Without the repeated last point, and always running the same way round.
func _outline(ring: Array) -> PackedVector2Array:
	var points := _line(ring)
	while points.size() > 1 and points[0].distance_to(points[-1]) < MIN_STEP:
		points.remove_at(points.size() - 1)
	if points.size() > 2 and Geometry2D.is_polygon_clockwise(points):
		points.reverse()
	return points


func _bounds(city: CityMap) -> Rect2:
	var box := Rect2()
	var first := true
	for list: Array[Dictionary] in [city.buildings, city.roads, city.areas, city.waterways]:
		for entry in list:
			for point: Vector2 in entry.get("outline", entry.get("line")):
				box = Rect2(point, Vector2.ZERO) if first else box.expand(point)
				first = false
	return box
