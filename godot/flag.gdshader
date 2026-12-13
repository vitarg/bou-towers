shader_type spatial;
render_mode cull_disabled, specular_disabled;
uniform float clock;

void vertex() {
	// Wind travels from the fixed seam to the forked tips of the pennant.
	float u = -VERTEX.x;
	float phase = 7.0*u - 4.1*clock;
	float wind = .19*sin(2.6*clock) + .13*sin(phase);
	VERTEX.z += u * wind;
	VERTEX.y += .045*u*sin(2.7*clock + 2.0*u);
	NORMAL = normalize(vec3(wind + .91*u*cos(phase), .21*u, 1.0));
}

void fragment() {
	ALBEDO = COLOR.rgb;
}
