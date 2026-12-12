extends Node3D

func box(at:Vector3, size:Vector3, color:String):
	var m=MeshInstance3D.new()
	m.mesh=BoxMesh.new()
	m.mesh.size=size
	m.material_override=StandardMaterial3D.new()
	m.material_override.albedo_color=Color(color)
	m.position=at
	add_child(m)
	return m

func setup(_index:int,map:Dictionary):
	box(Vector3(0,-.52,0),Vector3(62,1,38),"759656")
	for path in map.paths:
		for i in range(1,path.size()):
			var p=path[i-1].lerp(path[i],0.5)
			var m=box(Vector3(p.x,-.012,p.y),Vector3(1.62,.05,.7),"d7ac73")
			m.rotation.y=-path[i-1].direction_to(path[i]).angle()-PI*.5
	var rng=RandomNumberGenerator.new()
	rng.seed=1804
	for i in 45:
		var s=rng.randf_range(1.0,4.0)
		var m=box(Vector3(rng.randf_range(-20,20),0,rng.randf_range(-13,-9)),Vector3(s,s*1.9,s),"7d857f")
		m.rotation=Vector3(-.2,rng.randf(),.4)
	for i in 12:
		var x=map.village.x+rng.randf_range(-1,1)
		var z=map.village.y+rng.randf_range(-1,1)
		var h=rng.randf_range(.8,2.1)
		box(Vector3(x,h*.5,z),Vector3(.85,h,.92),"d2bd8c")
		box(Vector3(x,h,z),Vector3(1,.2,1),"914b37")
