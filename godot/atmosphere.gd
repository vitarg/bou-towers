extends Node3D
## A single batched draw for scenery. Each billboard has its own phase, rate
## and size. Only the local clock changes after setup, so pausing freezes
## even the glints and firefly pulses without relying on engine-wide TIME.
const COUNT := [46, 58, 174, 76, 57, 78]
const GLINTS := 66
const MATERIAL_CODE := """
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, shadows_disabled, fog_disabled;

uniform float clock;
uniform int season;
varying vec4 tint;
varying float water;

void vertex() {
	float phase = INSTANCE_CUSTOM.x;
	float speed = INSTANCE_CUSTOM.y;
	float scale = INSTANCE_CUSTOM.z;
	water = INSTANCE_CUSTOM.w;
	float t = clock * (0.75 + speed * 0.5);
	float wave = phase * TAU + t;
	float age = fract(phase + t * 0.17);
	float fade = smoothstep(0.0, 0.18, age) * (1.0 - smoothstep(0.76, 1.0, age));

	vec2 coord = VERTEX.xy;
	if (water > 0.25 && water < 0.75) {
		// Droplets kicked up on the downstream side of the wheel.
		float arc = fract(phase + 1.7 * t);
		VERTEX = vec3(-0.49 * arc, (1.3 + scale) * arc * (1.0 - arc), 0.23 * arc);
		VERTEX += (INV_VIEW_MATRIX[0].xyz * coord.x + INV_VIEW_MATRIX[1].xyz * coord.y) *
			vec3(0.055 + scale * 0.05);
		tint = vec4(0.87, 1.0, 0.98, 1.0 - arc * arc);
	} else if (water > 0.5 && season == 4) {
		// Slow bands of reflected sky on still water.
		float shine = sin(PI * fract(t * 0.43 + phase));
		VERTEX = vec3(coord.x * (0.28 + scale * 0.45) + 0.11 * sin(wave), 0.0, coord.y * 0.108);
		tint = vec4(0.94, 1.0, 0.99, shine * shine * shine * 0.90);
	} else if (water > 0.5) {
		// Local +Z follows the river tangent. A short travel distance keeps
		// the tips between both banks even at the tightest bends.
		float flow = fract(t * 0.82 + phase);
		float shine = sin(flow * PI);
		VERTEX = vec3(coord.x * (0.16 + scale * 0.22), 0.0,
			coord.y * 0.083 + (flow - 0.5) * 0.64);
		tint = vec4(0.87, 1.0, 0.99, shine * shine * 0.78);
	} else {
		vec3 drift = vec3(0.0);
		if (season == 1 || season == 4) {
			// Fluttering leaves and petals descend in small arcs from the tree line.
			drift = vec3((age-0.5) * 1.9 + sin(wave*2.35) * 0.51,
				(1.0 - age) * 3.75, cos(wave*1.7) * 0.34);
			float tilt = wave * 2.4 + sin(wave) * 1.6;
			coord *= vec2(0.13 + 0.085 * sin(tilt), 0.32) * (0.77 + scale * 0.5);
			coord = mat2(vec2(cos(tilt),sin(tilt)), vec2(-sin(tilt),cos(tilt))) * coord;
			tint = vec4(mix(vec3(0.8,0.2,0.045), vec3(1.0,0.86,0.22), speed), fade * 0.98);
			if (season == 4) {
				coord *= vec2(0.76, 0.58);
				tint = vec4(1.0, 0.71 + speed * 0.26, 0.84, fade);
			}
		} else if (season == 2) {
			drift = vec3((age-0.5) * 2.8 + sin(wave*1.3) * 0.35,
				(1.0-age) * 6.1, age * 1.25);
			coord *= 0.052 + scale * 0.092;
			tint = vec4(1.0, 1.0, 1.0, fade * (0.60 + scale * 0.32));
		} else {
			// Pollen or pools of soft light over the meadows at dusk.
			drift = vec3(sin(wave*0.68)*0.78, 1.6 + scale + sin(wave*1.54)*0.63,
				cos(wave*0.82)*0.53);
			float glow = 0.5 + 0.5*sin(wave*2.28);
			if (season == 3) {
				coord *= 0.42 + scale * 0.32;
				tint = vec4(1.0, 0.93, 0.48, glow);
			} else {
				coord *= 0.075 + scale * 0.078;
				tint = vec4(1.0, 0.98, 0.68, glow * 0.86);
			}
		}
		VERTEX = drift + INV_VIEW_MATRIX[0].xyz * coord.x + INV_VIEW_MATRIX[1].xyz * coord.y;
	}
}

void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float alpha = 1.0 - smoothstep(0.35, 1.0, r);
	ALBEDO = tint.rgb;
	if (water > 0.75) {
		alpha = 1.0 - smoothstep(0.65, 1.0, abs(p.y) + abs(p.x));
	} else if (season == 1 || season == 4) {
		alpha = 1.0 - smoothstep(0.78, 1.0, abs(p.x) + 0.96 * pow(abs(p.y),1.4));
		if (p.x < 0.0) { ALBEDO *= 0.78; }
	} else if (season == 3) {
		float core = 1.0 - smoothstep(0.11, 0.24, r);
		alpha = core + 0.40 * (1.0 - core) * max(0.0,1.0-r) * max(0.0,1.0-r);
		ALBEDO = mix(vec3(1.0, 0.65, 0.12), tint.rgb, core);
	}
	ALPHA = alpha * tint.a;
}
"""

var _material := ShaderMaterial.new()
var _batch := MultiMeshInstance3D.new()
var _clock := 0.0
var _wheel: MeshInstance3D

func setup(index: int, map: Dictionary, terrain = null) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 99337 + index * 73
	_wheel = terrain.wheel if index == 5 and terrain != null else null
	var field := MultiMesh.new()
	field.transform_format = MultiMesh.TRANSFORM_3D
	field.use_custom_data = true
	field.mesh = QuadMesh.new()
	var water := GLINTS if index in [0,4,5] and terrain != null else 0
	field.instance_count = COUNT[index] + water + (26 if _wheel else 0)
	for i in field.instance_count:
		var pose := Transform3D.IDENTITY
		var ripple := i < water
		var spray: bool = i >= COUNT[index] + water
		if spray:
			pose.origin = _wheel.basis * Vector3(-0.62,0,rng.randf_range(-.46,.46))
			pose.origin += Vector3(_wheel.position.x,.07,_wheel.position.z)
		elif ripple and index == 4:
			var spot: Vector2 = terrain._lake_point(i % terrain.SHORE, sqrt(rng.randf()) * 0.81)
			pose.origin = Vector3(spot.x,0.008,spot.y)
		elif ripple:
			var z := lerpf(-8.1, 10.1, (i + rng.randf()) / water)
			var x: float = terrain._river_x(z)
			var tangent: float = (terrain._river_x(z + 0.1) - terrain._river_x(z - 0.1)) / 0.2
			pose.basis.z.x = tangent
			pose.origin = Vector3(x + terrain._half_width(z) * rng.randf_range(-0.55,0.55), 0.006, z)
		else:
			var p := Vector2.ZERO
			for attempt in 8:
				p = Vector2(rng.randf_range(-17.0,17.0), rng.randf_range(-8.2,12.0))
				if index != 2 and p.distance_squared_to(map.village) < 14.0: continue
				if index == 1 and absf(p.x) < 12.5 and absf(p.y) < 6.4: continue
				if index != 2 and attempt < 2 and absf(p.x) < 10 and absf(p.y) < 5: continue
				break
			pose.origin = Vector3(p.x,0.0,p.y)
		field.set_instance_transform(i,pose)
		field.set_instance_custom_data(i,Color(rng.randf(),rng.randf(),rng.randf(),.5 if spray else float(ripple)))

	if _batch.get_parent() == null:
		add_child(_batch)
		var shader := Shader.new()
		shader.code = MATERIAL_CODE
		_material.shader = shader
		_batch.material_override = _material
		_batch.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_batch.extra_cull_margin = 7.0
	_clock = 0.0
	_material.set_shader_parameter("clock",_clock)
	_material.set_shader_parameter("season",index)
	_batch.multimesh = field

func set_paused(value: bool) -> void:
	set_process(not value)

func _process(delta: float) -> void:
	_clock += delta
	if _wheel: _wheel.rotation.z = -_clock * .64
	_material.set_shader_parameter("clock",_clock)
