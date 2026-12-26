shader_type spatial;
// Flashes, bullet trails, dust and bullet marks: one plain colour, round and soft or not.
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;

uniform vec4 color : source_color = vec4(1.0);
uniform float softness = 1.0;

void fragment() {
	ALBEDO = color.rgb;
	ALPHA = color.a * mix(1.0, smoothstep(1.0, 0.25, length(UV - 0.5) * 2.0), softness);
}
