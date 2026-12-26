class_name Website
extends RefCounted
## What the website says when it opens the game: `?name=Asha&character=leo&match=ws://…`.
## Everything in an address can be written by anyone, so all of it is checked.


## The part after "?", or nothing outside a browser.
static func query() -> String:
	return str(JavaScriptBridge.eval("location.search", true)) if OS.has_feature("web") else ""


## { name, character, match }, only those that are there and make sense.
static func read(text: String) -> Dictionary:
	var wishes := {}
	for part in text.trim_prefix("?").split("&", false):
		var value := part.get_slice("=", 1).replace("+", " ").uri_decode().strip_edges()
		match part.get_slice("=", 0):
			"name" when value:
				wishes["name"] = value.left(Wire.NAME_LENGTH)
			"character" when Character.PEOPLE.has(value):
				wishes["character"] = value
			"match" when value.length() <= 120 and (value.begins_with("ws://") or value.begins_with("wss://")):
				wishes["match"] = value
	return wishes
