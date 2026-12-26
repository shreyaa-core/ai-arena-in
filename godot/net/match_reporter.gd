class_name MatchReporter
extends Node
## Tells the matchmaker on the same computer how many people are in this match.

const EVERY := 1.0
const TRY_AGAIN := 2.0

var server: MatchServer
var match_port := 0
var matchmaker_port := 0
var secret := ""

var _line: WebSocketMultiplayerPeer
var _wait := 0.0
var _told := []


func _physics_process(delta: float) -> void:
	_wait -= delta
	if _line:
		_line.poll()
		while _line.get_available_packet_count() > 0:
			_line.get_packet()
	if not _line or _line.get_connection_status() == MultiplayerPeer.CONNECTION_DISCONNECTED:
		if _wait <= 0.0: # The matchmaker may have been started again
			_wait = TRY_AGAIN
			_told = []
			_line = WebSocketMultiplayerPeer.new()
			_line.create_client("ws://127.0.0.1:%d" % matchmaker_port)
		return
	var now := [server.person_count(), server.rounds.phase]
	if _line.get_connection_status() == MultiplayerPeer.CONNECTION_CONNECTED and (_wait <= 0.0 or now != _told):
		_wait = EVERY
		_told = now
		var out := Wire.begin(Wire.ToServer.REPORT)
		out.put_utf8_string(Ticket.make(secret, match_port))
		out.put_u8(now[0])
		out.put_u8(now[1])
		_line.set_target_peer(1)
		_line.put_packet(out.data_array)


func _exit_tree() -> void:
	if _line:
		_line.close()
