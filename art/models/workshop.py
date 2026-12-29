"""Blender 5.3 authoring helpers. Dimensions and pivots are in game units (+Y up)."""
from math import sin, cos, pi, tau
from pathlib import Path
import bpy
from mathutils import Vector, Matrix, Euler

_parts = {}
_basis = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))


def _paint(color, light):
    while isinstance(color, tuple):
        color, gain = color
        light *= gain
    if isinstance(color, str):
        color = int(color.lstrip('#'), 16)
    def channel(i):
        c = ((color >> i) & 255) / 255
        return min(1., light * (c/12.92 if c <= .04045 else ((c+.055)/1.055)**2.4))
    return channel(16), channel(8), channel(0), 1.


def _rotation(tilt):
    if tilt is None:
        return Matrix.Identity(3)
    if isinstance(tilt, Matrix):
        return tilt.to_3x3()
    return Euler(tilt, 'XYZ').to_matrix()


class Part:
    """One editable mesh shared by any number of posed instances."""
    def __init__(self, name):
        if name in _parts:
            raise ValueError(f'Duplicate part {name}')
        _parts[name] = self
        self.name = name
        self.vertices, self.faces, self.colors = [], [], []
        self._indices = {}
        self.uv, self.normals, self.instances = [], [], []

    def place(self, at, group=None, tilt=None, scale=None):
        self.instances.append((at, group, tilt, scale))
        return self

    def _index(self, point):
        point = tuple(point)
        if point not in self._indices:
            self._indices[point] = len(self.vertices)
            self.vertices.append(point)
        return self._indices[point]

    def _polygon(self, color, points, gains):
        indices = []
        for point, gain in zip(points, gains):
            i = self._index(point)
            if i not in indices:
                indices.append(i)
                self.colors.append(_paint(color, gain))
        if len(indices) < 3:
            if indices:
                del self.colors[-len(indices):]
            return
        self.faces.append(indices)

    def face(self, color, *points):
        self._polygon(color, points, [1.] * len(points))

    tri = quad = face

    def _loft(self, color, at, sections, rotation):
        origin = Vector(at)
        rings = [[origin + rotation @ Vector(p) for p in ring] for ring in sections]
        n = len(rings[0])
        self._polygon(color, reversed(rings[0]), [.8]*n)
        for k, (bottom, top) in enumerate(zip(rings, rings[1:])):
            lo = .82 + .31*k/(len(rings)-1)
            hi = .82 + .31*(k+1)/(len(rings)-1)
            for i in range(n):
                j = (i+1) % n
                self._polygon(color, [bottom[i],bottom[j],top[j],top[i]], [lo,lo,hi,hi])
        self._polygon(color, rings[-1], [1.13]*n)

    def box(self, color, at, size, tilt=None, bevel=0):
        w,h,d = (x*.5 for x in size)
        b = min(bevel, w*.95, h*.95, d*.95)
        def ring(y, cut):
            x,z = w-cut,d-cut
            r = b-cut
            if not b:
                return [(-x,y,-z),(-x,y,z),(x,y,z),(x,y,-z)]
            return [(-x,y,-z+r),(-x,y,z-r),(-x+r,y,z),(x-r,y,z),
                    (x,y,z-r),(x,y,-z+r),(x-r,y,-z),(-x+r,y,-z)]
        sections = [ring(-h,b),ring(-h+b,0),ring(h-b,0),ring(h,b)] if b else [ring(-h,0),ring(h,0)]
        self._loft(color, at, sections, _rotation(tilt))

    def profile(self, color, at, rows, n=10, tilt=None):
        sections = []
        for y,rx,rz,*shift in rows:
            z,x = (shift+[0,0])[:2]
            sections.append([(x+rx*sin(tau*i/n),y,z+rz*cos(tau*i/n)) for i in range(n)])
        self._loft(color, at, sections, _rotation(tilt))

    def taper(self, color, at, bottom, top, height, depth=1, n=8, tilt=None):
        self.profile(color, at, [(-height/2,bottom,bottom*depth),(height/2,top,top*depth)], n, tilt)

    def oval(self, color, at, radii, tilt=None, n=8, rings=5):
        w,h,d = radii
        rows = [(-h,0,0)]
        for k in range(1,rings):
            a = pi*k/rings
            rows.append((-h*cos(a), w*sin(a), d*sin(a)))
        self.profile(color, at, rows+[(h,0,0)], n, tilt)

    def link(self, color, a, b, r, s=None, n=8):
        v = Vector(b)-Vector(a)
        if v.length < 1e-8:
            raise ValueError(f'Zero length link in {self.name}')
        rot = Vector((0,1,0)).rotation_difference(v).to_matrix()
        self.taper(color, (Vector(a)+Vector(b))*.5, r, r if s is None else s, v.length, 1, n, rot)

    def mesh(self, material):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata([_basis @ Vector(x) for x in self.vertices], [], self.faces)
        mesh.update()
        if not len(mesh.loops) or len(self.colors) != len(mesh.loops):
            raise ValueError(f'Invalid mesh {self.name}')
        colors = mesh.color_attributes.new(name='Paint', type='FLOAT_COLOR', domain='CORNER')
        colors.data.foreach_set("color", [v for c in self.colors for v in c])
        if self.uv:
            if len(self.uv) != len(mesh.loops):
                raise ValueError(f'{self.name} needs {len(mesh.loops)} UVs, got {len(self.uv)}')
            layer = mesh.uv_layers.new(name='Atlas')
            layer.uv.foreach_set("vector", [v for u,t in self.uv for v in (u,1-t)])
        if self.normals:
            mesh.normals_split_custom_set([_basis @ Vector(n) for n in self.normals])
        mesh.materials.append(material)
        return mesh


def save(script):
    """Export a bind-space GLB, then save an editable, assembled Blender scene."""
    path = Path(script).resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    bpy.context.preferences.filepaths.save_version = 0
    material = bpy.data.materials.new('Paint')
    material.use_nodes = True
    nodes = material.node_tree.nodes
    color = nodes.new('ShaderNodeVertexColor')
    color.layer_name = 'Paint'
    color.location = (-530, 240)
    shader = nodes['Principled BSDF']
    shader.inputs['Roughness'].default_value = .82
    material.node_tree.links.new(color.outputs['Color'], shader.inputs['Base Color'])
    pieces = []
    for part in _parts.values():
        obj = bpy.data.objects.new(part.name, part.mesh(material))
        scene.collection.objects.link(obj)
        pieces.append((part,obj))
    bpy.ops.export_scene.gltf(filepath=str(path.with_suffix('.glb')), export_format='GLB',
                              export_animations=False, export_vertex_color='ACTIVE',
                              export_all_vertex_colors=False, export_yup=True)
    for i,(part,obj) in enumerate(pieces):
        scene.collection.objects.unlink(obj)
        for j,(at,group,tilt,scale) in enumerate(part.instances or [((i%8*2,0,i//8*2),None,None,None)]):
            group = group or path.stem
            if group not in bpy.data.collections:
                scene.collection.children.link(bpy.data.collections.new(group))
            copy = obj.copy() if j else obj
            bpy.data.collections[group].objects.link(copy)
            orientation = _rotation(tilt) @ Matrix.Diagonal(Vector(scale or (1,1,1)))
            copy.matrix_world = (_basis @ orientation @ _basis.transposed()).to_4x4()
            copy.location = _basis @ Vector(at)
    bpy.context.view_layer.update()
    corners = [o.matrix_world @ Vector(corner) for o in scene.objects for corner in o.bound_box]
    center = Vector([(min(v[i] for v in corners)+max(v[i] for v in corners))*.5 for i in range(3)])
    radius = max((v-center).length for v in corners)
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == 'VIEW_3D':
                view = area.spaces.active
                view.shading.color_type = 'VERTEX'
                view.overlay.show_overlays = False
                view.region_3d.view_distance = radius*2
                view.region_3d.view_location = center
                view.region_3d.view_rotation = Euler((1.26,0,.49)).to_quaternion()
                view.region_3d.view_perspective = 'ORTHO'
    bpy.ops.wm.save_as_mainfile(filepath=str(path.with_suffix('.blend')), compress=True)
    print(path.stem, len(pieces), 'meshes,', sum(len(o.data.loop_triangles) for _,o in pieces), 'triangles')
