shader_type spatial;
// Every wall, road, lawn and lamp. See map/surface.gd for how a vertex colour
// picks and tints its picture.
render_mode specular_disabled;

uniform sampler2DArray pictures : source_color, filter_linear_mipmap_anisotropic, repeat_enable;

const float FIRST_GROUND = 6.0; // Surface.ROAD
const float GRASS = 9.0; // Surface.GRASS

varying flat float picture;
varying vec2 place;

void vertex() {
	picture = round((1.0 - COLOR.a) * 255.0);
	COLOR.rgb = mix(pow((COLOR.rgb + 0.055) / 1.055, vec3(2.4)), COLOR.rgb / 12.92, lessThan(COLOR.rgb, vec3(0.04045)));
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}

void fragment() {
	vec3 color = texture(pictures, vec3(UV, picture)).rgb * COLOR.rgb;
	// Slow changes over tens of metres, so repeats do not show on open ground
	float wide = textureLod(pictures, vec3(place * 0.0071, GRASS), 4.0).g; // Blurred
	color *= mix(1.0, 0.52 + wide * 1.4, step(FIRST_GROUND, picture));
	ALBEDO = color;
	ROUGHNESS = 1.0;
}
