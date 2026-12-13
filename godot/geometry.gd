extends RefCounted
## Geometry shared by stonework, figures and their equipment.
var points := PackedVector3Array()
var normals := PackedVector3Array()
var colors := PackedColorArray()
var uv := PackedVector2Array()
var indices := PackedInt32Array()
var frame := Transform3D.IDENTITY

func surface(mesh: ArrayMesh, mat: Material) -> void:
    var channels := []
    channels.resize(Mesh.ARRAY_MAX)
    channels[Mesh.ARRAY_VERTEX] = points
    channels[Mesh.ARRAY_NORMAL] = normals
    channels[Mesh.ARRAY_COLOR] = colors
    channels[Mesh.ARRAY_TEX_UV] = uv
    channels[Mesh.ARRAY_INDEX] = indices
    mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, channels)
    mesh.surface_set_material(mesh.get_surface_count() - 1, mat)

func vertex(p: Vector3, n: Vector3, c: Color, u: float, v: float) -> void:
    points.append(frame * p)
    normals.append((frame.basis * n).normalized())
    colors.append(c)
    uv.append(Vector2(u, v))

func face(a: Vector3, b: Vector3, c: Vector3, d: Vector3, paint: Color, tile := 1.0, base := 1.0) -> void:
    var i := points.size()
    var normal := (c - a).cross(b - a).normalized()
    var foot := paint.darkened(1.0 - base)
    vertex(a, normal, foot, 0, tile)
    vertex(b, normal, paint, 0, 0)
    vertex(c, normal, paint, 1, 0)
    vertex(d, normal, foot, 1, tile)
    indices.append_array([i, i+1, i+2, i, i+2, i+3])

func lid(ring: PackedVector3Array, normal: Vector3, color: Color, top: bool) -> void:
    var start := points.size()
    for p in ring:
        vertex(p, normal, color, 0, 0)
    for k in range(1, ring.size()-1):
        if top:
            indices.append_array([start, start+k+1, start+k])
        else:
            indices.append_array([start, start+k, start+k+1])

func link(color: Color, a: Vector3, b: Vector3, bottom: float, top: float, sides := 6) -> void:
    var parent := frame
    frame = parent * Transform3D(Basis(Quaternion(Vector3.UP, a.direction_to(b))), (a + b) * .5)
    part(0, 0, 0, 2 * bottom, a.distance_to(b), 2 * bottom, color, top / bottom, sides)
    frame = parent

# The center, width, height, depth and taper define an upright prism.
# Rotate about X for leaning body parts, about Z for trim.
func part(x: float, y: float, z: float, w: float, h: float, d: float,
        paint: Color, taper := 1.0, sides := 4, pitch := 0.0, roll := 0.0,
        tiles := 1.0, base := 1.0) -> void:
    var low := PackedVector3Array()
    var high := PackedVector3Array()
    var center := Vector3(x, y, z)
    var basis := Basis(Vector3.RIGHT, pitch) * Basis(Vector3.BACK, roll)
    var half := basis.y * (h * 0.5)
    var scale := 0.5 / cos(PI / sides)
    for j in sides:
        var a := TAU * (j - 0.5) / sides
        var delta := basis * Vector3(w*sin(a)*scale, 0, d*cos(a)*scale)
        low.append(center + delta - half)
        high.append(center + delta*taper + half)
    for j in sides:
        var k := (j + 1) % sides
        face(low[j], high[j], high[k], low[k], paint, tiles, base)
    lid(high, basis.y, paint, true)
    lid(low, -basis.y, paint.darkened(0.13), false)
