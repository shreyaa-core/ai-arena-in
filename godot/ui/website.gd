class_name Website
extends RefCounted
## What the website says when it opens the game: `?name=Asha&character=leo&match=ws://…`.
## Everything in an address can be written by anyone, so all of it is checked.


## The part after "?", or nothing outside a browser.
static func query() -> String:
	return str(JavaScriptBridge.eval("location.search", true)) if OS.has_feature("web") else ""


## Takes the loading screen of the page (web/shell.html) away. Call when there is something to see.
static func ready_to_show() -> void:
	if OS.has_feature("web"):
		JavaScriptBridge.eval("window.gameIsReady?.()", true)


## The pass after "#", which browsers keep out of what they send to servers. The match
## checks it, so here only its form matters.
static func player_pass() -> String:
	return read_pass(str(JavaScriptBridge.eval("location.hash", true))) if OS.has_feature("web") else ""


static func read_pass(text: String) -> String:
	var found := text.trim_prefix("#pass=")
	return found if found != text and found.length() <= PlayerPass.LONGEST else ""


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
