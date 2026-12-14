shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

// Three rows per joint. Every vertex belongs to exactly one rigid part.
uniform vec4 rows[48];

void vertex() {
	int i = int(UV.x) * 3;
	vec4 p = vec4(VERTEX, 1.0);
	VERTEX = vec3(dot(rows[i], p), dot(rows[i+1], p), dot(rows[i+2], p));
	NORMAL = normalize(vec3(dot(rows[i].xyz, NORMAL), dot(rows[i+1].xyz, NORMAL), dot(rows[i+2].xyz, NORMAL)));
}

void fragment() {
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 0.88;
}
