"""Modelos 3D de Sr. Bigotes, hechos en Blender.

Genera:
  assets/modelos/letras.glb   letras burbuja A–Z, Ñ y 0–9 (malla "L_<código>")
  assets/modelos/piezas.glb   cuentas, cuentas especiales, dijes y nudo
  assets/texturas/*.png       relieve horneado del paracord y del hilo encerado

Uso (Blender como módulo de Python):
  pip install bpy fonttools pillow scipy
  python tools/blender/modelos.py --fuente fredoka-700.ttf [--prueba render.png]

Convenciones (unidades del visor): el eje X es el del cordón, Z es arriba y
-Y es el frente. El exportador glTF lo pasa a Y arriba / +Z frente.
Las piezas se exportan sin materiales: el visor las pinta con los colores
de js/stock.js, así un color nuevo no necesita volver a Blender.
"""
import argparse
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402
from comun import (  # noqa: E402
    caja, centrar, evaluar, exportar_glb, inflar, limpiar, mod, render_prueba, suave, transformar, vincular,
)

RAIZ = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
TAU = math.tau
LETRAS = "ABCDEFGHIJKLMNÑOPQRSTUVWXYZ0123456789"


# ---------------------------------------------------------------- primitivas
class Malla:
    """Acumula primitivas en un solo bmesh (las superpuestas se funden al
    remallar por vóxeles)."""

    def __init__(self):
        self.bm = bmesh.new()

    def esfera(self, c, r, esc=(1, 1, 1), seg=32):
        m = Matrix.Translation(c) @ Matrix.Diagonal((*esc, 1))
        bmesh.ops.create_uvsphere(self.bm, u_segments=seg, v_segments=seg // 2, radius=r, matrix=m)
        return self

    def poligono(self, pts, grosor, y=0.0):
        """Polígono 2D (x, z) extruido en Y."""
        vs = [self.bm.verts.new((x, y - grosor / 2, z)) for x, z in pts]
        f = self.bm.faces.new(vs)
        r = bmesh.ops.extrude_face_region(self.bm, geom=[f])
        nuevos = [e for e in r["geom"] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(self.bm, vec=(0, grosor, 0), verts=nuevos)
        return self

    def elipse(self, c, rx, rz, grosor, y=0.0, n=40):
        return self.poligono([(c[0] + rx * math.cos(a), c[1] + rz * math.sin(a)) for a in (TAU * i / n for i in range(n))], grosor, y)

    def objeto(self, nombre):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(nombre)
        self.bm.to_mesh(me)
        self.bm.free()
        return vincular(bpy.data.objects.new(nombre, me))


def tubo(nombre, pts, radio, resol=6, ciclica=False):
    cu = bpy.data.curves.new(nombre, "CURVE")
    cu.dimensions = "3D"
    cu.bevel_depth = radio
    cu.bevel_resolution = resol
    cu.use_fill_caps = True
    sp = cu.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for p, v in zip(sp.points, pts):
        p.co = (*v, 1)
    sp.use_cyclic_u = ciclica
    return evaluar(vincular(bpy.data.objects.new(nombre, cu)), nombre)


def torno(nombre, perfil, pasos=48):
    """Revoluciona un perfil (r, x) alrededor del eje X."""
    bm = bmesh.new()
    n = len(perfil)
    anillos = []
    for i in range(pasos):
        a = TAU * i / pasos
        anillos.append([bm.verts.new((x, r * math.cos(a), r * math.sin(a))) for r, x in perfil])
    for i in range(pasos):
        A, B = anillos[i], anillos[(i + 1) % pasos]
        for j in range(n - 1):
            bm.faces.new((A[j], A[j + 1], B[j + 1], B[j]))
        bm.faces.new((A[-1], A[0], B[0], B[-1]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = vincular(bpy.data.objects.new(nombre, me))
    suave(o)
    return o


def renombrar(o, nombre):
    o.name = nombre
    o.data.name = nombre
    return o


def mover(o, v):
    transformar(o, Matrix.Translation(Vector(v)))
    return o


# ---------------------------------------------------------------- formas 2D
def corazon2d(ancho, n=64):
    pts = []
    for i in range(n):
        t = TAU * i / n
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((x, z))
    s = ancho / 32
    zc = (max(p[1] for p in pts) + min(p[1] for p in pts)) / 2
    return [(x * s, (z - zc) * s) for x, z in pts]


def estrella2d(r1, r2, puntas=5):
    pts = []
    for i in range(puntas * 2):
        a = math.pi / 2 + math.pi * i / puntas
        r = r1 if i % 2 == 0 else r2
        pts.append((r * math.cos(a), r * math.sin(a)))
    return pts


# ---------------------------------------------------------------- letras
# Letras "globo": se dibuja la letra plana y cada punto se infla según su
# distancia al borde (como se infla un globo). Así los trazos quedan redondos
# y gorditos pero los agujeros de la A, B, P, R… siguen abiertos.
RES_LETRA = 220      # alto del glifo en píxeles al rasterizar
GROSOR_LETRA = 0.21  # medio espesor máximo, en altos de letra
ENGORDE = 0.075      # cuánto se engorda el trazo de la fuente (las letras reales son más gruesas)
ACHIQUE_AGUJERO = 0.022  # cuánto se achican los agujeros de las letras


def mascara_letra(fuente, ch):
    import numpy as np
    from PIL import Image, ImageDraw, ImageFont
    f = ImageFont.truetype(fuente, int(RES_LETRA * 1.35))
    im = Image.new("L", (RES_LETRA * 3, RES_LETRA * 3), 0)
    ImageDraw.Draw(im).text((RES_LETRA * 0.6, RES_LETRA * 0.4), ch, font=f, fill=255)
    m = np.array(im) > 127
    from scipy.ndimage import distance_transform_edt
    from scipy.ndimage import binary_closing, binary_fill_holes
    # agujeros y huecos de la letra (el ojo de la P, los brazos de la E, la S…):
    # se achican poco, así la letra se sigue leyendo aunque el trazo engorde
    r = int(0.11 * RES_LETRA)
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    pad = r + 2
    mp = np.pad(m, pad)
    cerrada = binary_closing(mp, structure=(xx * xx + yy * yy) <= r * r)[pad:-pad, pad:-pad]
    agujeros = (binary_fill_holes(m) | cerrada) & ~m
    agujeros = distance_transform_edt(agujeros) > ACHIQUE_AGUJERO * RES_LETRA
    # fuera los rinconcitos (dejarían muescas en la M, la N, la K…)
    from scipy.ndimage import label
    etiquetas, n = label(agujeros)
    tam = np.bincount(etiquetas.ravel())
    agujeros = np.isin(etiquetas, [i for i in range(1, n + 1) if tam[i] > 0.006 * RES_LETRA ** 2])
    m = (distance_transform_edt(~m) <= ENGORDE * RES_LETRA) & ~agujeros
    ys, xs = np.nonzero(m)
    m = m[max(0, ys.min() - 6):ys.max() + 7, max(0, xs.min() - 6):xs.max() + 7]
    return m


def malla_globo(nombre, m, alto_px, r0):
    """Superficie de alturas a dos caras sobre la máscara m (True = letra)."""
    import numpy as np
    from scipy.ndimage import distance_transform_edt, gaussian_filter
    d = distance_transform_edt(m)
    t = np.clip(d / r0, 0, 1)
    z = GROSOR_LETRA * alto_px * np.sqrt(1 - (1 - t) ** 2)
    z = gaussian_filter(z, 1.2) * m
    paso = 2
    H, W = m.shape
    bm = bmesh.new()
    k = 1.0 / alto_px
    dentro = lambda y, x: 0 <= y < H and 0 <= x < W and m[y, x]
    borde = {}
    for y in range(0, H, paso):
        for x in range(0, W, paso):
            if m[y, x] and not all(dentro(y + dy, x + dx) for dy, dx in ((paso, 0), (-paso, 0), (0, paso), (0, -paso),
                                                                           (paso, paso), (-paso, -paso), (paso, -paso), (-paso, paso))):
                borde[(y, x)] = bm.verts.new(((x - W / 2) * k, 0, (H - y) * k))
    borde_v = set(borde.values())
    for lado in (1, -1):
        idx = dict(borde)  # el borde es compartido: la piel queda cerrada
        for y in range(0, H, paso):
            for x in range(0, W, paso):
                if m[y, x] and (y, x) not in borde:
                    idx[(y, x)] = bm.verts.new(((x - W / 2) * k, -lado * z[y, x] * k, (H - y) * k))
        for (y, x), v in idx.items():
            q = [idx.get(c) for c in ((y, x), (y, x + paso), (y + paso, x + paso), (y + paso, x))]
            if all(q) and not (lado < 0 and all(v in borde_v for v in q)):
                bm.faces.new(q if lado > 0 else q[::-1])
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    return vincular(bpy.data.objects.new(nombre, me))


def letras(fuente, alto=0.148, caras=2600):
    from scipy.ndimage import distance_transform_edt
    # medio ancho de trazo de la fuente (de la "I"): fija lo redondo del perfil
    mi = mascara_letra(fuente, "I")
    r0 = distance_transform_edt(mi).max() * 1.05
    objs, escala = [], None
    for ch in LETRAS:
        m = mascara_letra(fuente, ch)
        o = malla_globo("t", m, RES_LETRA, r0)
        # el remallado cierra la costura del borde y deja una sola piel lisa
        o = inflar(o, 0.012, 10, 0.7, caras=caras)
        if escala is None:  # la "A" fija la escala de todas
            mn, mx = caja(o)
            escala = alto / (mx.z - mn.z)
        transformar(o, Matrix.Scale(escala, 4))
        mn, mx = caja(o)
        mover(o, (-(mn.x + mx.x) / 2, -(mn.y + mx.y) / 2, -(alto / 2) - mn.z))
        objs.append(renombrar(o, "L_%d" % ord(ch)))
    return objs


# ---------------------------------------------------------------- cuentas
# Partes: "<tipo>" se pinta con el color de la cuenta y "<tipo>_c2" con color2.
def sobre_esfera(r, esc_y=1.0):
    def f(x, z, afuera=0.0):
        k = max(0.0, 1 - (x * x + z * z) / r ** 2)
        return Vector((x, -(r * esc_y * math.sqrt(k) + afuera), z))
    return f


def linea_esfera(nombre, puntos, r, grosor):
    """Tubo que recorre la superficie de una esfera de radio r."""
    return tubo(nombre, [tuple(Vector(p).normalized() * r) for p in puntos], grosor, 3)


def unir(objs, nombre):
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    suave(o)
    return renombrar(o, nombre)


def cuentas():
    out = []
    # pony: tubito con bordes redondeados (perfil r, x)
    L, o_, h, c = 0.07, 0.05, 0.019, 0.016
    perfil = [(h, -L / 2)]
    for i in range(7):
        a = -math.pi / 2 + (i / 6) * (math.pi / 2)
        perfil.append((o_ - c + math.cos(a) * c, -L / 2 + c + math.sin(a) * c))
    for i in range(1, 6):
        x = -L / 2 + c + (i / 6) * (L - 2 * c)
        perfil.append((o_ + 0.004 * math.cos((x / L) * math.pi), x))
    for i in range(7):
        a = (i / 6) * (math.pi / 2)
        perfil.append((o_ - c + math.cos(a) * c, L / 2 - c + math.sin(a) * c))
    perfil.append((h, L / 2))
    for i in range(1, 6):
        a = math.pi * i / 6
        perfil.append((h - 0.003 * math.sin(a), L / 2 - (i / 6) * L))
    out.append(renombrar(torno("pony", perfil), "pony"))

    def bolita(nombre, r, agujero, esc_x=1.0):
        perfil = []
        a0 = math.asin(agujero / r)
        for i in range(25):
            a = a0 + (math.pi - 2 * a0) * i / 24
            perfil.append((r * math.sin(a), -r * math.cos(a) * esc_x))
        perfil.append((agujero * 0.92, r * math.cos(a0) * esc_x * 0.6))
        perfil.append((agujero * 0.92, -r * math.cos(a0) * esc_x * 0.6))
        return renombrar(torno(nombre, perfil), nombre)

    out.append(bolita("redonda", 0.048, 0.015, 0.94))
    out.append(bolita("perla", 0.04, 0.007))

    # corazón de dos colores (fotos: corazón de color con otro corazón al frente)
    base = inflar(Malla().poligono(corazon2d(0.128), 0.05).objeto("corazon"), 0.003, 14, 0.7, caras=3000)
    centrar(base)
    out.append(base)
    mn, _ = caja(base)
    chico = inflar(Malla().poligono(corazon2d(0.09), 0.026).objeto("corazon_c2"), 0.0024, 10, 0.7, caras=2000)
    centrar(chico)
    mover(chico, (0, mn.y + 0.016, -0.003))
    out.append(chico)

    # margarita
    m = Malla()
    for i in range(6):
        a = TAU * i / 6 + math.pi / 2
        m.elipse((0.033 * math.cos(a), 0.033 * math.sin(a)), 0.024, 0.024, 0.03)
    m.elipse((0, 0), 0.03, 0.03, 0.03)
    flor = inflar(m.objeto("flor"), 0.0028, 10, 0.7, caras=3000)
    centrar(flor)
    out.append(flor)
    mn, _ = caja(flor)
    centro = Malla().esfera((0, mn.y + 0.012, 0), 0.021, (1, 0.62, 1)).objeto("flor_c2")
    suave(centro)
    out.append(centro)

    # carita feliz
    cara = Malla().esfera((0, 0, 0), 0.05, (1, 0.74, 1), seg=48).objeto("carita")
    suave(cara)
    out.append(cara)
    sc = sobre_esfera(0.05, 0.74)
    r = Malla()
    for x in (-0.016, 0.016):
        r.esfera(sc(x, 0.012, -0.001), 0.0068, (0.8, 0.5, 1.25), seg=16)
    ojos = r.objeto("ojos")
    boca = tubo("boca", [tuple(sc(0.02 * math.cos(a), 0.003 + 0.02 * math.sin(a), -0.0006))
                         for a in (math.radians(200 + 140 * i / 16) for i in range(17))], 0.0036, 3)
    out.append(unir([ojos, boca], "carita_c2"))

    # estrella
    est = inflar(Malla().poligono(estrella2d(0.064, 0.031), 0.05).objeto("estrella"), 0.0028, 14, 0.7, caras=2400)
    centrar(est)
    out.append(est)

    # pelotas: béisbol (costura punteada), tenis (línea curva), básquet (líneas)
    R = 0.048
    def costura_pts(n=120):
        pts = []
        for i in range(n + 1):
            t = TAU * i / n
            pts.append((math.cos(t) + 0.45 * math.cos(3 * t), math.sin(t) - 0.45 * math.sin(3 * t), 1.05 * math.sin(2 * t)))
        return pts
    for nombre in ("pelota", "tenis", "basquet"):
        o = Malla().esfera((0, 0, 0), R, seg=48).objeto(nombre)
        suave(o)
        out.append(o)
    cost = Malla()
    for p in costura_pts(44)[:-1]:
        cost.esfera(Vector(p).normalized() * (R - 0.0006), 0.0034, seg=10)
    o = cost.objeto("pelota_c2")
    suave(o)
    out.append(o)
    out.append(renombrar(linea_esfera("tenis_c2", costura_pts(), R + 0.0004, 0.0032), "tenis_c2"))
    lineas = [
        linea_esfera("b1", [(math.cos(a), math.sin(a), 0) for a in (TAU * i / 96 for i in range(97))], R + 0.0004, 0.0024),
        linea_esfera("b2", [(math.cos(a), 0, math.sin(a)) for a in (TAU * i / 96 for i in range(97))], R + 0.0004, 0.0024),
    ]
    for s_ in (-1, 1):
        lineas.append(linea_esfera("b3", [(s_ * 0.62, math.cos(a), math.sin(a)) for a in (TAU * i / 96 for i in range(97))], R + 0.0004, 0.0024))
    out.append(unir(lineas, "basquet_c2"))

    # rugby: ovalada, con cordones blancos al frente
    rug = Malla().esfera((0, 0, 0), 0.04, (1, 0.95, 1.45), seg=48).objeto("rugby")
    suave(rug)
    out.append(rug)
    sr = lambda x, z, af=0.0: Vector((x, -(0.038 * math.sqrt(max(0.0, 1 - x * x / 0.04 ** 2 - z * z / 0.058 ** 2)) + af), z))
    partes = [tubo("c", [tuple(sr(0, z, 0.0004)) for z in [-0.026 + 0.052 * i / 20 for i in range(21)]], 0.0023, 3)]
    for z in [-0.02 + 0.01 * i for i in range(5)]:
        partes.append(tubo("c", [tuple(sr(x, z, 0.0006)) for x in [-0.009 + 0.018 * i / 8 for i in range(9)]], 0.0021, 3))
    for z in (-0.046, 0.046):
        partes.append(tubo("c", [tuple(sr(0.03 * math.cos(a), z, 0.0002)) for a in [math.pi * (0.15 + 0.7 * i / 20) for i in range(21)]], 0.0026, 3))
    out.append(unir(partes, "rugby_c2"))

    # moñito
    m = Malla()
    for s_ in (-1, 1):
        m.elipse((s_ * 0.042, 0.006), 0.036, 0.027, 0.05)
        m.elipse((s_ * 0.05, -0.024), 0.016, 0.014, 0.03)
    m.elipse((0, 0), 0.019, 0.023, 0.056)
    mono = inflar(m.objeto("mono"), 0.003, 16, 0.8, caras=2600)
    centrar(mono)
    out.append(mono)

    # osito de gomita
    m = Malla()
    m.esfera((0, 0, 0.026), 0.026, (1, 0.8, 0.9))           # cabeza
    for s_ in (-1, 1):
        m.esfera((s_ * 0.02, 0, 0.046), 0.011, (1, 0.7, 1))  # orejas
        m.esfera((s_ * 0.026, 0, -0.006), 0.011, (1.1, 0.8, 0.9))  # brazos
        m.esfera((s_ * 0.017, 0, -0.04), 0.014, (1, 0.8, 1))  # patas
    m.esfera((0, 0, -0.016), 0.027, (0.95, 0.75, 1.1))       # panza
    osito = inflar(m.objeto("osito"), 0.0024, 6, 0.6, caras=3000)
    centrar(osito)
    out.append(osito)

    # conejito: cabeza redonda con orejas largas
    m = Malla()
    m.esfera((0, 0, -0.012), 0.03, (1.05, 0.8, 0.95))
    for s_ in (-1, 1):
        m.esfera((s_ * 0.015, 0, 0.03), 0.011, (0.85, 0.7, 2.2))
    conejo = inflar(m.objeto("conejo"), 0.0024, 8, 0.6, caras=2500)
    centrar(conejo)
    out.append(conejo)
    return out


# ---------------------------------------------------------------- dijes
# Partes: "metal" (borde), "c1" (color), "c2" (color2), "c3" (color3), "argolla".
def dijes():
    out = []
    G_METAL, G_ESM = 0.014, 0.011

    def argolla(tope):
        return tubo("argolla", [(0.0105 * math.cos(a), 0, tope + 0.006 + 0.0105 * math.sin(a))
                                for a in (TAU * i / 32 for i in range(32))], 0.0034, 4, ciclica=True)

    def armar(nombre, partes):
        """partes: lista de (sufijo, Malla, voxel, suavizado, delante_de)."""
        objs = {}
        frente = None
        for suf, malla, vox, it, sobre in partes:
            o = inflar(malla.objeto(nombre + "_" + suf), vox, it, 0.6 if it < 6 else 0.75, caras=3200)
            mn, mx = caja(o)
            if sobre is None:
                mover(o, (0, -(mn.y + mx.y) / 2, 0))
            else:
                bmn, _ = caja(objs[sobre])
                mover(o, (0, (bmn.y + 0.0035) - mx.y + (mx.y - mn.y) * 0.45, 0))
            objs[suf] = o
        tope = max(caja(o)[1].z for o in objs.values())
        objs["argolla"] = argolla(tope - 0.004)
        _, amx = caja(objs["argolla"])
        for suf, o in objs.items():
            mover(o, (0, 0, -amx.z))
            suave(o)
            out.append(renombrar(o, "dije_%s_%s" % (nombre, suf)))

    def chapa(m_metal, m_c1, extra=()):
        return [("metal", m_metal, 0.0018, 4, None), ("c1", m_c1, 0.0016, 10, "metal"), *extra]

    # huellita con borde de metal
    dedos = [(-0.05, 0.012, 0.017), (-0.019, 0.045, 0.018), (0.019, 0.045, 0.018), (0.05, 0.012, 0.017)]
    met = Malla().elipse((0, -0.033), 0.054, 0.046, G_METAL).elipse((0, 0.018), 0.045, 0.03, G_METAL)
    for x, z, r in dedos:
        met.elipse((x, z), r + 0.009, r + 0.009 * 1.1, G_METAL)
    esm = Malla().elipse((0, -0.035), 0.044, 0.036, G_ESM)
    for x, z, r in dedos:
        esm.elipse((x, z), r, r * 1.1, G_ESM)
    armar("huella", chapa(met, esm))
    armar("corazon", chapa(Malla().poligono(corazon2d(0.15), G_METAL), Malla().poligono(corazon2d(0.118), G_ESM)))

    def hueso(largo, r, alto, g):
        m = Malla()
        for sx in (-1, 1):
            for sz in (-1, 1):
                m.elipse((sx * largo / 2, sz * r * 0.85), r, r, g)
        m.poligono([(-largo / 2, -alto / 2), (largo / 2, -alto / 2), (largo / 2, alto / 2), (-largo / 2, alto / 2)], g)
        return m
    armar("hueso", chapa(hueso(0.115, 0.026, 0.044, G_METAL), hueso(0.115, 0.019, 0.03, G_ESM)))
    armar("estrella", chapa(Malla().poligono(estrella2d(0.086, 0.043), G_METAL), Malla().poligono(estrella2d(0.066, 0.032), G_ESM)))

    # margarita esmaltada: pétalos blancos (c1), centro amarillo (c2)
    met, pet = Malla(), Malla()
    for i in range(14):
        a = TAU * i / 14
        cx, cz = 0.042 * math.cos(a), 0.042 * math.sin(a)
        pts = lambda rx, rz: [(cx + rx * math.cos(b) * math.cos(a) - rz * math.sin(b) * math.sin(a),
                               cz + rx * math.cos(b) * math.sin(a) + rz * math.sin(b) * math.cos(a)) for b in (TAU * k / 20 for k in range(20))]
        met.poligono(pts(0.03, 0.0125), G_METAL)
        pet.poligono(pts(0.025, 0.008), G_ESM)
    met.elipse((0, 0), 0.03, 0.03, G_METAL)
    armar("margarita", [("metal", met, 0.0018, 4, None), ("c1", pet, 0.0016, 8, "metal"),
                        ("c2", Malla().elipse((0, 0), 0.023, 0.023, 0.016), 0.0016, 12, "metal")])

    # medalla redonda con corazón: fondo (c1) y corazón (c2)
    armar("medalla", [("metal", Malla().elipse((0, 0), 0.07, 0.07, G_METAL, n=64), 0.0018, 4, None),
                      ("c1", Malla().elipse((0, 0), 0.06, 0.06, G_ESM, n=64), 0.0016, 6, "metal"),
                      ("c2", Malla().poligono(corazon2d(0.07), 0.012), 0.0016, 10, "c1")])

    # sandía: pulpa (c1), cáscara (c2), semillas (c3)
    # tajada con la punta arriba y la cáscara abajo
    tri = lambda r: [(0, r * 0.62)] + [(r * math.cos(a), -r * math.sin(a) * 0.5 - r * 0.2) for a in (math.pi * i / 24 for i in range(25))]
    semillas = Malla()
    for x, z in ((-0.025, -0.012), (0.0, -0.015), (0.025, -0.012), (-0.012, 0.006), (0.012, 0.006), (0, 0.026)):
        semillas.elipse((x, z), 0.0045, 0.007, 0.01)
    arco = Malla().poligono([(0.072 * math.cos(a), -0.072 * math.sin(a) * 0.5 - 0.0144 - 0.007) for a in (math.pi * i / 24 for i in range(25))] +
                            [(0.058 * math.cos(a), -0.058 * math.sin(a) * 0.5 - 0.0116 - 0.007) for a in (math.pi * (1 - i / 24) for i in range(25))], G_ESM)
    armar("sandia", [("metal", Malla().poligono(tri(0.08), G_METAL), 0.0018, 4, None),
                     ("c1", Malla().poligono([(x * 0.86, z * 0.86 + 0.004) for x, z in tri(0.08)], G_ESM), 0.0016, 8, "metal"),
                     ("c2", arco, 0.0014, 4, "metal"),
                     ("c3", semillas, 0.0012, 4, "c1")])

    # dijes de resina (sin borde de metal): flor, girasol sonriente, huella, corazón y estrella
    m = Malla()
    for i in range(5):
        a = TAU * i / 5 + math.pi / 2
        m.elipse((0.03 * math.cos(a), 0.03 * math.sin(a)), 0.03, 0.03, 0.034)
    armar("flor", [("c1", m, 0.0026, 12, None), ("c2", Malla().elipse((0, 0), 0.022, 0.022, 0.026), 0.0022, 12, "c1")])

    m = Malla()
    for i in range(10):
        a = TAU * i / 10
        m.elipse((0.04 * math.cos(a), 0.04 * math.sin(a)), 0.02, 0.02, 0.026)
    cara = Malla().elipse((0, 0), 0.036, 0.036, 0.03)
    rasgos = Malla()
    for x in (-0.012, 0.012):
        rasgos.elipse((x, 0.008), 0.0042, 0.006, 0.008)
    armar("girasol", [("c1", m, 0.0026, 10, None), ("c2", cara, 0.0024, 12, "c1"), ("c3", rasgos, 0.0012, 3, "c2")])
    cara_o = next(o for o in out if o.name == "dije_girasol_c2")
    ras_o = next(o for o in out if o.name == "dije_girasol_c3")
    mn, mx = caja(cara_o)
    cz = (mn.z + mx.z) / 2
    sonrisa = tubo("s", [(0.016 * math.cos(a), mn.y + 0.0012, cz - 0.003 + 0.016 * math.sin(a))
                         for a in (math.radians(205 + 130 * i / 16) for i in range(17))], 0.0026, 3)
    out[out.index(ras_o)] = unir([ras_o, sonrisa], "dije_girasol_c3")

    m = Malla().elipse((0, -0.016), 0.05, 0.042, 0.036)
    for x, z, r in ((-0.046, 0.026, 0.02), (-0.017, 0.052, 0.021), (0.017, 0.052, 0.021), (0.046, 0.026, 0.02)):
        m.elipse((x, z), r, r, 0.034)
    almo = Malla().elipse((0, -0.02), 0.03, 0.025, 0.02)
    for x, z, r in ((-0.044, 0.028, 0.011), (-0.016, 0.052, 0.012), (0.016, 0.052, 0.012), (0.044, 0.028, 0.011)):
        almo.elipse((x, z), r, r, 0.016)
    armar("huellar", [("c1", m, 0.0026, 12, None), ("c2", almo, 0.002, 10, "c1")])
    armar("corazonr", [("c1", Malla().poligono(corazon2d(0.13), 0.04), 0.0026, 14, None)])
    armar("estrellar", [("c1", Malla().poligono(estrella2d(0.075, 0.037), 0.038), 0.0026, 14, None)])
    return out


# ---------------------------------------------------------------- nudo corredizo
def nudo():
    """Nudo corredizo: un bollito compacto de vueltas de cordón apretadas
    (las vueltas se tocan y se funden un poco, como el paracord real).
    Unidades de grosor de cordón (radio 1): el visor lo escala."""
    vueltas, paso, ry, rz, r = 3, 1.85, 2.0, 1.45, 1.0
    pts = []
    n = vueltas * 48
    for i in range(n + 1):
        t = i / n
        a = TAU * vueltas * t
        x = (t - 0.5) * paso * vueltas
        # las vueltas del medio un poco más anchas: forma de barrilito
        k = 1 + 0.12 * math.sin(math.pi * t)
        pts.append((x, ry * k * math.cos(a), rz * k * math.sin(a)))
    o = tubo("nudo", pts, r, 8)
    o = inflar(o, 0.16, 6, 0.6, caras=3000)
    return [renombrar(o, "nudo")]


# ---------------------------------------------------------------- relieve del cordón (horneado)
def cilindro_uv(nombre, largo, n_a=96, n_l=12, radio=1.0):
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new()
    vs = [[bm.verts.new((largo * j / n_l, radio * math.cos(TAU * i / n_a), radio * math.sin(TAU * i / n_a)))
           for i in range(n_a + 1)] for j in range(n_l + 1)]
    for j in range(n_l):
        for i in range(n_a):
            f = bm.faces.new((vs[j][i], vs[j + 1][i], vs[j + 1][i + 1], vs[j][i + 1]))
            for lp, (uu, vv) in zip(f.loops, ((j, i), (j + 1, i), (j + 1, i + 1), (j, i + 1))):
                lp[uv].uv = (uu / n_l, vv / n_a)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-6)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(nombre)
    bm.to_mesh(me)
    bm.free()
    o = vincular(bpy.data.objects.new(nombre, me))
    suave(o)
    return o


def hebras_paracord(largo_tile, P, k_dir=8, rc=0.74, rh=0.23, a=0.075):
    """Trenza tipo paracord: k_dir hebras en cada sentido, por arriba y por
    abajo alternadas. Se repite cada largo_tile = P / k_dir."""
    objs = []
    for sentido in (1, -1):
        for k in range(k_dir):
            pts = []
            x0, x1 = -largo_tile * 1.5, largo_tile * 2.5
            n = 160
            for i in range(n + 1):
                x = x0 + (x1 - x0) * i / n
                fase = TAU * k / k_dir + sentido * TAU * x / P
                r = rc + sentido * a * math.cos(2 * k_dir * TAU * x / P)
                pts.append((x, r * math.cos(fase), r * math.sin(fase)))
            objs.append(tubo("h", pts, rh, 3))
    return objs


def hebras_encerado(P, n=3, rc=0.55, rh=0.48):
    objs = []
    largo = P / n
    for k in range(n):
        pts = []
        x0, x1 = -largo * 1.5, largo * 2.5
        for i in range(161):
            x = x0 + (x1 - x0) * i / 160
            fase = TAU * k / n + TAU * x / P
            pts.append((x, rc * math.cos(fase), rc * math.sin(fase)))
        objs.append(tubo("h", pts, rh, 4))
    return objs, largo


def hornear(nombre, alto_obj, largo, carpeta, tam=512):
    """Hornea normales y oclusión de una malla de detalle sobre un cilindro
    de radio 1 con UV: u = largo del tile, v = vuelta completa."""
    bajo = cilindro_uv("bajo_" + nombre, largo)
    # el cilindro solo recibe el horneado: que no tape a las hebras
    for k in ("visible_camera", "visible_diffuse", "visible_glossy", "visible_transmission", "visible_volume_scatter", "visible_shadow"):
        setattr(bajo, k, False)
    sc = bpy.context.scene
    sc.render.engine = "CYCLES"
    sc.cycles.device = "CPU"
    sc.cycles.samples = 64
    rutas = {}
    for tipo in ("NORMAL", "AO"):
        img = bpy.data.images.new("%s_%s" % (nombre, tipo), tam, tam, alpha=False, float_buffer=False)
        if tipo == "NORMAL":
            img.colorspace_settings.name = "Non-Color"
        mat = bpy.data.materials.new("hornear")
        mat.use_nodes = True
        n = mat.node_tree.nodes.new("ShaderNodeTexImage")
        n.image = img
        mat.node_tree.nodes.active = n
        bajo.data.materials.clear()
        bajo.data.materials.append(mat)
        bpy.ops.object.select_all(action="DESELECT")
        for o in alto_obj:
            o.select_set(True)
        bajo.select_set(True)
        bpy.context.view_layer.objects.active = bajo
        b = sc.render.bake
        b.use_selected_to_active = True
        b.cage_extrusion = 0.45
        b.max_ray_distance = 0.9
        b.margin = 4
        bpy.ops.object.bake(type=tipo, normal_space="TANGENT")
        ruta = os.path.join(carpeta, "%s-%s.png" % (nombre, "normal" if tipo == "NORMAL" else "ao"))
        img.filepath_raw = ruta
        img.file_format = "PNG"
        img.save()
        rutas[tipo] = ruta
    return rutas


def cordones(carpeta):
    os.makedirs(carpeta, exist_ok=True)
    P = 9.0
    largo = P / 8
    alto = hebras_paracord(largo, P)
    hornear("paracord", alto, largo, carpeta)
    for o in alto:
        bpy.data.objects.remove(o, do_unlink=True)
    alto, largo2 = hebras_encerado(6.5)
    hornear("encerado", alto, largo2, carpeta)
    for o in alto:
        bpy.data.objects.remove(o, do_unlink=True)
    return {"paracord": largo, "encerado": largo2}


# ---------------------------------------------------------------- main
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--fuente", required=True)
    ap.add_argument("--prueba", help="render de control con todas las piezas")
    ap.add_argument("--solo", choices=["letras", "piezas", "cordones"])
    args = ap.parse_args(sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else sys.argv[1:])
    sal = os.path.join(RAIZ, "assets", "modelos")
    os.makedirs(sal, exist_ok=True)

    if args.solo in (None, "cordones"):
        limpiar()
        largos = cordones(os.path.join(RAIZ, "assets", "texturas"))
        print("largo de tile (en radios de cordón):", largos)

    if args.solo in (None, "piezas"):
        limpiar()
        piezas = cuentas() + dijes() + nudo()
        exportar_glb(piezas, os.path.join(sal, "piezas.glb"))
        if args.prueba:
            grupos = {}
            for o in piezas:
                if o.name == "nudo":
                    continue
                base = o.name.split("_")[0] if not o.name.startswith("dije_") else "_".join(o.name.split("_")[:2])
                grupos.setdefault(base, []).append(o)
            x = 0.0
            for base, objs in grupos.items():
                mn = min(caja(o)[0].x for o in objs)
                mx = max(caja(o)[1].x for o in objs)
                for o in objs:
                    mover(o, (x - mn, 0, 0))
                x += mx - mn + 0.03
            transformar(piezas[-1], Matrix.Scale(0.0, 4))
            render_prueba(args.prueba.replace(".png", "-piezas.png"), piezas, ancho=1600, alto=300, dist=5.0,
                          objetivo=(x / 2, 0, -0.02),
                          colores=[(0.95, 0.75, 0.82), (0.95, 0.95, 0.95), (0.98, 0.3, 0.55), (0.6, 0.45, 0.85)])

    if args.solo in (None, "letras"):
        limpiar()
        objs = letras(args.fuente)
        exportar_glb(objs, os.path.join(sal, "letras.glb"))
        if args.prueba:
            x = 0.0
            for o in objs:
                mn, mx = caja(o)
                mover(o, (x - mn.x + (0 if len(objs) < 99 else 0), 0, 0))
                x += mx.x - mn.x + 0.02
            for i, o in enumerate(objs):
                fila, col_ = divmod(i, 13)
                mn, mx = caja(o)
                mover(o, (-mn.x + col_ * 0.17 - (mn.x - mn.x), 0, -fila * 0.2))
            for o in objs:
                mn, mx = caja(o)
            render_prueba(args.prueba.replace(".png", "-letras.png"), objs, ancho=1400, alto=700, dist=9.5,
                          objetivo=(1.1, 0, -0.2),
                          colores=[(0.18, 0.64, 0.93), (0.97, 0.84, 0.18), (0.49, 0.85, 0.34), (0.94, 0.23, 0.21), (1, 0.55, 0.16), (0.65, 0.43, 0.9)])


if __name__ == "__main__":
    main()
