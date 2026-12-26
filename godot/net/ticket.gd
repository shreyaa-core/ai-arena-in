class_name Ticket
extends RefCounted
## A seat in one match, signed by the matchmaker. The match checks the signature, so
## nobody can write a ticket of their own. Both know the same secret, which the
## matchmaker makes up when it starts and never sends to a game.

const SECONDS := 60.0 ## How long one can be used
const SECRET_NAME := "AI_ARENA_MATCH_SECRET" ## Environment variable


static func make(secret: String, port: int) -> String:
	var text := "%d.%d.%s" % [port, int(Time.get_unix_time_from_system() + SECONDS), Crypto.new().generate_random_bytes(8).hex_encode()]
	return "%s.%s" % [text, _sign(secret, text)]


## `used` remembers tickets, so each works once.
static func is_good(ticket: String, secret: String, port: int, used: Dictionary) -> bool:
	var parts := ticket.split(".")
	if parts.size() != 4 or parts[0] != str(port) or not parts[1].is_valid_int() or used.has(parts[2]):
		return false
	var now := Time.get_unix_time_from_system()
	for old: String in used.keys():
		if used[old] < now:
			used.erase(old)
	var signature := _sign(secret, "%s.%s.%s" % [parts[0], parts[1], parts[2]])
	if parts[1].to_int() < now or not Crypto.new().constant_time_compare(signature.to_utf8_buffer(), parts[3].to_utf8_buffer()):
		return false
	used[parts[2]] = parts[1].to_int()
	return true


static func _sign(secret: String, text: String) -> String:
	return Crypto.new().hmac_digest(HashingContext.HASH_SHA256, secret.to_utf8_buffer(), text.to_utf8_buffer()).hex_encode()
