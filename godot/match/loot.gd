class_name Loot
extends Node3D
## Guns, ammunition, health kits and shields that lie in the streets. Walking over
## something picks it up, if it is of any use. Shown by LootView.

signal appeared(item: Item)
signal taken(item: Item, by: Fighter)
signal cleared
signal scattered

enum Kind { GUN, AMMUNITION, MEDKIT, SHIELD }

const REACH := 1.3
const APART := 7.0 # Metres between places
const LOOK_EVERY := 4 # Physics steps
const FROM_THE_ROAD := 0.9 # Metres from the edge of the road, on the pavement
const USE_KIT_BELOW := 75.0 # Health; above that a kit goes into the bag
## [kind, number of the gun, how many in a round]
const MIX := [
	[Kind.GUN, 0, 12], [Kind.GUN, 1, 13], [Kind.GUN, 2, 10], [Kind.GUN, 3, 5],
	[Kind.AMMUNITION, 0, 35], [Kind.MEDKIT, 0, 25], [Kind.SHIELD, 0, 15],
]


class Item:
	var id := 0
	var kind := Kind.GUN
	var gun := 0 ## Its number in Fighter.GUNS
	var place := Vector3.ZERO

	func label() -> String:
		return [Fighter.GUNS[gun].label, "Ammunition", "Health kit", "Shield"][kind]


var items := {} # Id -> Item
## False on a computer that only shows what the match server decides.
var decides := true
## Busy laying things out; `scattered` follows.
var is_scattering := false

var _city: CityMap
var _middle := Vector2.ZERO
var _radius := 0.0
var _places: PackedVector3Array = []
var _next_id := 0
var _steps := 0
var _fighters: Array[Fighter] = []


## Things will lie within `radius` of `middle`. `fighters` is kept, not copied.
func set_up(city: CityMap, middle: Vector2, radius: float, fighters: Array[Fighter]) -> void:
	_city = city
	_middle = middle
	_radius = radius
	_fighters = fighters


## Lays out everything for a new round. Call when the city is solid.
func scatter(chance: RandomNumberGenerator) -> void:
	clear()
	is_scattering = true
	if _places.is_empty():
		_places = _find_places()
	var free := _places.duplicate()
	var chosen: PackedVector3Array = []
	for part: Array in MIX:
		for i in part[2]:
			while free:
				var number := chance.randi() % free.size()
				var place := free[number]
				free[number] = free[-1]
				free.resize(free.size() - 1)
				if not _is_near(chosen, place):
					chosen.append(place)
					add(part[0], part[1], place)
					break
	is_scattering = false
	scattered.emit()


func clear() -> void:
	items.clear()
	cleared.emit()


func add(kind: Kind, gun: int, place: Vector3) -> Item:
	var item := Item.new()
	item.id = _next_id
	_next_id = (_next_id + 1) & 0xffff
	item.kind = kind
	item.gun = gun
	item.place = place
	put(item)
	return item


func put(item: Item) -> void:
	items[item.id] = item
	appeared.emit(item)


func take_away(id: int, by: Fighter) -> void:
	if items.has(id):
		var item: Item = items[id]
		items.erase(id)
		taken.emit(item, by)


## Leaves on the ground what `fighter` carried: the best gun, ammunition and a health kit.
func drop_from(fighter: Fighter) -> void:
	var space := get_world_3d().direct_space_state
	var arsenal := fighter.arsenal
	var things := [[Kind.AMMUNITION, 0], [Kind.MEDKIT, 0]]
	var gun := arsenal.current
	for slot in arsenal.guns.size():
		if gun == Fighter.PISTOL and arsenal.owns(slot):
			gun = slot
	if gun != Fighter.PISTOL:
		things.append([Kind.GUN, gun])
	for i in things.size():
		var beside := Vector3(0.9, 0, 0).rotated(Vector3.UP, TAU * i / things.size())
		var from := fighter.global_position + Vector3.UP
		if space.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + beside, Car.WORLD)):
			beside = Vector3.ZERO # Behind a wall
		var ground := space.intersect_ray(PhysicsRayQueryParameters3D.create(from + beside, from + beside + Vector3.DOWN * 8.0, Car.WORLD))
		if ground:
			add(things[i][0], things[i][1], ground.position)


func _physics_process(_delta: float) -> void:
	if not decides or items.is_empty():
		return
	_steps += 1
	if _steps % LOOK_EVERY:
		return
	for fighter in _fighters:
		if fighter.car or not fighter.health.alive():
			continue
		for item: Item in items.values():
			if item.place.distance_squared_to(fighter.global_position) < REACH * REACH and _give(item, fighter):
				take_away(item.id, fighter)


## False when it is of no use to them, so it stays for others.
func _give(item: Item, fighter: Fighter) -> bool:
	match item.kind:
		Kind.GUN:
			var before := fighter.arsenal.current
			var useful := fighter.arsenal.give(item.gun, before == Fighter.PISTOL)
			if fighter.arsenal.current != before:
				fighter.show_gun()
			return useful
		Kind.AMMUNITION:
			return fighter.arsenal.add_rounds()
		Kind.MEDKIT:
			if fighter.health.health < USE_KIT_BELOW:
				fighter.heal()
				return true
			if fighter.arsenal.medkits < Arsenal.MOST_MEDKITS:
				fighter.arsenal.medkits += 1
				return true
		Kind.SHIELD:
			if fighter.health.shield < Health.FULL_SHIELD:
				fighter.health.shield = Health.FULL_SHIELD
				return true
	return false


func wants(item: Item, fighter: Fighter) -> bool:
	var arsenal := fighter.arsenal
	match item.kind:
		Kind.GUN:
			return not arsenal.owns(item.gun) or arsenal.spare[item.gun] < arsenal.guns[item.gun].magazine
		Kind.AMMUNITION:
			return arsenal.spare[arsenal.current] < arsenal.gun().magazine
		Kind.MEDKIT:
			return fighter.health.health < USE_KIT_BELOW or arsenal.medkits < 2
	return fighter.health.shield < Health.FULL_SHIELD * 0.5


## Free places on the pavements, or beside roads that have none.
func _find_places() -> PackedVector3Array:
	var found: PackedVector3Array = []
	var space := get_world_3d().direct_space_state
	for road in _city.roads:
		if road.bridge or road.tunnel or road.kind in StreetPlan.FOOT_KINDS:
			continue
		var aside := StreetPlan.carriageway_width(road) / 2.0 + FROM_THE_ROAD
		for i in road.line.size() - 1:
			var from: Vector2 = road.line[i]
			var to: Vector2 = road.line[i + 1]
			var across := (to - from).normalized().orthogonal() * aside
			var pieces := maxi(roundi(from.distance_to(to) / APART), 1)
			for piece in pieces:
				for side: float in [-1.0, 1.0]:
					var point := from.lerp(to, (piece + 0.5) / pieces) + across * side
					if point.distance_to(_middle) > _radius:
						continue
					var above := Vector3(point.x, 2.0, point.y)
					var ground := space.intersect_ray(PhysicsRayQueryParameters3D.create(above, above + Vector3.DOWN * 3.0, Car.WORLD))
					if ground and absf(ground.position.y) < 0.4 and SpawnPoints.is_free(space, ground.position):
						found.append(ground.position)
	return found


func _is_near(chosen: PackedVector3Array, place: Vector3) -> bool:
	for other in chosen:
		if other.distance_squared_to(place) < APART * APART:
			return true
	return false
