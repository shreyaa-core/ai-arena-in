extends SceneTree
## Paints every texture of the city, so all of them are our own work. Needs a
## screen, because the graphics card does the drawing:
##   godot --path godot --script res://map/paint_textures.gd
## then import the result:
##   godot --headless --path godot --import

const FOLDER := "res://assets/textures"
const SIZE := 1024
const RELIEF_SIZE := 512
## How rough and how bumpy each surface is, in the order of Surface.
const ROUGH: Array[float] = [0.9, 0.86, 0.84, 0.5, 0.78, 0.92, 0.74, 0.7, 0.95, 0.96, 0.4, 0.1]
const BUMPS: Array[float] = [1.2, 3.0, 3.0, 1.2, 2.5, 1.5, 2.6, 3.0, 2.4, 3.4, 0.0, 0.0]
const LEAF_SIZE := 512
const SHOPS: PackedStringArray = [
	"SWEETS", "SAREES", "BOOKS", "CHA", "TAILORS", "ELECTRICALS", "SHOES", "MEDICINES", "ROLLS", "JEWELLERS", "OPTICIANS", "MUSIC",
]
const SIGNS: Array[Color] = [
	Color("b3261e"), Color("14532d"), Color("1d3b7a"), Color("c2410c"), Color("20242c"), Color("7a1f4f"), Color("a16207"), Color("0f5e63"),
]
const SHUTTERS: Array[Color] = [Color("2f6b4f"), Color("3b7f63"), Color("2b5c6e"), Color("7a4a2e")]

var _rng := RandomNumberGenerator.new()
var _on: Node2D # What is being drawn on
var _kept: Array[Texture2D] = [] # Textures must outlive the drawing
## While true, everything is drawn a second time to find out what is glass (red) and
## what glows after dark (green). All else covers it in black.
var _finding_glass := false


func _initialize() -> void:
	_run.call_deferred()


func _run() -> void:
	# In the order of Surface
	var walls: Array[Callable] = [_concrete, _old_wall, _plain_wall, _glass_wall, _shops, _roof, _road, _pavement, _earth, _grass, _light]
	await _sheet("surfaces.png", walls, SIZE, 4, 3, false)
	await _relief_sheet(walls)
	# In the order of TreeMaker
	await _sheet("leaves.png", [_bark, _leaves, _strand, _palm], LEAF_SIZE, 2, 2, true)
	_clouds().save_png(FOLDER.path_join("clouds.png"))
	print("Painted the textures in ", FOLDER)
	quit()


func _sheet(file: String, painters: Array[Callable], size: int, columns: int, rows: int, see_through: bool) -> void:
	var sheet := Image.create_empty(size * columns, size * rows, false, Image.FORMAT_RGBA8 if see_through else Image.FORMAT_RGB8)
	for i in painters.size():
		var picture := await _paint(painters[i], size, see_through)
		picture.convert(sheet.get_format())
		sheet.blit_rect(picture, Rect2i(0, 0, size, size), Vector2i(i % columns, i / columns) * size)
	var error := sheet.save_png(FOLDER.path_join(file))
	if error != OK:
		printerr("Could not save %s: %s" % [file, error_string(error)])


## Slope, roughness and glow of every surface, for the shaders in map/materials. The
## slope comes from the picture itself: joints, cracks and windows are dark and lie deeper.
func _relief_sheet(painters: Array[Callable]) -> void:
	var sheet := Image.create_empty(RELIEF_SIZE * 4, RELIEF_SIZE * 3, false, Image.FORMAT_RGBA8)
	for i in painters.size() + 1:
		var height: Image
		var mask: Image
		if i < painters.size():
			height = await _paint(painters[i], SIZE, false)
			_finding_glass = true
			mask = await _paint(painters[i], SIZE, false)
			_finding_glass = false
			mask.resize(RELIEF_SIZE, RELIEF_SIZE, Image.INTERPOLATE_BILINEAR)
		else:
			height = _ripples()
			mask = Image.create_empty(RELIEF_SIZE, RELIEF_SIZE, false, Image.FORMAT_RGBA8)
		height.resize(RELIEF_SIZE, RELIEF_SIZE, Image.INTERPOLATE_BILINEAR)
		var values := height.get_data()
		if i in [Surface.ROOF, Surface.ROAD, Surface.PAVEMENT, Surface.EARTH, Surface.GRASS]:
			mask.fill(Color.BLACK) # No glass here, only strokes drawn without _box()
		var marks := mask.get_data()
		var bytes: PackedByteArray = []
		bytes.resize(RELIEF_SIZE * RELIEF_SIZE * 4)
		var bump := 6.0 if i == Surface.RIPPLES else BUMPS[i]
		for y in RELIEF_SIZE:
			for x in RELIEF_SIZE:
				var at := (y * RELIEF_SIZE + x) * 4
				var right := (y * RELIEF_SIZE + (x + 1) % RELIEF_SIZE) * 4
				var below := ((y + 1) % RELIEF_SIZE * RELIEF_SIZE + x) * 4
				var level := values[at] + values[at + 1] + values[at + 2]
				var glass := marks[at] / 255.0
				var steep := bump / 765.0 * (1.0 - glass)
				bytes[at] = roundi(clampf(0.5 + (level - values[right] - values[right + 1] - values[right + 2]) * steep, 0.0, 1.0) * 255.0)
				bytes[at + 1] = roundi(clampf(0.5 + (level - values[below] - values[below + 1] - values[below + 2]) * steep, 0.0, 1.0) * 255.0)
				# Darker spots are worn smooth or damp
				bytes[at + 2] = roundi(clampf(lerpf(ROUGH[i] - 0.14 * (1.0 - level / 765.0), 0.07, glass), 0.04, 1.0) * 255.0)
				bytes[at + 3] = marks[at + 1]
		var part := Image.create_from_data(RELIEF_SIZE, RELIEF_SIZE, false, Image.FORMAT_RGBA8, bytes)
		sheet.blit_rect(part, Rect2i(0, 0, RELIEF_SIZE, RELIEF_SIZE), Vector2i(i % 4, i / 4) * RELIEF_SIZE)
	sheet.save_png(FOLDER.path_join("reliefs.png"))


func _ripples() -> Image:
	var noise := FastNoiseLite.new()
	noise.seed = 12
	noise.frequency = 0.012
	noise.fractal_octaves = 3
	var image := noise.get_seamless_image(SIZE, SIZE)
	image.convert(Image.FORMAT_RGBA8)
	return image


## Draws at twice the size and shrinks the result, for smooth edges.
func _paint(painter: Callable, size: int, see_through: bool) -> Image:
	_rng.seed = hash(painter.get_method())
	var view := SubViewport.new()
	view.size = Vector2i.ONE * size * 2
	view.transparent_bg = see_through
	view.render_target_update_mode = SubViewport.UPDATE_ONCE
	_on = Node2D.new()
	_on.scale = Vector2.ONE * 2.0
	_on.draw.connect(painter)
	view.add_child(_on)
	root.add_child(view)
	await RenderingServer.frame_post_draw
	var picture := view.get_texture().get_image()
	view.queue_free()
	picture.convert(Image.FORMAT_RGBA8)
	picture.resize(size, size, Image.INTERPOLATE_BILINEAR)
	if see_through:
		_fill_edges(picture)
	return picture


## See-through pixels get a leaf-like colour too, or distant leaves have dark outlines.
func _fill_edges(picture: Image) -> void:
	for y in picture.get_height():
		for x in picture.get_width():
			var c := picture.get_pixel(x, y)
			if c.a < 0.03:
				picture.set_pixel(x, y, Color(0.72, 0.72, 0.68, 0.0))
			else:
				picture.set_pixel(x, y, Color(minf(c.r / c.a, 1.0), minf(c.g / c.a, 1.0), minf(c.b / c.a, 1.0), c.a))


# ---------- helpers ----------

func _box(x: float, y: float, w: float, h: float, color: Color) -> void:
	if _finding_glass:
		if color.a < 0.5:
			return
		color = Color.BLACK
	_on.draw_rect(Rect2(x, y, w, h), color)


func _shade(x: float, y: float, w: float, h: float, top: Color, bottom: Color) -> void:
	if _finding_glass:
		return # Only shadows, streaks and glass, which is marked separately
	_on.draw_polygon([Vector2(x, y), Vector2(x + w, y), Vector2(x + w, y + h), Vector2(x, y + h)], [top, top, bottom, bottom])


func _speckle(count: int, dark: Color, light: Color, size: float) -> void:
	for i in count:
		_box(_rng.randf() * SIZE, _rng.randf() * SIZE, _rng.randf_range(1.0, size), _rng.randf_range(1.0, size), dark if _rng.randf() < 0.5 else light)


func _mark(x: float, y: float, w: float, h: float, glass: float, glows: float) -> void:
	if _finding_glass:
		_on.draw_rect(Rect2(x, y, w, h), Color(glass, glows, 0.0))


## Soft patches that repeat without a seam. `strength` is how far they darken.
func _patches(frequency: float, strength: float, color := Color.BLACK, seed_value := 1) -> void:
	if _finding_glass:
		return
	var noise := FastNoiseLite.new()
	noise.seed = seed_value
	noise.frequency = frequency
	noise.fractal_octaves = 5
	var image := noise.get_seamless_image(256, 256)
	image.convert(Image.FORMAT_RGBA8)
	for y in 256:
		for x in 256:
			image.set_pixel(x, y, Color(color, image.get_pixel(x, y).r * strength))
	var texture := ImageTexture.create_from_image(image)
	_kept.append(texture)
	_on.draw_texture_rect(texture, Rect2(0, 0, SIZE, SIZE), false)


## A shape drawn again on the opposite side where it crosses the edge.
func _wrapped(at: Vector2, reach: float, draw: Callable) -> void:
	for x: float in [-SIZE, 0, SIZE]:
		for y: float in [-SIZE, 0, SIZE]:
			var p := at + Vector2(x, y)
			if p.x > -reach and p.y > -reach and p.x < SIZE + reach and p.y < SIZE + reach:
				draw.call(p)


# ---------- walls: 8 windows by 8 floors ----------

func _wall_base(color: Color) -> void:
	_box(0, 0, SIZE, SIZE, color)
	_patches(0.012, 0.16, Color("5a4a38"), 3)
	_speckle(4000, Color(0.35, 0.27, 0.2, 0.07), Color(1, 1, 1, 0.2), 5.0)


func _monsoon_streaks(count: int) -> void:
	for i in count:
		var top := _rng.randf() * SIZE * 0.8
		_shade(_rng.randf() * SIZE, top, _rng.randf_range(4, 15), _rng.randf_range(60, 200), Color(0.2, 0.18, 0.14, _rng.randf_range(0.05, 0.16)), Color(0.2, 0.18, 0.14, 0.0))


func _pane(x: float, y: float, w: float, h: float, lit: bool) -> void:
	_shade(x, y, w, h, Color("ffe3a0") if lit else Color("6d8496"), Color("e9ae55") if lit else Color("222e39"))
	_mark(x, y, w, h, 1.0, 1.0)


func _balcony(x: float, y: float) -> void:
	_shade(x + 10, y + 114, 108, 16, Color(0, 0, 0, 0.35), Color(0, 0, 0, 0.0))
	_box(x + 12, y + 106, 104, 9, Color("cfc5b4"))
	for i in 13:
		_box(x + 14 + i * 8.2, y + 76, 2.6, 31, Color("3a342e"))
	_box(x + 12, y + 73, 104, 4.5, Color("3a342e"))


func _old_wall() -> void:
	_wall_base(Color("f4f0e8"))
	for row in 8:
		var y := row * 128.0
		_box(0, y + 118, SIZE, 7, Color("e2d9c9"))
		_box(0, y + 125, SIZE, 3, Color(0.24, 0.18, 0.14, 0.45))
		for column in 8:
			var x := column * 128.0
			_shade(x + 26, y + 104, 76, 14, Color(0, 0, 0, 0.22), Color(0, 0, 0, 0.0))
			_box(x + 32, y + 18, 64, 86, Color("fffdf6"))
			_box(x + 26, y + 11, 76, 9, Color("fffdf6"))
			_box(x + 26, y + 20, 76, 3, Color(0, 0, 0, 0.25))
			if _rng.randf() < 0.55:
				var color := SHUTTERS[_rng.randi() % SHUTTERS.size()]
				for side: float in [37, 65]:
					_box(x + side, y + 24, 26, 78, color)
					for slat in 14:
						_box(x + side + 3, y + 28 + slat * 5.2, 20, 2, Color(0, 0, 0, 0.35))
						_box(x + side + 3, y + 30 + slat * 5.2, 20, 1.2, Color(1, 1, 1, 0.12))
				_box(x + 63, y + 24, 2, 78, Color(0, 0, 0, 0.5))
			else:
				_pane(x + 37, y + 24, 54, 78, _rng.randf() < 0.12)
				_box(x + 62, y + 24, 4, 78, Color("efe7d8"))
				_box(x + 37, y + 48, 54, 3, Color("efe7d8"))
			if _rng.randf() < 0.3:
				_balcony(x, y)
	_monsoon_streaks(70)


func _plain_wall() -> void:
	_wall_base(Color("efece6"))
	for row in 8:
		var y := row * 128.0
		_box(0, y + 122, SIZE, 6, Color(0.3, 0.27, 0.24, 0.28))
		for column in 8:
			var x := column * 128.0
			if column % 4 == 3: # Stairwell and bathroom: a small high window and a pipe
				_box(x + 44, y + 26, 40, 28, Color("8d8a84"))
				_pane(x + 47, y + 29, 34, 22, false)
				_box(x + 104, y, 7, 128, Color("a9a49a"))
				_box(x + 111, y, 2, 128, Color(0, 0, 0, 0.25))
				continue
			_box(x + 14, y + 22, 100, 7, Color("d8d3ca")) # Sun shade
			_shade(x + 14, y + 29, 100, 18, Color(0, 0, 0, 0.4), Color(0, 0, 0, 0.0))
			_box(x + 20, y + 34, 88, 66, Color("77736c"))
			for third in 3:
				_pane(x + 23 + third * 28.5, y + 37, 25.5, 60, _rng.randf() < 0.06)
			for bar in 6: # Window grille
				_box(x + 20, y + 44 + bar * 9, 88, 1.4, Color(0.16, 0.15, 0.14, 0.75))
			if _rng.randf() < 0.28: # Air conditioner
				_shade(x + 82, y + 118, 36, 10, Color(0, 0, 0, 0.3), Color(0, 0, 0, 0))
				_box(x + 82, y + 98, 36, 22, Color("e5e7ea"))
				_on.draw_circle(Vector2(x + 95, y + 109), 8.5, Color("7c858e"))
			elif _rng.randf() < 0.35:
				_balcony(x, y)
	_monsoon_streaks(60)


func _glass_wall() -> void:
	_box(0, 0, SIZE, SIZE, Color("dfe4e7"))
	for row in 8:
		for column in 16:
			var top := Color.from_hsv(0.56, _rng.randf_range(0.28, 0.42), _rng.randf_range(0.5, 0.72))
			if _rng.randf() < 0.05:
				top = Color("f6dfa6")
			_shade(column * 64.0 + 2, row * 128.0 + 6, 60, 96, top, top.darkened(0.55))
			_mark(column * 64.0 + 2, row * 128.0 + 6, 60, 96, 1.0, 0.8)
		_box(0, row * 128.0 + 104, SIZE, 24, Color("aab3b9"))
		_box(0, row * 128.0 + 104, SIZE, 3, Color(0, 0, 0, 0.3))


# ---------- street fronts: 4 rows of 8 windows, twice as detailed upwards ----------

func _shops() -> void:
	_box(0, 0, SIZE, SIZE, Color("cfc6b6"))
	_speckle(5000, Color(0.24, 0.16, 0.12, 0.12), Color(1, 1, 1, 0.18), 5.0)
	var font := ThemeDB.fallback_font
	for row in Surface.SHOP_ROWS - 1:
		for shop in 4: # Each two windows wide, 6.4 m
			var n := row * 4 + shop
			var x := shop * 256.0
			var y := row * 256.0
			_box(x, y, 10, 256, Color("8c7f6d"))
			_box(x + 10, y, 3, 256, Color(0, 0, 0, 0.3))
			var sign := SIGNS[(n * 3 + row) % SIGNS.size()]
			_box(x + 16, y + 8, 234, 50, sign.darkened(0.35))
			_box(x + 20, y + 12, 226, 42, sign)
			_on.draw_string(font, Vector2(x + 24, y + 45), SHOPS[n], HORIZONTAL_ALIGNMENT_CENTER, 218, 34, Color("fff7e0"))
			_mark(x + 20, y + 12, 226, 42, 0.0, 0.75)
			if n % 4 == 1: # Rolled-down shutter
				_box(x + 24, y + 64, 218, 188, Color("7c8a94") if row % 2 else Color("5f7f6b"))
				for line in 21:
					_box(x + 24, y + 66 + line * 9, 218, 3, Color(0, 0, 0, 0.22))
				continue
			_box(x + 24, y + 64, 218, 188, Color("241f1b"))
			_shade(x + 28, y + 64, 210, 180, Color(1.0, 0.82, 0.52, 0.8), Color(1.0, 0.68, 0.32, 0.12))
			for shelf in 4:
				for i in 11:
					var tall := _rng.randf_range(16, 31)
					_box(x + 34 + i * 18.5, y + 114 + shelf * 40 - tall, 14, tall, Color.from_hsv(_rng.randf(), 0.6, _rng.randf_range(0.5, 0.85)))
				_box(x + 28, y + 114 + shelf * 40, 210, 5, Color("5a4030"))
			_mark(x + 28, y + 64, 210, 180, 0.0, 1.0)
	for bay in 8: # Front doors of houses, between barred windows
		var x := bay * 128.0
		var y := 768.0
		_box(x, y + 236, 128, 20, Color("8f8474"))
		if bay % 3 == 1:
			_box(x + 26, y + 30, 76, 226, Color("e9e0d0"))
			_box(x + 34, y + 42, 60, 214, SHUTTERS[bay % SHUTTERS.size()].darkened(0.2))
			_box(x + 63, y + 42, 2, 214, Color(0, 0, 0, 0.5))
			for panel in 3:
				for side: float in [39, 69]:
					_box(x + side, y + 56 + panel * 64, 20, 50, Color(0, 0, 0, 0.22))
		else:
			_box(x + 26, y + 60, 76, 116, Color("e9e0d0"))
			_pane(x + 32, y + 68, 64, 100, false)
			for bar in 7:
				_box(x + 34 + bar * 9.6, y + 68, 2.5, 100, Color("2c2824"))
	_shade(0, 768, SIZE, 24, Color(0, 0, 0, 0.2), Color(0, 0, 0, 0))


# ---------- ground ----------

func _concrete() -> void:
	_box(0, 0, SIZE, SIZE, Color("f2f0ec"))
	_patches(0.01, 0.22, Color("4a4640"), 5)
	_speckle(9000, Color(0.2, 0.2, 0.2, 0.08), Color(1, 1, 1, 0.2), 3.0)


func _roof() -> void:
	_box(0, 0, SIZE, SIZE, Color("b5aa9a"))
	_patches(0.01, 0.5, Color("4e463c"), 8)
	_speckle(9000, Color(0.2, 0.17, 0.14, 0.14), Color(1, 1, 1, 0.12), 4.0)
	for i in 4:
		_box(0, i * 256.0, SIZE, 3, Color(0.2, 0.17, 0.14, 0.35))
		_box(i * 256.0, 0, 3, SIZE, Color(0.2, 0.17, 0.14, 0.35))


func _road() -> void:
	_box(0, 0, SIZE, SIZE, Color("b6b7ba"))
	_patches(0.008, 0.45, Color("4e5054"), 11)
	_speckle(26000, Color(0.16, 0.16, 0.17, 0.16), Color(1, 1, 1, 0.2), 2.0)
	for i in 5: # Repairs
		var size := Vector2(_rng.randf_range(50, 190), _rng.randf_range(40, 130))
		_wrapped(Vector2(_rng.randf(), _rng.randf()) * SIZE, 200, func(p: Vector2) -> void:
			_on.draw_rect(Rect2(p, size), Color(0.13, 0.13, 0.15, 0.1))
			_on.draw_rect(Rect2(p, size), Color(0.08, 0.08, 0.09, 0.16), false, 2.0))
	for i in 7: # Cracks
		var line: PackedVector2Array = [Vector2.ZERO]
		for step in 9:
			line.append(line[-1] + Vector2(_rng.randf_range(-26, 26), _rng.randf_range(8, 26)))
		_wrapped(Vector2(_rng.randf(), _rng.randf()) * SIZE, 300, func(p: Vector2) -> void:
			_on.draw_polyline(Transform2D(0, p) * line, Color(0.06, 0.06, 0.07, 0.55), 1.8))


func _pavement() -> void:
	_box(0, 0, SIZE, SIZE, Color("b9ad9b"))
	var slab := 64.0 # Half a metre
	for row in 16:
		for column in 16:
			var x := column * slab + (slab / 2.0 if row % 2 else 0.0)
			var color := Color("b9ad9b").lightened(_rng.randf_range(0.0, 0.16)).darkened(_rng.randf_range(0.0, 0.16))
			for shift: float in [0, -SIZE]:
				_box(x + shift + 1.5, row * slab + 1.5, slab - 3, slab - 3, color)
				_box(x + shift + 1.5, row * slab + 1.5, slab - 3, 2, Color(1, 1, 1, 0.2))
				_box(x + shift, row * slab, 2, slab, Color(0.25, 0.2, 0.16, 0.6))
		_box(0, row * slab, SIZE, 2, Color(0.25, 0.2, 0.16, 0.6))
	_patches(0.01, 0.3, Color("4a3c2e"), 14)
	_speckle(8000, Color(0.3, 0.22, 0.15, 0.16), Color(1, 1, 1, 0.14), 3.0)


func _earth() -> void:
	_box(0, 0, SIZE, SIZE, Color("978b79"))
	_patches(0.008, 0.45, Color("554a3c"), 17)
	_patches(0.02, 0.3, Color("6f7a45"), 18)
	_speckle(24000, Color(0.25, 0.19, 0.13, 0.2), Color(0.95, 0.9, 0.8, 0.1), 2.6)


func _grass() -> void:
	_box(0, 0, SIZE, SIZE, Color("66803f"))
	_patches(0.009, 0.6, Color("3a4f24"), 21)
	for i in 30000: # Blades
		var tone := Color("526f33").lerp(Color("94a35a"), _rng.randf())
		tone.a = 0.5
		var at := Vector2(_rng.randf(), _rng.randf()) * SIZE
		_on.draw_line(at, at + Vector2(_rng.randf_range(-5, 5), _rng.randf_range(-13, -5)), tone, 1.6)
	for i in 160: # Fallen leaves and small flowers
		_box(_rng.randf() * SIZE, _rng.randf() * SIZE, 3, 3, Color("d9c77a"))


## Lamps and lanterns: plain white that glows.
func _light() -> void:
	_box(0, 0, SIZE, SIZE, Color.WHITE)
	_mark(0, 0, SIZE, SIZE, 0.0, 1.0)


# ---------- trees, in shades of white; TreeMaker tints them ----------

func _grey(value: float) -> Color:
	return Color(value, value, value * 0.94)


func _bark() -> void:
	_box(0, 0, LEAF_SIZE, LEAF_SIZE, _grey(0.72))
	for i in 420:
		var x := _rng.randf() * LEAF_SIZE
		var y := _rng.randf() * LEAF_SIZE
		var tall := _rng.randf_range(20, 90)
		var color := _grey(_rng.randf_range(0.35, 1.0))
		for shift: float in [0, -LEAF_SIZE]:
			_box(x, y + shift, _rng.randf_range(2, 7), tall, color)


func _leaf(at: Vector2, angle: float, length: float, width: float, value: float) -> void:
	var outline: PackedVector2Array = []
	for i in 9:
		var t := i / 8.0
		outline.append(Vector2(t * length, -sin(PI * pow(t, 0.8)) * width))
	for i in range(7, 0, -1):
		outline.append(Vector2(outline[i].x, -outline[i].y))
	var place := Transform2D(angle, at)
	_on.draw_colored_polygon(place * outline, _grey(value))
	_on.draw_line(at, place * Vector2(length * 0.9, 0), _grey(value * 0.72), 1.6)


func _leaves() -> void:
	var middle := Vector2.ONE * LEAF_SIZE / 2.0
	for i in 120:
		var angle := _rng.randf() * TAU
		var out := sqrt(_rng.randf()) * LEAF_SIZE * 0.42
		var length := LEAF_SIZE * _rng.randf_range(0.12, 0.19)
		_leaf(middle + Vector2.from_angle(angle) * out * 0.8, angle + _rng.randf_range(-0.8, 0.8), length, length * 0.24, lerpf(0.55, 1.0, i / 120.0))


## Long leaves hanging from a stem along the top.
func _strand() -> void:
	_on.draw_line(Vector2(LEAF_SIZE / 2.0, 6), Vector2(LEAF_SIZE / 2.0, LEAF_SIZE * 0.8), _grey(0.5), 6.0)
	for i in 60:
		var t := i / 60.0
		var side := 1.0 if i % 2 else -1.0
		var length := LEAF_SIZE * _rng.randf_range(0.26, 0.38) * (1.1 - t * 0.4)
		_leaf(Vector2(LEAF_SIZE / 2.0, 10 + t * LEAF_SIZE * 0.7), PI / 2.0 - side * _rng.randf_range(0.35, 1.0), length, length * 0.12, _rng.randf_range(0.6, 1.0))


## Palm frond: the stem runs from left to right.
func _palm() -> void:
	var middle := LEAF_SIZE / 2.0
	for i in 110:
		var t := i / 110.0
		var side := 1.0 if i % 2 else -1.0
		var length := LEAF_SIZE * 0.5 * sin(PI * lerpf(0.14, 0.93, t))
		_leaf(Vector2(8 + t * LEAF_SIZE * 0.88, middle), side * _rng.randf_range(0.8, 1.05), length, 6.5, _rng.randf_range(0.6, 1.0))
	_on.draw_line(Vector2(0, middle), Vector2(LEAF_SIZE * 0.93, middle), _grey(0.85), 7.0)


# ---------- sky ----------

## White clouds all around, seamless because the noise is taken on a ball.
func _clouds() -> Image:
	var noise := FastNoiseLite.new()
	noise.seed = 4
	noise.frequency = 1.5
	noise.fractal_octaves = 6
	var image := Image.create_empty(1024, 512, false, Image.FORMAT_RGBA8)
	for y in 512:
		var up := PI * (y + 0.5) / 512.0
		var high := cos(up)
		for x in 1024:
			var alpha := 0.0
			if high > 0.0:
				var around := TAU * x / 1024.0
				# Squeezed upwards, so clouds look flat and far away near the horizon
				var at := Vector3(cos(around) * sin(up), high * 3.0, sin(around) * sin(up))
				alpha = smoothstep(0.02, 0.42, noise.get_noise_3dv(at)) * smoothstep(0.02, 0.2, high)
			image.set_pixel(x, y, Color(1.0, 0.99, 0.97, alpha * 0.9))
	return image
