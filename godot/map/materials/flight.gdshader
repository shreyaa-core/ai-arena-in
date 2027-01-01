shader_type particles;
// How every particle of the game flies: fountain, sparks, embers, smoke and leaves.
// The engine's own ParticleProcessMaterial does the same, but in a browser it takes seconds
// to prepare for each kind, and 17 with turbulence. This one is prepared once for all.

uniform vec3 direction = vec3(0.0, 1.0, 0.0);
uniform float spread = 0.2; // Radians away from `direction`
uniform vec2 speed = vec2(1.0, 2.0); // Slowest and fastest
uniform vec3 pull = vec3(0.0, -9.8, 0.0);
uniform float drag = 0.0;
uniform vec3 box = vec3(0.0); // Particles start anywhere in it
uniform float sway = 0.0; // Metres per second to and fro, for leaves
uniform vec2 size = vec2(0.6, 1.4);
uniform vec2 growth = vec2(1.0); // Times the size at the start and at the end
uniform vec4 first : source_color = vec4(1.0);
uniform vec4 middle : source_color = vec4(1.0);
uniform vec4 last : source_color = vec4(1.0);
uniform bool one_color = false; // Each particle keeps one of the colours, not all in turn

float chance(uint number, uint what) {
	uint n = number * 1597334677u ^ what * 3812015801u;
	n = (n ^ (n >> 15u)) * 2246822519u;
	n = (n ^ (n >> 13u)) * 3266489917u;
	return float((n ^ (n >> 16u)) & 0xffffffu) / 16777215.0;
}

vec4 between(float at) {
	return at < 0.4 ? mix(first, middle, at / 0.4) : mix(middle, last, (at - 0.4) / 0.6);
}

void start() {
	uint id = NUMBER ^ RANDOM_SEED;
	vec3 ahead = normalize(direction);
	vec3 side = normalize(cross(ahead, abs(ahead.y) < 0.9 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
	float turn = chance(id, 1u) * TAU;
	float off = spread * sqrt(chance(id, 2u));
	vec3 way = ahead * cos(off) + (side * cos(turn) + cross(ahead, side) * sin(turn)) * sin(off);
	VELOCITY = mat3(EMISSION_TRANSFORM) * way * mix(speed.x, speed.y, chance(id, 3u));
	vec3 from = (vec3(chance(id, 4u), chance(id, 5u), chance(id, 6u)) * 2.0 - 1.0) * box;
	TRANSFORM = mat4(1.0);
	TRANSFORM[3] = EMISSION_TRANSFORM * vec4(from, 1.0);
	CUSTOM = vec4(0.0, mix(size.x, size.y, chance(id, 7u)), chance(id, 8u), 0.0);
	COLOR = one_color ? between(CUSTOM.z) : first;
	TRANSFORM[0].x = TRANSFORM[1].y = TRANSFORM[2].z = CUSTOM.y * growth.x;
}

void process() {
	CUSTOM.x += DELTA / LIFETIME;
	VELOCITY += pull * DELTA;
	VELOCITY -= VELOCITY * min(drag * DELTA, 1.0);
	float swing = TIME * 1.7 + CUSTOM.z * 40.0;
	TRANSFORM[3].xyz += vec3(sin(swing), 0.4 * sin(swing * 1.9), cos(swing * 0.8)) * sway * DELTA;
	float now = CUSTOM.y * mix(growth.x, growth.y, min(CUSTOM.x, 1.0));
	TRANSFORM[0].x = TRANSFORM[1].y = TRANSFORM[2].z = now;
	if (!one_color) {
		COLOR = between(min(CUSTOM.x, 1.0));
	}
}
