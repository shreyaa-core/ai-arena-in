class_name CityMap
extends Resource
## The real district as plain data, made from OpenStreetMap by map/import_city.gd.
##
## Positions are metres from `origin`: x is east, y is SOUTH, so a point (x, y)
## stands at Vector3(x, 0, y) in 3D. Only mapped facts are stored. Where the map
## says nothing, names are "" and numbers are 0; guessing is up to whoever builds
## the city from this.

const CREDIT := "© OpenStreetMap contributors"
const STREET_NAME_METRES := 14.0

## Longitude and latitude of (0, 0): Chowringhee Road at Lindsay Street.
@export var origin_longitude := 0.0
@export var origin_latitude := 0.0
@export var bounds := Rect2()

## When the data was taken from OpenStreetMap, and a fingerprint of the file.
@export var source_date := ""
@export var source_md5 := ""

## { id: int, name: String, kind: String, height: float, levels: int, outline: PackedVector2Array }
@export var buildings: Array[Dictionary] = []

## { id: int, name: String, kind: String, width: float, lanes: int, oneway: bool,
##   bridge: bool, tunnel: bool, layer: int, line: PackedVector2Array }
## Only `bridge` and `tunnel` mean off the ground. `layer` is the order in which
## crossing roads are drawn, and many ordinary lanes have one.
@export var roads: Array[Dictionary] = []

## { id: int, name: String, kind: String, outline: PackedVector2Array }
## `kind` is one of GeoJsonImporter.AREA_KINDS.
@export var areas: Array[Dictionary] = []

## { id: int, name: String, kind: String, line: PackedVector2Array }
@export var waterways: Array[Dictionary] = []


func feature_count() -> int:
	return buildings.size() + roads.size() + areas.size() + waterways.size()


## Name of the closest named street, or "–" when none is near.
func street_at(point: Vector2) -> String:
	var best := "–"
	var nearest := STREET_NAME_METRES
	for road in roads:
		if not road.name:
			continue
		for i in road.line.size() - 1:
			var distance := point.distance_to(Geometry2D.get_closest_point_to_segment(point, road.line[i], road.line[i + 1]))
			if distance < nearest:
				nearest = distance
				best = road.name
	return best
