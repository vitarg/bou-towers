shader_type spatial;
render_mode cull_disabled, specular_disabled, ambient_light_disabled, fog_disabled;

uniform sampler2D grain : repeat_enable, filter_linear_mipmap;
uniform vec3 mist : source_color;

void vertex() {
	// Continue the same grain over the shoulders, the track and the cliff faces.
	UV = VERTEX.xz + VERTEX.y * vec2(0.31, -0.83);
	// Follow the far ridge, keeping the foreground and roads clear even when zooming.
	float depth = -(MODEL_MATRIX * vec4(VERTEX, 1.0)).z;
	COLOR.rgb = mix(COLOR.rgb, mist, 0.52 * smoothstep(4.0, 13.5, depth));
}

void fragment() {
	float patches = texture(grain, UV / 38.0).r - 0.5;
	float grit = texture(grain, UV.yx / 4.5).r - 0.5;
	// Opaque mesh: reserve alpha for smoother wood, leaves and water.
	float roughness = 1.0 - 0.76 * COLOR.a;
	ALBEDO = COLOR.rgb * (1.0 + roughness * (0.18 * patches + 0.41 * grit));
}

void light() {
	// The mesh already has directional shading baked into its vertex colors.
	DIFFUSE_LIGHT += mix(vec3(0.48, 0.53, 0.61), vec3(1.0), ATTENUATION);
}
