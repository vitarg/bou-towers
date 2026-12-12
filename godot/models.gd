extends RefCounted

func block(size:Vector3, tint:String):
	var node=MeshInstance3D.new()
	node.mesh=BoxMesh.new()
	node.mesh.size=size
	node.material_override=StandardMaterial3D.new()
	node.material_override.albedo_color=Color(tint)
	node.position.y=size.y*.5
	var parent=Node3D.new()
	parent.add_child(node)
	return parent

func pad():
	return block(Vector3(1.9,.13,1.9),"fff2bd")

func tower(kind:int, level:int):
	return block(Vector3(1.4,1.6+level*.45,1.4),["166668","a3442e","d6a033"][kind])

func unit(kind:int):
	return block(Vector3(.5,1.0,.48),["8d3825","dedada","45365b","653c27","ed9610"][kind])
