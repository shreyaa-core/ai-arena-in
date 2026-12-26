shader_type spatial;
// Bark and leaves of every tree. The alpha of the vertex colour picks the picture,
// as in city.gdshader; TreeMaker lists them.
render_mode specular_disabled, cull_disabled;

uniform sampler2DArray pictures : source_color, filter_linear_mipmap, repeat_enable;

varying flat float picture;

void vertex() {
	picture = round((1.0 - COLOR.a) * 255.0);
	COLOR.rgb = mix(pow((COLOR.rgb + 0.055) / 1.055, vec3(2.4)), COLOR.rgb / 12.92, lessThan(COLOR.rgb, vec3(0.04045)));
	// Trees are 1 unit tall before scaling, so VERTEX.y is how far up this point is
	vec3 root = MODEL_MATRIX[3].xyz;
	float gust = TIME * 1.1 + root.x * 0.4 + root.z * 0.3;
	float leaf = step(0.5, picture);
	VERTEX.x += (sin(gust + VERTEX.y * 4.0) * 0.006 + leaf * sin(gust * 2.7 + VERTEX.z * 30.0) * 0.002) * VERTEX.y;
	VERTEX.z += cos(gust * 0.8 + VERTEX.x * 6.0) * 0.004 * VERTEX.y;
}

void fragment() {
	vec4 color = texture(pictures, vec3(UV, picture));
	ALBEDO = color.rgb * COLOR.rgb;
	ROUGHNESS = 1.0;
	ALPHA = color.a;
	ALPHA_SCISSOR_THRESHOLD = 0.38;
	// Leaves are lit by the shape of the crown, the same on both sides
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
