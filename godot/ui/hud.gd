class_name Hud
extends Control
## What a fighter needs to see during a fight. Only reads the game, never changes it.

const FEED_SECONDS := 6.0
const HIT_SECONDS := 0.18
const HURT_SECONDS := 1.2
const GOLD := Color(0.96, 0.7, 0.004)
const RED := Color(0.94, 0.27, 0.27)

const HIT := preload("res://assets/sounds/hit.wav")
const ELIMINATED := preload("res://assets/sounds/eliminated.wav")
const STARTED := preload("res://assets/sounds/round_start.wav")
const WON := preload("res://assets/sounds/round_won.wav")

var _me: Fighter
var _skirmish: Skirmish
var _garage: Garage
var _rounds: Round
var _watcher: Watcher
var _hit := 0.0
var _hit_color := Color.WHITE
var _hurt := 0.0
var _hurt_from := Vector3.ZERO
var _feed: Array[Dictionary] = [] # { text, left }

@onready var _health: ProgressBar = %Health
@onready var _shield: ProgressBar = %Shield
@onready var _health_number: Label = %HealthNumber
@onready var _gun: Label = %Gun
@onready var _ammunition: Label = %Ammunition
@onready var _score: Label = %Score
@onready var _feed_text: Label = %Feed
@onready var _message: Label = %Message
@onready var _hint: Label = %Hint
@onready var _round: Label = %Round
@onready var _kits: Label = %Kits
@onready var _guns: Label = %Guns
@onready var _results: Label = %Results
@onready var _map: StreetMap = $Map
@onready var _click: AudioStreamPlayer = $Click


## `rounds`, `loot` and `watcher` only where there are rounds.
func show_fight(me: Fighter, skirmish: Skirmish, garage: Garage, city: CityMap,
		rounds: Round = null, loot: Loot = null, watcher: Watcher = null) -> void:
	_me = me
	_skirmish = skirmish
	_garage = garage
	me.struck_car.connect(func(_car: Car) -> void: _mark_hit(Color.WHITE))
	me.struck.connect(_on_struck)
	me.health.hurt.connect(_on_hurt)
	skirmish.eliminated.connect(_on_eliminated)
	_rounds = rounds
	_watcher = watcher
	_map.set_up(city, rounds, Vector2(me.global_position.x, me.global_position.z))
	_map.who = me
	if rounds:
		rounds.changed.connect(_on_round_changed)
		loot.taken.connect(func(item: Loot.Item, by: Fighter) -> void:
			if by == _me:
				_tell("+ %s" % item.label()))


func _process(delta: float) -> void:
	if not _me:
		return
	_health.value = _me.health.health
	_shield.value = _me.health.shield
	_health_number.text = str(ceili(_me.health.health))
	if _me.car:
		_show_car(_me.car)
	else:
		_show_gun(_me.arsenal)
	_hint.text = _hint_now()
	_score.text = "Eliminations: %d" % _skirmish.eliminations[_me]
	var fights := _me.health.alive()
	for part: Control in [_health, _shield, _health_number, _gun, _ammunition, _kits, _guns]:
		part.visible = fights
	_message.text = ""
	_round.text = ""
	_results.visible = false
	if _rounds and _rounds.is_on:
		_show_round(_rounds)
	elif not fights:
		_message.text = "You were eliminated\nBack in %d" % ceili(_skirmish.seconds_left(_me))
	if fights and _me.health.safe_left > 0.0:
		_message.text = "Protected until you shoot"
	for line in _feed:
		line.left -= delta
	_feed = _feed.filter(func(line: Dictionary) -> bool: return line.left > 0.0)
	_feed_text.text = "\n".join(_feed.map(func(line: Dictionary) -> String: return line.text))
	_hit = maxf(_hit - delta, 0.0)
	_hurt = maxf(_hurt - delta, 0.0)
	queue_redraw()


func _unhandled_input(event: InputEvent) -> void:
	if event.is_action_pressed("map") and _me:
		_map.set_large(not _map.is_large)


func _show_round(rounds: Round) -> void:
	_map.who = _watcher.whom if _watcher and is_instance_valid(_watcher.whom) else _me
	_round.modulate = Color.WHITE
	match rounds.phase:
		Round.Phase.WAITING:
			var people := _skirmish.fighters.size()
			_round.text = "Warm-up: nobody can be hurt\n"
			_round.text += "The round starts in %d   ·   %s" % [ceili(rounds.seconds_left()), "1 person" if people == 1 else "%d people" % people]
		Round.Phase.PLAYING:
			_show_zone(rounds)
			if not _me.health.alive():
				var place := rounds.place_of(_me)
				_message.text = "You finished %s\n" % ordinal(place) if place else "This round has already begun\n"
				if _watcher and is_instance_valid(_watcher.whom):
					_message.text += "Watching %s   ·   Click: next" % _watcher.whom.title
		Round.Phase.OVER:
			_round.text = "Next round in %d" % ceili(rounds.seconds_left())
			_results.text = results_text(rounds, _me)
			_results.visible = _results.text != ""


func _show_zone(rounds: Round) -> void:
	var seconds := rounds.seconds()
	var left := ceili(rounds.zone.seconds_to_change(seconds))
	_round.text = "%d left   ·   " % rounds.alive().size()
	if left > 0:
		_round.text += "%s %d:%02d" % ["Zone is shrinking:" if rounds.zone.is_shrinking(seconds) else "Zone shrinks in", left / 60, left % 60]
	else:
		_round.text += "No safe place is left"
	var outside := rounds.zone.circle(seconds).outside_by(Vector2(_me.global_position.x, _me.global_position.z))
	if outside > 0.0 and _me.health.alive():
		_round.text += "\nOutside the safe zone! %d m back" % ceili(outside)
		_round.modulate = RED


static func ordinal(number: int) -> String:
	var ending := "th"
	if number % 100 < 11 or number % 100 > 13:
		ending = {1: "st", 2: "nd", 3: "rd"}.get(number % 10, "th")
	return "%d%s" % [number, ending]


static func results_text(rounds: Round, me: Fighter) -> String:
	if rounds.results.is_empty():
		return ""
	var lines: PackedStringArray = ["You win!" if rounds.results[0].fighter == me else "%s wins" % rounds.results[0].title, ""]
	for result in rounds.results:
		var who: String = "You" if result.fighter == me else result.title
		lines.append("%d.  %s   ·   %d eliminated" % [result.place, who, result.eliminations])
	return "\n".join(lines)


func _show_gun(arsenal: Arsenal) -> void:
	_kits.text = "Health kits: %d%s" % [arsenal.medkits, "   (G)" if arsenal.medkits else ""]
	var carried: PackedStringArray = []
	for slot in arsenal.guns.size():
		if arsenal.owns(slot) and slot != arsenal.current:
			carried.append("%d  %s" % [slot + 1, arsenal.guns[slot].label])
	_guns.text = "     ".join(carried)
	_gun.text = "%d  %s" % [arsenal.current + 1, arsenal.gun().label]
	_ammunition.text = "Reloading…" if arsenal.reload_left > 0.0 else "%d / %d" % [arsenal.loaded[arsenal.current], arsenal.spare[arsenal.current]]
	_ammunition.modulate = RED if arsenal.loaded[arsenal.current] * 4 < arsenal.gun().magazine else Color.WHITE


func _show_car(car: Car) -> void:
	_guns.text = ""
	_gun.text = "%s  %d%%" % [car.model.label, ceili(car.strength_share() * 100.0)]
	_ammunition.text = "%d km/h" % roundi(absf(car.speed()) * 3.6)
	_ammunition.modulate = RED if car.strength_share() < CarEffects.SMOKES_BELOW else Color.WHITE


func _hint_now() -> String:
	if _me.car:
		if _me.car.fire_left > 0.0:
			return "On fire! %s" % ("E: get out" if _garage.can_get_out(_me) else "Brake and get out")
		return "E: get out" if _me.car.velocity.length() < 1.0 else ""
	var near := _garage.car_near(_me)
	return "E: drive the %s" % near.model.label.to_lower().replace("suv", "SUV") if near else ""


func _draw() -> void:
	if not _me:
		return
	var middle := size / 2.0
	if _hurt > 0.0:
		_draw_hurt(middle)
	if not _me.health.alive():
		return
	if _me.car:
		return
	if _me.scoped():
		_draw_scope(middle)
	else:
		_draw_crosshair(middle)
	if _hit > 0.0:
		for way: Vector2 in [Vector2(1, 1), Vector2(-1, 1), Vector2(1, -1), Vector2(-1, -1)]:
			draw_line(middle + way * 7.0, middle + way * 14.0, _hit_color, 2.5, true)


## Four lines as far apart as shots may miss.
func _draw_crosshair(middle: Vector2) -> void:
	var camera := get_viewport().get_camera_3d()
	var gap := maxf(tan(deg_to_rad(_me.spread())) / tan(deg_to_rad(camera.fov / 2.0)) * middle.y, 3.0)
	draw_circle(middle, 1.5, Color.WHITE)
	for way: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
		draw_line(middle + way * gap, middle + way * (gap + 9.0), Color(0, 0, 0, 0.6), 4.0)
		draw_line(middle + way * gap, middle + way * (gap + 9.0), Color.WHITE, 2.0)


func _draw_scope(middle: Vector2) -> void:
	var radius := middle.y * 0.92
	var rest := middle.length()
	draw_arc(middle, radius + rest / 2.0, 0.0, TAU, 128, Color.BLACK, rest)
	draw_arc(middle, radius, 0.0, TAU, 128, Color(0.1, 0.1, 0.1), 6.0, true)
	for way: Vector2 in [Vector2.UP, Vector2.DOWN, Vector2.LEFT, Vector2.RIGHT]:
		draw_line(middle + way * 6.0, middle + way * radius, Color(0, 0, 0, 0.85), 1.5)
	draw_circle(middle, 2.0, RED)


## A red arc on the side the hit came from.
func _draw_hurt(middle: Vector2) -> void:
	var camera := get_viewport().get_camera_3d()
	var way := (_hurt_from - _me.global_position).rotated(Vector3.UP, -camera.global_rotation.y)
	var angle := atan2(way.z, way.x)
	var strength := _hurt / HURT_SECONDS
	draw_arc(middle, 150.0, angle - 0.35, angle + 0.35, 24, Color(RED, strength), 9.0, true)
	draw_rect(Rect2(Vector2.ZERO, size), Color(RED, strength * 0.5), false, 14.0)


func _on_struck(victim: Fighter, _amount: float, in_the_head: bool) -> void:
	_mark_hit(GOLD if in_the_head else Color.WHITE)
	if not victim.health.alive():
		_hit_color = RED
		_hit = HIT_SECONDS * 2.0


func _mark_hit(color: Color) -> void:
	_hit = HIT_SECONDS
	_hit_color = color
	_play(HIT)


func _on_hurt(_amount: float, from: Vector3) -> void:
	_hurt = HURT_SECONDS
	_hurt_from = from


func _on_eliminated(victim: Fighter, by: Fighter) -> void:
	if by == _me:
		_play(ELIMINATED)
	var whom := "you" if victim == _me else victim.title
	var text := "%s eliminated %s" % [by.title, whom] if by else "%s is out" % victim.title
	_tell(text)


func _play(sound: AudioStream) -> void:
	_click.stream = sound
	_click.play()


func _on_round_changed() -> void:
	if _rounds.phase == Round.Phase.PLAYING:
		_play(STARTED)
	elif _rounds.phase == Round.Phase.OVER and _rounds.place_of(_me) == 1:
		_play(WON)


func _tell(text: String) -> void:
	_feed.append({"text": text, "left": FEED_SECONDS})
