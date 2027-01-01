shader_type spatial;
// The tank on the Maidan: moving ripples, the sky and sun mirrored, clear at the edge and
// dark in the middle. Red of the vertex colour is how far the shore is.
// It works out its own light, because a browser needs 3 seconds to prepare the engine's.
// map/daylight.gd tells it about sky and sun.
render_mode unshaded, depth_draw_opaque, shadows_disabled;

uniform sampler2DArray reliefs : filter_linear_mipmap, repeat_enable; // As in city.gdshader
uniform vec3 shallow : source_color = vec3(0.23, 0.36, 0.3);
uniform vec3 deep : source_color = vec3(0.03, 0.1, 0.1);
uniform vec3 sky_top : source_color = vec3(0.16, 0.36, 0.66);
uniform vec3 horizon : source_color = vec3(0.82, 0.78, 0.7);
uniform vec3 sun_color : source_color = vec3(1.0, 0.94, 0.83);
uniform vec3 to_sun = vec3(0.45, 0.7, 0.55);
uniform float brightness = 0.8; // Of the water itself, by the light of the day

const float RIPPLES = 11.0; // Surface.RIPPLES

varying vec3 place;

void vertex() {
	place = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	VERTEX.y += (sin(place.x * 0.7 + TIME * 1.3) + sin(place.z * 0.9 - TIME * 1.1 + place.x * 0.3)) * 0.012;
}

void fragment() {
	vec2 one = texture(reliefs, vec3(place.xz * 0.11 + TIME * vec2(0.012, 0.02), RIPPLES)).rg;
	vec2 two = texture(reliefs, vec3(place.xz * 0.27 - TIME * vec2(0.03, 0.014), RIPPLES)).rg;
	vec2 slope = (one + two - 1.0) * 0.55;
	vec3 up = normalize(vec3(slope.x, 1.0, slope.y));
	vec3 look = normalize(place - CAMERA_POSITION_WORLD);
	vec3 mirrored = reflect(look, up);
	mirrored.y = abs(mirrored.y);
	float shore = COLOR.r;
	float facing = 0.03 + 0.97 * pow(1.0 - clamp(dot(up, -look), 0.0, 1.0), 5.0);
	// Thin foam that laps at the edge
	float foam = smoothstep(0.1, 0.0, shore - 0.03 * sin(TIME * 0.9 + place.x + place.z) - slope.x * 0.12) * 0.5;
	vec3 water = mix(mix(shallow, deep, smoothstep(0.0, 0.7, shore)), vec3(0.8), foam) * brightness;
	vec3 sky = mix(horizon, sky_top, sqrt(mirrored.y));
	float glint = pow(max(dot(mirrored, normalize(to_sun)), 0.0), 350.0) * 3.0;
	ALBEDO = mix(water, sky, facing * (1.0 - foam)) + sun_color * glint;
	ALPHA = clamp(mix(0.45, 0.88, smoothstep(0.0, 0.5, shore)) + facing + foam + glint, 0.0, 1.0);
}
