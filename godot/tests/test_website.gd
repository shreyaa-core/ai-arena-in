extends TestCase
## What the website may tell the game.


func test_only_sensible_wishes_count() -> void:
	equal(Website.read("?name=Asha%20Roy&character=leo&match=ws%3A%2F%2F127.0.0.1%3A4190"),
		{"name": "Asha Roy", "character": "leo", "match": "ws://127.0.0.1:4190"}, "all three")
	equal(Website.read("?name=&character=nobody&match=javascript%3Aalert(1)&other=1"), {}, "nonsense is dropped")
	equal(Website.read("?name=" + "x".repeat(90))["name"].length(), Wire.NAME_LENGTH, "names are cut")
	equal(Website.read(""), {}, "nothing")


func test_the_pass() -> void:
	equal(Website.read_pass("#pass=abc-_.0f"), "abc-_.0f", "after the #")
	for nothing: String in ["", "#", "#other=1", "#pass=" + "x".repeat(700)]:
		equal(Website.read_pass(nothing), "", "no pass")
	var settings: Node = load("res://core/settings.gd").new()
	settings.set_pass("abc", "ws://a:1")
	equal([settings.pass_for("ws://a:1"), settings.pass_for("ws://b:1")], ["abc", ""], "only for the match the website named")
	settings.free()
