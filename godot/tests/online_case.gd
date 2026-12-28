class_name OnlineCase
extends TestCase
## Base for tests with a match server and games that join it, each in a world of its own, talking over a
## real connection on this computer.

const HERE := "127.0.0.1"

var server: MatchServer
var worlds: Array[SubViewport] = []
var _port := 0


## One person's game.
class Game:
	var client: MatchClient
	var me: Fighter
	var input := PlayerInput.new()
	var why_ended := ""


func _aim(game: Game, point: Vector3) -> void:
	var turned := Basis.from_euler(Vector3(game.input.pitch, game.input.yaw, 0))
	var way := point - CameraRig.sight_from(game.me.get_world_3d().direct_space_state, game.me.eyes(), turned)
	game.input.yaw = atan2(-way.x, -way.z)
	game.input.pitch = atan2(way.y, Vector2(way.x, way.z).length())


func _on_server(game: Game) -> Fighter:
	return server.fighters[game.client.id]


func _put(game: Game, where: Vector3, yaw: float) -> void:
	_on_server(game).place(Transform3D(Basis(Vector3.UP, yaw), where))
	game.input.yaw = yaw


func _seconds(count: float) -> void:
	for i in roundi(count * 60.0):
		await tree.physics_frame


func _open(port: int, with_car := false, opponents := 0, rounds := false) -> void:
	_port = port
	server = MatchServer.new()
	server.middle = Vector2.ZERO
	server.car_count = 0
	server.opponent_count = opponents
	server.plays_rounds = rounds
	server.city = CityMap.new()
	for z: float in [-60.0, 60.0]:
		server.city.roads.append({"id": 1, "name": "Test", "kind": "residential", "width": 6.0, "lanes": 1, "oneway": false,
			"bridge": false, "tunnel": false, "layer": 0, "line": PackedVector2Array([Vector2(-110, z), Vector2(110, z)])})
	_new_world().add_child(server)
	if with_car:
		server.car_count = 1
	equal(await server.open(port, HERE), OK, "opens")


## `said` collects what a matchmaker says meanwhile.
func _join(title: String, delay := 0.0, version := 0, said: Variant = null, player_pass := "") -> Game:
	var game := Game.new()
	var world := _new_world()
	game.me = load("res://match/fighter.tscn").instantiate()
	game.me.person = "leo"
	game.me.listens_to_keys = false
	world.add_child(game.me)
	game.me.title = title
	game.client = MatchClient.new()
	game.client.me = game.me
	game.client.skirmish = Skirmish.new()
	game.client.garage = Garage.new()
	world.add_child(game.client.skirmish)
	world.add_child(game.client.garage)
	game.client.loot = Loot.new()
	game.client.rounds = Round.new()
	world.add_child(game.client.loot)
	world.add_child(game.client.rounds)
	game.client.rounds.set_up(game.client.skirmish, game.client.garage, game.client.loot)
	game.client.extra_delay = delay
	game.client.read_input = func() -> PlayerInput: return game.input
	game.client.told.connect(func(text: String) -> void:
		if said != null:
			said.append(text))
	game.client.ended.connect(func(why: String) -> void: game.why_ended = why)
	world.add_child(game.client)
	if version:
		game.client.set_physics_process(false)
		game.client.join("%s:%d" % [HERE, _port], title)
		game.client._line.peer_connected.disconnect(game.client._line.peer_connected.get_connections()[0].callable)
		game.client._line.peer_connected.connect(func(_peer: int) -> void:
			var out := Wire.begin(Wire.ToServer.HELLO)
			out.put_u16(version)
			out.put_utf8_string(title)
			out.put_utf8_string("leo")
			game.client._send(out.data_array))
		game.client.set_physics_process(true)
	else:
		game.client.join("%s:%d" % [HERE, _port], title, player_pass)
	for i in 300:
		if game.client.is_in or game.why_ended or (said and i > 60):
			break
		await tree.physics_frame
	if not version and not game.why_ended and not said:
		check(game.client.is_in, "%s gets in" % title)
	await _seconds(0.15)
	return game


func _new_world() -> SubViewport:
	var view := SubViewport.new()
	view.own_world_3d = true
	tree.root.add_child(view)
	var body := StaticBody3D.new()
	var shape := CollisionShape3D.new()
	shape.shape = BoxShape3D.new()
	shape.shape.size = Vector3(300, 1, 300)
	body.add_child(shape)
	body.position.y = -0.5
	view.add_child(body)
	worlds.append(view)
	return view


func _close() -> void:
	for client: MatchClient in tree.root.find_children("*", "MatchClient", true, false):
		client.leave()
	server.close()
	for world in worlds:
		world.free()
	worlds.clear()
