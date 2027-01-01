shader_type spatial;
// Every wall, road, lawn and lamp, physically based. See map/surface.gd for how a
// vertex colour picks and tints its picture, and map/paint_textures.gd for `reliefs`:
// red and green are the slope, blue the roughness, alpha what glows after dark.
render_mode specular_schlick_ggx;

uniform sampler2DArray pictures : source_color, filter_linear_mipmap_anisotropic, repeat_enable;
uniform sampler2DArray reliefs : filter_linear_mipmap, repeat_enable;
global uniform float evening; // 0 by day, 1 in the evening

const float FIRST_GROUND = 6.0; // Surface.ROAD
const float GRASS = 9.0; // Surface.GRASS
const float SHOPS = 4.0; // Surface.SHOPS
const float LAMP = 10.0; // Surface.LIGHT
const vec3 LAMPLIGHT = vec3(1.0, 0.66, 0.32);

varying flat float picture;
varying flat float dice;
varying vec2 place;

void vertex() {
	VERTEX *= 1.0; // Keeps the engine from casting shadows with a stand-in that takes browsers 3 seconds to prepare
	picture = round((1.0 - COLOR.a) * 255.0);
	dice = dot(COLOR.rgb, vec3(37.1, 71.7, 113.3)); // Differs from building to building
	COLOR.rgb = mix(pow((COLOR.rgb + 0.055) / 1.055, vec3(2.4)), COLOR.rgb / 12.92, lessThan(COLOR.rgb, vec3(0.04045)));
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}

void fragment() {
	vec3 color = texture(pictures, vec3(UV, picture)).rgb * COLOR.rgb;
	vec4 relief = texture(reliefs, vec3(UV, picture));
	// Slow changes over tens of metres, so repeats do not show on open ground
	float wide = textureLod(pictures, vec3(place * 0.0071, GRASS), 4.0).g; // Blurred
	float ground = step(FIRST_GROUND, picture) * step(picture, GRASS);
	color *= mix(1.0, 0.52 + wide * 1.4, ground);
	ALBEDO = color;
	ROUGHNESS = relief.b;
	SPECULAR = mix(0.7, 0.35, relief.b);

	// Which way the picture lies on the surface, worked out here, so meshes need not store it
	vec3 across = dFdx(VERTEX);
	vec3 down = dFdy(VERTEX);
	vec2 uv_across = dFdx(UV);
	vec2 uv_down = dFdy(UV);
	vec3 a = cross(down, NORMAL);
	vec3 b = cross(NORMAL, across);
	vec3 tangent = a * uv_across.x + b * uv_down.x;
	vec3 bitangent = a * uv_across.y + b * uv_down.y;
	float size = inversesqrt(max(max(dot(tangent, tangent), dot(bitangent, bitangent)), 1e-12));
	vec2 slope = relief.rg * 2.0 - 1.0;
	NORMAL = normalize(NORMAL + (tangent * slope.x + bitangent * slope.y) * size);

	// Each window has its own light switch; shops, signs and lamps are all on
	vec2 window = floor(UV * 8.0);
	float on = step(0.52, fract(sin(dot(window, vec2(12.9898, 78.233)) + dice) * 43758.5453));
	on = mix(on, 1.0, step(SHOPS, picture));
	float lamp = step(LAMP - 0.5, picture);
	vec3 glow = mix(color * 1.5 + LAMPLIGHT * 0.22 * step(picture, SHOPS - 0.5), color * 3.0, lamp);
	EMISSION = glow * relief.a * on * max(evening, lamp * 0.25);
}
