shader_type spatial;
// The light a street lamp throws on the ground, for the many lamps too far away to be
// real lights. One soft round patch each, all drawn at once.
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled;

global uniform float evening;

void fragment() {
	float near = 1.0 - clamp(length(UV - 0.5) * 2.0, 0.0, 1.0);
	ALBEDO = vec3(1.0, 0.6, 0.28) * near * near * 0.3 * evening;
	ALPHA = 1.0;
	FOG = vec4(0.0);
}
