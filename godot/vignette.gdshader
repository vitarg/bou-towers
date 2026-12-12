shader_type canvas_item;
render_mode unshaded;
void fragment() {
	vec2 v = abs(UV * 2.0 - 1.0);
	float edge = smoothstep(.44, 1.35, length(v * vec2(.93, 1.05)));
	COLOR = vec4(.016, .074, .1, edge * edge * .66);
}
