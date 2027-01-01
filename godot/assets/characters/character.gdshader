shader_type spatial;
// Skin, hair and clothes of the characters, and the guns they hold. Lit per corner, not per pixel: it looks
// the same on bodies this detailed, and browsers prepare it 3 seconds faster.
render_mode cull_disabled, specular_disabled, vertex_lighting;

uniform sampler2D picture : source_color, filter_linear_mipmap, repeat_disable;

void vertex() {
	VERTEX *= 1.0; // Keeps the engine from casting shadows with a stand-in that takes browsers 3 seconds to prepare
}

void fragment() {
	vec4 color = texture(picture, UV);
	if (color.a < 0.4) { // Between strands of hair
		discard;
	}
	ALBEDO = color.rgb;
}
