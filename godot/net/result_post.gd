class_name ResultPost
extends Node
## Sends the results of finished rounds to the website, signed, and tries again when the
## website does not answer. Each round has an id, so the website counts it only once.

signal told(text: String)

const WEBSITE_NAME := "CITY_GAME_WEBSITE" ## Environment variable
const PAUSES: Array[float] = [2.0, 10.0, 30.0, 60.0] # Seconds before each new try

var website := "http://127.0.0.1:5000"
var secret := ""
var pauses := PAUSES

var _under_way := 0


## True while a result has not arrived yet.
func is_busy() -> bool:
	return _under_way > 0


## `results` as in Round. Only people with an account are named.
func send(results: Array[Dictionary], seconds: float) -> void:
	var players: Array[Dictionary] = []
	var known := {}
	for result in results:
		if result.account and not known.has(result.account):
			known[result.account] = true
			players.append({"id": result.account, "place": result.place, "eliminations": result.eliminations, "seconds": roundi(result.seconds)})
	if players.is_empty() or results.size() < 2: # Alone is no contest
		return
	_deliver(JSON.stringify({"id": _new_id(), "seconds": roundi(seconds), "fighters": results.size(), "players": players}))


func _deliver(body: String) -> void:
	_under_way += 1
	for attempt in pauses.size() + 1:
		var code := await _post(body)
		if code == 200:
			told.emit("Results saved on the website")
			break
		if code >= 400 and code < 500 and code != 408 and code != 429:
			told.emit("The website refused the results (%d). Do both have the same %s?" % [code, PlayerPass.SECRET_NAME])
			break
		if attempt == pauses.size():
			told.emit("The website does not answer (%d). The results of this round are lost" % code)
			break
		await get_tree().create_timer(pauses[attempt]).timeout
	_under_way -= 1


## The answer's number, or 0 without one.
func _post(body: String) -> int:
	var time := str(int(Time.get_unix_time_from_system()))
	var signature := PlayerPass.signature(secret, "result", ("%s.%s" % [time, body]).to_utf8_buffer())
	var request := HTTPRequest.new()
	request.timeout = 10.0
	request.max_redirects = 0
	add_child(request)
	var error := request.request(website.trim_suffix("/") + "/api/city/results",
		["Content-Type: application/json", "X-City-Time: " + time, "X-City-Signature: " + signature], HTTPClient.METHOD_POST, body)
	var code := 0
	if error == OK:
		code = (await request.request_completed)[1]
	request.queue_free()
	return code


## A random UUID.
func _new_id() -> String:
	var bytes := Crypto.new().generate_random_bytes(16)
	bytes[6] = bytes[6] & 0x0f | 0x40
	bytes[8] = bytes[8] & 0x3f | 0x80
	var hex := bytes.hex_encode()
	return "-".join([hex.substr(0, 8), hex.substr(8, 4), hex.substr(12, 4), hex.substr(16, 4), hex.substr(20)])
