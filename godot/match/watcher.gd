class_name Watcher
extends Node
## Lets someone who is out of the round watch the others through the same camera.

const AFTER := 2.5 # Seconds of looking at one's own end first

var me: Fighter
var rig: CameraRig
var rounds: Round
## Who is being watched, or null.
var whom: Fighter

var _out_for := 0.0


func _process(delta: float) -> void:
	if not me or not rounds.is_on or me.health.alive():
		_out_for = 0.0
		if whom:
			_look_at(null)
		return
	_out_for += delta
	var is_gone := whom != null and (not is_instance_valid(whom) or not whom.health.alive())
	if (_out_for > AFTER or not me.visible) and (not whom or is_gone):
		watch_next()
	if whom and is_instance_valid(whom):
		rig.ride = whom.car
		rig.ride_looks = whom.car.looks if whom.car else null


func stop() -> void:
	_look_at(null)


func watch_next() -> void:
	var others := rounds.alive()
	if others.is_empty():
		if not is_instance_valid(whom):
			_look_at(null)
		return
	var last := others.find(whom) if is_instance_valid(whom) else -1
	_look_at(others[(last + 1) % others.size()])


func _look_at(fighter: Fighter) -> void:
	if is_instance_valid(rig.target):
		rig.target.character.visible = true # The camera may have hidden it
	whom = fighter
	rig.target = fighter if fighter else me
	rig.ride = rig.target.car
	rig.ride_looks = rig.target.car.looks if rig.target.car else null
	rig.jump_to_target()
