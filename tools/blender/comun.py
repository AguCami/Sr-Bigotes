"""Utilidades compartidas por los scripts de Blender de Sr. Bigotes.

Se corren con Blender como módulo de Python (pip install bpy) o con
`blender -b -P script.py`. Todo se modela en metros-escena del visor:
las letras miden ~0,15 de alto y el cordón se modela con radio 1
(el visor lo escala al grosor real).
"""
import math
import bpy
import bmesh
from mathutils import Matrix, Vector


def limpiar():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def evaluar(obj, nombre):
    """Aplica todos los modificadores y devuelve un objeto de malla nuevo."""
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(dg), depsgraph=dg)
    if obj.name in bpy.context.scene.collection.objects:
        bpy.data.objects.remove(obj, do_unlink=True)
    viejo = bpy.data.meshes.get(nombre)
    if viejo is not None and viejo is not me and viejo.users == 0:
        bpy.data.meshes.remove(viejo)
    me.name = nombre
    nuevo = bpy.data.objects.new(nombre, me)
    nuevo.name = nombre
    bpy.context.scene.collection.objects.link(nuevo)
    return nuevo


def vincular(obj):
    bpy.context.scene.collection.objects.link(obj)
    return obj


def mod(obj, tipo, **kw):
    m = obj.modifiers.new(tipo.lower(), tipo)
    for k, v in kw.items():
        setattr(m, k, v)
    return m


def suave(obj):
    for p in obj.data.polygons:
        p.use_smooth = True


def transformar(obj, mat):
    obj.data.transform(mat)
    obj.data.update()


def caja(obj):
    vs = [v.co for v in obj.data.vertices]
    mn = Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs)))
    mx = Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs)))
    return mn, mx


def centrar(obj):
    mn, mx = caja(obj)
    transformar(obj, Matrix.Translation(-(mn + mx) / 2))


def limpiar_restos(obj, minimo=40):
    """Borra vértices sueltos y pedacitos que deja el remallado."""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    sueltos = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=sueltos, context="VERTS")
    vistos, islas = set(), []
    for v in bm.verts:
        if v in vistos:
            continue
        isla, pila = [], [v]
        vistos.add(v)
        while pila:
            x = pila.pop()
            isla.append(x)
            for e in x.link_edges:
                y = e.other_vert(x)
                if y not in vistos:
                    vistos.add(y)
                    pila.append(y)
        islas.append(isla)
    chicas = [v for isla in islas if len(isla) < minimo for v in isla]
    if chicas:
        bmesh.ops.delete(bm, geom=chicas, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()


def inflar(obj, voxel, suavizado=8, factor=0.6, empuje=0.0, caras=None):
    """Remallado por vóxeles + suavizado: convierte cualquier forma en un
    volumen 'inflado' tipo globo, como las letras y cuentas de acrílico."""
    mod(obj, "REMESH", mode="VOXEL", voxel_size=voxel, adaptivity=0.0)
    if suavizado:
        mod(obj, "LAPLACIANSMOOTH", iterations=suavizado, lambda_factor=factor, use_volume_preserve=True)
    if empuje:
        mod(obj, "DISPLACE", strength=empuje, mid_level=0.0)
    o = evaluar(obj, obj.name)
    limpiar_restos(o)
    if caras and len(o.data.polygons) > caras:
        mod(o, "DECIMATE", ratio=caras / len(o.data.polygons))
        o = evaluar(o, o.name)
    suave(o)
    return o


def curva(nombre, puntos, radio, ciclica=False, resol=10, perfil=None):
    """Tubo a lo largo de una polilínea 3D (lista de Vector)."""
    cu = bpy.data.curves.new(nombre, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radio
    cu.bevel_resolution = resol
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(puntos) - 1)
    for p, v in zip(sp.points, puntos):
        p.co = (v.x, v.y, v.z, 1)
    sp.use_cyclic_u = ciclica
    ob = vincular(bpy.data.objects.new(nombre, cu))
    if perfil:
        ob.scale = (1, 1, 1)
    return ob


def exportar_glb(objetos, ruta):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objetos:
        o.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=ruta, export_format="GLB", use_selection=True, export_yup=True,
        export_apply=True, export_materials="NONE", export_normals=True,
        export_texcoords=False,
    )


def render_prueba(ruta, objetos, ancho=900, alto=420, dist=1.0, objetivo=(0, 0, 0), colores=None, muestras=24):
    """Render rápido con Cycles (CPU) para revisar las formas."""
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.samples = muestras
    sc.cycles.device = "CPU"
    sc.render.resolution_x, sc.render.resolution_y = ancho, alto
    sc.render.filepath = ruta
    w = bpy.data.worlds.new("w")
    w.use_nodes = True
    w.node_tree.nodes["Background"].inputs[0].default_value = (1, 0.97, 0.88, 1)
    w.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sc.world = w
    for i, o in enumerate(objetos):
        m = bpy.data.materials.new("m%d" % i)
        m.use_nodes = True
        b = m.node_tree.nodes["Principled BSDF"]
        c = (colores or [(0.93, 0.23, 0.55)])[i % len(colores or [1])]
        b.inputs["Base Color"].default_value = (*c, 1)
        b.inputs["Roughness"].default_value = 0.18
        b.inputs["Coat Weight"].default_value = 1.0
        o.data.materials.clear()
        o.data.materials.append(m)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    vincular(cam)
    cam.data.lens = 85
    t = Vector(objetivo)
    cam.location = t + Vector((0, -dist, dist * 0.35))
    cam.rotation_euler = (t - cam.location).to_track_quat("-Z", "Y").to_euler()
    sc.camera = cam
    sol = bpy.data.objects.new("sol", bpy.data.lights.new("sol", "SUN"))
    sol.data.energy = 3.5
    sol.rotation_euler = (math.radians(50), math.radians(10), math.radians(30))
    vincular(sol)
    bpy.ops.render.render(write_still=True)
