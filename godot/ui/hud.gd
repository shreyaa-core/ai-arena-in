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

var _me: Fighter
var _skirmish: Skirmish
var _garage: Garage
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
@onready var _click: AudioStreamPlayer = $Click


func show_fight(me: Fighter, skirmish: Skirmish, garage: Garage) -> void:
	_me = me
	_skirmish = skirmish
	_garage = garage
	me.struck_car.connect(func(_car: Car) -> void: _mark_hit(Color.WHITE))
	me.struck.connect(_on_struck)
	me.health.hurt.connect(_on_hurt)
	skirmish.eliminated.connect(_on_eliminated)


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
	_message.text = ""
	if not _me.health.alive():
		_message.text = "You were eliminated\nBack in %d" % ceili(_skirmish.seconds_left(_me))
	elif _me.health.safe_left > 0.0:
		_message.text = "Protected until you shoot"
	for line in _feed:
		line.left -= delta
	_feed = _feed.filter(func(line: Dictionary) -> bool: return line.left > 0.0)
	_feed_text.text = "\n".join(_feed.map(func(line: Dictionary) -> String: return line.text))
	_hit = maxf(_hit - delta, 0.0)
	_hurt = maxf(_hurt - delta, 0.0)
	queue_redraw()


func _show_gun(arsenal: Arsenal) -> void:
	_gun.text = "%d  %s" % [arsenal.current + 1, arsenal.gun().label]
	_ammunition.text = "Reloading…" if arsenal.reload_left > 0.0 else "%d / %d" % [arsenal.loaded[arsenal.current], arsenal.spare[arsenal.current]]
	_ammunition.modulate = RED if arsenal.loaded[arsenal.current] * 4 < arsenal.gun().magazine else Color.WHITE


func _show_car(car: Car) -> void:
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
	_feed.append({"text": text, "left": FEED_SECONDS})


func _play(sound: AudioStream) -> void:
	_click.stream = sound
	_click.play()
