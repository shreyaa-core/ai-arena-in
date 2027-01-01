class_name Surface
extends RefCounted
## The pictures every wall, road and lawn share. They sit in one texture, so the
## whole city is drawn with one material. A vertex colour tints the picture, and
## its alpha says which picture: plain opaque colours are concrete.

enum { CONCRETE, OLD_WALL, PLAIN_WALL, GLASS_WALL, SHOPS, ROOF, ROAD, PAVEMENT, EARTH, GRASS, LIGHT }
## In the picture of reliefs there is one more: the ripples of the water.
const RIPPLES := LIGHT + 1

## Metres covered by one repeat, for the surfaces laid out in metres. A whole number
## of repeats fits in CityBuilder.BLOCK, so no seam shows where blocks meet.
const METRES := {CONCRETE: 8.0, ROOF: 12.5, ROAD: 20.0, PAVEMENT: 8.0, EARTH: 12.5, GRASS: 12.5}

## The road picture is stored light and tinted dark, as dark pictures lose their
## colour when compressed.
const ASPHALT := Color(0.7, 0.7, 0.71, 1.0 - ROAD / 255.0)

const WINDOWS := 8 # Windows across, and floors up, in one wall picture
const SHOP_ROWS := 4 # Street fronts in the SHOPS picture; the last row is front doors


static func tint(color: Color, layer: int) -> Color:
	return Color(color, 1.0 - layer / 255.0)


static func layer_of(color: Color) -> int:
	return roundi((1.0 - color.a) * 255.0)
