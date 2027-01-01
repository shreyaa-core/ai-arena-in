shader_type spatial;
// One particle: a soft round spot that always faces the camera, coloured by its
// particle system. Used for the fountain, sparks, smoke and falling leaves.
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;

uniform float softness : hint_range(0.0, 1.0) = 1.0;
uniform float glow = 1.0;

void vertex() {
	mat4 turned = mat4(normalize(INV_VIEW_MATRIX[0]), normalize(INV_VIEW_MATRIX[1]), normalize(INV_VIEW_MATRIX[2]), MODEL_MATRIX[3]);
	vec3 size = vec3(length(MODEL_MATRIX[0].xyz), length(MODEL_MATRIX[1].xyz), length(MODEL_MATRIX[2].xyz));
	MODELVIEW_MATRIX = VIEW_MATRIX * turned * mat4(vec4(size.x, 0, 0, 0), vec4(0, size.y, 0, 0), vec4(0, 0, size.z, 0), vec4(0, 0, 0, 1));
}

void fragment() {
	float close = smoothstep(0.4, 2.0, -VERTEX.z); // Nothing right before the eyes
	ALBEDO = COLOR.rgb * glow;
	ALPHA = COLOR.a * close * smoothstep(1.0, 1.0 - max(softness, 0.05), length(UV - 0.5) * 2.0);
}
