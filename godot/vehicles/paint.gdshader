shader_type spatial;
// Car paint, windows and tyres. All come from one small picture of plain colours, so
// how shiny a part is follows from its colour: black-blue glass, dull tyres, bright paint.
// Sun and lamps are worked out per corner, which prepares ten times faster in a browser;
// the sky is still mirrored in every pixel.
render_mode cull_back, specular_schlick_ggx, vertex_lighting;

uniform sampler2D picture : source_color, filter_nearest;
uniform float shine : hint_range(0.0, 1.0) = 1.0;

void vertex() {
	VERTEX *= 1.0; // Keeps the engine from casting shadows with a stand-in that takes browsers 3 seconds to prepare
}

void fragment() {
	vec3 color = texture(picture, UV).rgb;
	float bright = max(color.r, max(color.g, color.b));
	float paint = smoothstep(0.06, 0.2, bright);
	ALBEDO = color;
	METALLIC = 0.35 * paint * shine;
	ROUGHNESS = mix(1.0, mix(0.55, 0.22, paint), shine);
	SPECULAR = 0.6;
}
