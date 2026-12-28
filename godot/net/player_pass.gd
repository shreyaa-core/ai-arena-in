class_name PlayerPass
extends RefCounted
## Proof from the website of who someone is. The website signs it
## (server/services/city/signature.js), the match checks it. Both know the same secret;
## without one, a match knows nobody and all play as guests.

const SECRET_NAME := "CITY_GAME_SECRET" ## Environment variable
const LONGEST := 600


## { id, name }, or nothing if the pass is false or too old.
static func read(text: String, secret: String) -> Dictionary:
	var parts := text.split(".")
	if secret.is_empty() or parts.size() != 2 or text.length() > LONGEST:
		return {}
	if not Crypto.new().constant_time_compare(signature(secret, "pass", parts[0].to_utf8_buffer()).to_utf8_buffer(), parts[1].to_utf8_buffer()):
		return {}
	var plain := parts[0].replace("-", "+").replace("_", "/")
	while plain.length() % 4:
		plain += "="
	var said: Variant = JSON.parse_string(Marshalls.base64_to_utf8(plain))
	if said is not Dictionary or float(said.get("until", 0)) < Time.get_unix_time_from_system():
		return {}
	return {"id": str(said.get("id", "")), "name": str(said.get("name", ""))}


## `purpose` keeps one kind of message from passing for another.
static func signature(secret: String, purpose: String, bytes: PackedByteArray) -> String:
	return Crypto.new().hmac_digest(HashingContext.HASH_SHA256, secret.to_utf8_buffer(), (purpose + ".").to_utf8_buffer() + bytes).hex_encode()
