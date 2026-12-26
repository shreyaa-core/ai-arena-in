class_name CarModel
extends Resource
## What makes one kind of car different from another.

@export var label := ""
@export var scene: PackedScene
@export var top_speed := 25.0 ## Metres per second
@export var acceleration := 6.0 ## Metres per second each second, from standstill
@export var grip := 13.0 ## Sideways, metres per second each second
@export var strength := 450.0 ## Damage it stands before it burns
