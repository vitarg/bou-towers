shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;

uniform vec4 tint[16] : source_color;
uniform vec2 metallic_roughness[16];

void fragment() {
	// All vertices of a triangle carry the same material index.
	int slot = int(UV2.x + 0.5);
	ALBEDO = tint[slot].rgb * COLOR.rgb;
	METALLIC = metallic_roughness[slot].x;
	ROUGHNESS = metallic_roughness[slot].y;
}
