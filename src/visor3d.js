/*
 * Sr. Bigotes — Visor 3D del collar
 * ------------------------------------------------------------
 * Todo el collar se genera en 3D a partir de js/stock.js:
 *  - cordones trenzados (3 hebras con relieve real) y correas
 *    planas (nylon con estampado, cuero con costura, biothane)
 *  - hebillas, clips y trabas de metal
 *  - letras: cubitos con la letra en relieve o letras de metal
 *  - dijes y chapitas extruidos con bisel, con grabado 3D
 *  - física de péndulo para todo lo que cuelga
 *
 * Se compila con `npm run build` a js/visor3d.bundle.js
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { TextGeometry } from "three/addons/geometries/TextGeometry.js";
import { FontLoader } from "three/addons/loaders/FontLoader.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/addons/libs/meshopt_decoder.module.js";

const TAU = Math.PI * 2;
const Y = new THREE.Vector3(0, 1, 0);

/* ------------------------------------------------------------------ */
/* Utilidades                                                          */
/* ------------------------------------------------------------------ */
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = {
  outBack: (t) => 1 + 2.4 * Math.pow(t - 1, 3) + 1.4 * Math.pow(t - 1, 2),
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -9 * t) * Math.sin((t * 10 - 0.75) * (TAU / 3)) + 1),
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inCubic: (t) => t * t * t,
  outBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

class Tweens {
  constructor() { this.list = []; }
  add(dur, fn, { delay = 0, done } = {}) {
    const tw = { t: -delay, dur, fn, done };
    this.list.push(tw);
    if (delay <= 0) fn(0);
    return tw;
  }
  update(dt) {
    for (const tw of this.list) {
      tw.t += dt;
      if (tw.t < 0) continue;
      const p = Math.min(tw.t / tw.dur, 1);
      tw.fn(p);
      if (p >= 1) tw.fin = true;
    }
    const fin = this.list.filter((t) => t.fin);
    if (fin.length) {
      this.list = this.list.filter((t) => !t.fin);
      fin.forEach((t) => t.done && t.done());
    }
  }
}

const byId = (list, id) => list.find((x) => x.id === id);

/* ------------------------------------------------------------------ */
/* Modelos hechos en Blender (tools/blender/modelos.py)                 */
/* ------------------------------------------------------------------ */
let MODELOS = null; // nombre de malla -> geometría
let TEXTURAS = null; // relieve horneado del cordón
// largo de un tile de trenzado, en radios de cordón (lo imprime modelos.py)
const TILE_CORDON = { paracord: 1.125, encerado: 2.1667 };

// los modelos vienen cuantizados (meshopt): los pasamos a float para poder transformarlos
function aFloat(attr) {
  if (!attr || attr.array instanceof Float32Array) return attr;
  const n = attr.count, k = attr.itemSize, out = new Float32Array(n * k);
  const get = [attr.getX, attr.getY, attr.getZ, attr.getW];
  for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) out[i * k + j] = get[j].call(attr, i);
  return new THREE.BufferAttribute(out, k);
}

async function cargarModelos(base) {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const M = new Map();
  const leer = async (archivo) => {
    // Cada modelo existe como .glb y como .gltf.json (el mismo glTF en texto,
    // para hostings que no sirven .glb).
    const g = await loader.loadAsync(base + archivo + ".glb")
      .catch(() => loader.loadAsync(base + archivo + ".gltf.json"));
    g.scene.updateMatrixWorld(true);
    g.scene.traverse((o) => {
      if (!o.isMesh) return;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", aFloat(o.geometry.getAttribute("position")));
      if (o.geometry.getAttribute("normal")) geo.setAttribute("normal", aFloat(o.geometry.getAttribute("normal")));
      if (o.geometry.index) geo.setIndex(o.geometry.index);
      geo.applyMatrix4(o.matrixWorld);
      geo.computeBoundingBox();
      geo.computeBoundingSphere();
      M.set(o.name, geo);
    });
  };
  await Promise.all([leer("letras"), leer("piezas")]);
  return M;
}

async function cargarTexturas(base, renderer) {
  const tl = new THREE.TextureLoader();
  const T = {};
  await Promise.all(["paracord", "encerado"].flatMap((n) => ["normal", "ao"].map(async (k) => {
    const t = await tl.loadAsync(`${base}${n}-${k}.png`);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    (T[n] ||= {})[k] = t;
  })));
  return T;
}
const col = (hex) => new THREE.Color(hex);

/* ------------------------------------------------------------------ */

/* ------------------------------------------------------------------ */
/* Materiales                                                          */
/* ------------------------------------------------------------------ */
const METAL = { plateado: "#eef1f5", dorado: "#f5c75e" };
const matCache = new Map();
function cache(k, fn) {
  if (!matCache.has(k)) matCache.set(k, fn());
  return matCache.get(k);
}
const matMetal = (a) => cache("metal-" + a, () => new THREE.MeshPhysicalMaterial({ color: METAL[a] || METAL.plateado, metalness: 1, roughness: 0.18 }));
// acrílico brillante (letras burbuja, cuentas comunes)
const matAcrilico = (hex) => cache("acr-" + hex, () => new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.2, clearcoat: 0.7, clearcoatRoughness: 0.08 }));
// nacarado tornasol (cuentas pony "perladas")
const matNacar = (hex) => cache("nac-" + hex, () => new THREE.MeshPhysicalMaterial({
  color: hex, roughness: 0.22, clearcoat: 1, clearcoatRoughness: 0.1, iridescence: 0.9, iridescenceIOR: 1.35,
  iridescenceThicknessMinimum: 180, iridescenceThicknessMaximum: 520, sheen: 0.4, sheenColor: "#ffffff",
}));
const matPerla = (hex) => cache("per-" + hex, () => new THREE.MeshPhysicalMaterial({
  color: hex, roughness: 0.16, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.05, iridescence: 0.55, iridescenceIOR: 1.4,
}));
const matEsmalte = (hex) => cache("esm-" + hex, () => new THREE.MeshPhysicalMaterial({ color: col(hex).multiplyScalar(0.82), roughness: 0.28, clearcoat: 0.8, clearcoatRoughness: 0.08, envMapIntensity: 0.55 }));
const matMate = (hex) => cache("mat-" + hex, () => new THREE.MeshStandardMaterial({ color: hex, roughness: 0.5 }));
const matCordon = (hex) => cache("cor-" + hex, () => new THREE.MeshPhysicalMaterial({
  color: hex, roughness: 0.75, sheen: 0.12, sheenRoughness: 0.6, sheenColor: col(hex).lerp(col("#ffffff"), 0.12),
}));
const matCuenta = (c) => (c.tipo === "perla" ? matPerla(c.color) : c.nacar ? matNacar(c.color) : matAcrilico(c.color));

// sombra difusa con forma de aro, dibujada en un canvas
let _matSombra = null;
function matSombra() {
  if (_matSombra) return _matSombra;
  const n = 256, cv = document.createElement("canvas");
  cv.width = cv.height = n;
  const g = cv.getContext("2d");
  g.filter = "blur(14px)";
  g.strokeStyle = "rgba(74,47,77,1)";
  g.lineWidth = 26;
  g.beginPath(); g.ellipse(n / 2, n / 2, n * 0.33, n * 0.33, 0, 0, TAU); g.stroke();
  g.fillStyle = "rgba(74,47,77,.18)";
  g.beginPath(); g.ellipse(n / 2, n / 2, n * 0.3, n * 0.3, 0, 0, TAU); g.fill();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  _matSombra = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.2, depthWrite: false });
  return _matSombra;
}

/* ------------------------------------------------------------------ */
/* Geometría: barrido de un perfil a lo largo del aro del collar        */
/* ------------------------------------------------------------------ */
/*
 * pos(u, v) -> [radial, alto] desplazamiento del perfil en el punto u (0..1
 * a lo largo del tramo) y v (0..1 alrededor del perfil).
 * th0/th1: ángulos de inicio y fin sobre el aro de radio R.
 */
function barrido({ R, th0 = 0, th1 = TAU, segs, ring, perfil, color, uvRep = 1, uvV }) {
  const pos = [], nor = [], uv = [], cols = [], idx = [];
  const P = (u, v) => {
    const th = th0 + (th1 - th0) * u;
    const [a, b] = perfil(u, v);
    const c = Math.cos(th), s = Math.sin(th);
    return new THREE.Vector3((R + a) * c, b, (R + a) * s);
  };
  const e = 1e-4;
  const tmpC = new THREE.Color();
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    for (let j = 0; j <= ring; j++) {
      const v = j / ring;
      const p = P(u, v);
      const du = P(u + e, v).sub(P(u - e, v));
      const dv = P(u, v + e).sub(P(u, v - e));
      const n = new THREE.Vector3().crossVectors(dv, du).normalize();
      // que la normal apunte hacia afuera del perfil
      const th = th0 + (th1 - th0) * u;
      const centro = new THREE.Vector3(R * Math.cos(th), 0, R * Math.sin(th));
      if (n.dot(p.clone().sub(centro)) < 0) n.negate();
      pos.push(p.x, p.y, p.z);
      nor.push(n.x, n.y, n.z);
      const [, b] = perfil(u, v);
      uv.push(u * uvRep, uvV ? uvV(b) : v);
      if (color) { color(u, v, tmpC); cols.push(tmpC.r, tmpC.g, tmpC.b); }
    }
  }
  const w = ring + 1;
  for (let i = 0; i < segs; i++) {
    for (let j = 0; j < ring; j++) {
      const a = i * w + j, b = (i + 1) * w + j, c = (i + 1) * w + j + 1, d = i * w + j + 1;
      idx.push(a, b, d, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (color) g.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx);
  // asegura el sentido de las caras
  g.computeBoundingSphere();
  return g;
}

const superelipse = (v, A, B, n = 8) => {
  const t = v * TAU;
  const c = Math.cos(t), s = Math.sin(t);
  return [A * Math.sign(c) * Math.pow(Math.abs(c), 2 / n), B * Math.sign(s) * Math.pow(Math.abs(s), 2 / n)];
};

function formaHueso(esc = 1) {
  const a = 0.17 * esc, b = 0.065 * esc, rc = 0.076 * esc, h = b;
  const dx = Math.sqrt(rc * rc - b * b);
  const ang = Math.atan2(-b, dx);
  const s = new THREE.Shape();
  s.moveTo(-(a - rc), h);
  s.lineTo(a - rc, h);
  s.absarc(a, b, rc, Math.PI, ang, true);
  s.absarc(a, -b, rc, -ang, -Math.PI, true);
  s.lineTo(-(a - rc), -h);
  s.absarc(-a, -b, rc, 0, ang - Math.PI, true);
  s.absarc(-a, b, rc, -Math.PI - ang, -TAU, true);
  return { shapes: [s], top: h, ancho: 2 * (a + rc) * 0.62, alto: 2 * h * 0.8 };
}
function formaCorazon(esc = 1) {
  const k = esc;
  const s = new THREE.Shape();
  s.moveTo(0, -0.24 * k);
  s.bezierCurveTo(-0.08 * k, -0.16 * k, -0.26 * k, -0.06 * k, -0.26 * k, 0.07 * k);
  s.bezierCurveTo(-0.26 * k, 0.17 * k, -0.18 * k, 0.23 * k, -0.12 * k, 0.23 * k);
  s.bezierCurveTo(-0.05 * k, 0.23 * k, 0, 0.18 * k, 0, 0.13 * k);
  s.bezierCurveTo(0, 0.18 * k, 0.05 * k, 0.23 * k, 0.12 * k, 0.23 * k);
  s.bezierCurveTo(0.18 * k, 0.23 * k, 0.26 * k, 0.17 * k, 0.26 * k, 0.07 * k);
  s.bezierCurveTo(0.26 * k, -0.06 * k, 0.08 * k, -0.16 * k, 0, -0.24 * k);
  return { shapes: [s], top: 0.15 * k, ancho: 0.3 * k, alto: 0.12 * k, textoY: 0.02 * k };
}
function formaCirculo(esc = 1) {
  const s = new THREE.Shape();
  s.absarc(0, 0, 0.22 * esc, 0, TAU, false);
  return { shapes: [s], top: 0.22 * esc, ancho: 0.34 * esc, alto: 0.14 * esc };
}
function formaHuella(esc = 1) {
  const k = esc;
  const pad = new THREE.Shape();
  pad.absellipse(0, -0.07 * k, 0.16 * k, 0.13 * k, 0, TAU, false, 0);
  const shapes = [pad];
  [[-0.155, 0.08], [-0.058, 0.16], [0.058, 0.16], [0.155, 0.08]].forEach(([x, y]) => {
    const t = new THREE.Shape();
    t.absellipse(x * k, y * k, 0.052 * k, 0.062 * k, 0, TAU, false, 0);
    shapes.push(t);
  });
  const bail = new THREE.Shape();
  bail.absarc(0, 0.2 * k, 0.035 * k, 0, TAU, false);
  shapes.push(bail);
  return { shapes, top: 0.23 * k, ancho: 0.24 * k, alto: 0.1 * k, textoY: -0.07 * k };
}
function formaEstrella(esc = 1) {
  const s = new THREE.Shape();
  for (let i = 0; i <= 10; i++) {
    const r = (i % 2 ? 0.052 : 0.125) * esc;
    const a = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(a) * r, y = Math.sin(a) * r;
    i ? s.lineTo(x, y) : s.moveTo(x, y);
  }
  return { shapes: [s], top: 0.12 * esc };
}

function formaMono(esc = 1) {
  const k = 0.0034 * esc;
  const ala = (sx) => {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(sx * 20 * k, -13 * k);
    s.quadraticCurveTo(sx * 27 * k, 0, sx * 20 * k, 13 * k);
    s.lineTo(0, 0);
    return s;
  };
  const nudo = new THREE.Shape();
  nudo.absellipse(0, 0, 5 * k, 7 * k, 0, TAU, false, 0);
  return { shapes: [ala(-1), ala(1), nudo], top: 0 };
}
function formaPetalos(n, dist, rx, ry) {
  const shapes = [];
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 + (i * TAU) / n;
    const p = new THREE.Shape();
    p.absellipse(Math.cos(a) * dist, Math.sin(a) * dist, rx, ry, 0, TAU, false, a);
    shapes.push(p);
  }
  return { shapes, top: 0 };
}

const geoCache = new Map();
const geo = (k, fn) => {
  if (!geoCache.has(k)) geoCache.set(k, fn());
  return geoCache.get(k);
};
// extruye con bisel "inflado" y centra la pieza
function inflado(key, def, depth, bevel, segs = 5) {
  return geo(key, () => {
    const g = new THREE.ExtrudeGeometry(def.shapes, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelSegments: segs, curveSegments: 24 });
    g.computeBoundingBox();
    const b = g.boundingBox;
    g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
    g.computeBoundingBox();
    return g;
  });
}

/* ------------------------------------------------------------------ */
/* Cuentas: cada una con el agujero sobre el eje X (el del cordón)      */
/* ------------------------------------------------------------------ */
function geoPony() {
  return geo("pony", () => {
    const L = 0.07, o = 0.05, h = 0.019, c = 0.016;
    const pts = [];
    pts.push(new THREE.Vector2(h, -L / 2));
    for (let i = 0; i <= 6; i++) {
      const a = -Math.PI / 2 + (i / 6) * (Math.PI / 2);
      pts.push(new THREE.Vector2(o - c + Math.cos(a) * c, -L / 2 + c + Math.sin(a) * c));
    }
    for (let i = 1; i < 6; i++) {
      const y = -L / 2 + c + (i / 6) * (L - 2 * c);
      pts.push(new THREE.Vector2(o + 0.004 * Math.cos((y / L) * Math.PI), y));
    }
    for (let i = 0; i <= 6; i++) {
      const a = (i / 6) * (Math.PI / 2);
      pts.push(new THREE.Vector2(o - c + Math.cos(a) * c, L / 2 - c + Math.sin(a) * c));
    }
    pts.push(new THREE.Vector2(h, L / 2));
    pts.push(new THREE.Vector2(h, -L / 2));
    const g = new THREE.LatheGeometry(pts, 32);
    g.rotateZ(-Math.PI / 2);
    return g;
  });
}

// Proporciones medidas en las fotos de los collares (talle S, radio ≈ 1):
// pony ≈ 0,19 de diámetro, letra ≈ 0,40 de alto, dije ≈ 0,28 de alto.
const ESC_CUENTA = 1.75;
const ESC_LETRA = [2.5, 2.5, 2.1];
const ESC_DIJE = 1.7;
const HUECO_DIJE = 0.05;
const ESC_PERLITA = 0.8; // las perlitas entre letra y letra // cordón libre donde se engancha la argolla del dije
const ANCHO_CUENTA = Object.fromEntries(Object.entries({ pony: 0.07, redonda: 0.092, perla: 0.078, corazon: 0.13, flor: 0.125, carita: 0.1, estrella: 0.125, pelota: 0.096, tenis: 0.096, basquet: 0.096, rugby: 0.082, osito: 0.078, conejo: 0.066, mono: 0.15 }).map(([k, v]) => [k, v * ESC_CUENTA]));

const matGomita = (hex) => cache("gom-" + hex, () => new THREE.MeshPhysicalMaterial({
  color: hex, roughness: 0.12, transmission: 0.55, thickness: 0.05, ior: 1.45, clearcoat: 1, clearcoatRoughness: 0.05,
  attenuationColor: hex, attenuationDistance: 0.08,
}));

function crearCuenta(c) {
  const g = new THREE.Group();
  const m = c.gomita ? matGomita(c.color) : matCuenta(c);
  if (MODELOS && MODELOS.has(c.tipo)) {
    g.add(new THREE.Mesh(MODELOS.get(c.tipo), m));
    const c2 = MODELOS.get(c.tipo + "_c2");
    if (c2) g.add(new THREE.Mesh(c2, c.tipo === "carita" || c.tipo === "pelota" || c.tipo === "tenis" || c.tipo === "basquet" || c.tipo === "rugby" ? matMate(c.color2 || "#ffffff") : matAcrilico(c.color2 || "#ffffff")));
    g.scale.setScalar(ESC_CUENTA * (c.escala || 1));
    return new THREE.Group().add(g);
  }
  switch (c.tipo) {
    case "pony":
      g.add(new THREE.Mesh(geoPony(), m));
      break;
    case "redonda": {
      const s = new THREE.Mesh(geo("redonda", () => new THREE.SphereGeometry(0.048, 32, 20)), m);
      s.scale.x = 0.94;
      g.add(s);
      break;
    }
    case "perla":
      g.add(new THREE.Mesh(geo("perla", () => new THREE.SphereGeometry(0.04, 32, 20)), m));
      break;
    case "corazon": {
      g.add(new THREE.Mesh(inflado("cz-base", formaCorazon(0.25), 0.03, 0.017), matAcrilico(c.color)));
      if (c.color2) {
        const chico = new THREE.Mesh(inflado("cz-chico", formaCorazon(0.15), 0.012, 0.012), matAcrilico(c.color2));
        chico.position.set(0, -0.004, 0.036);
        g.add(chico);
      }
      break;
    }
    case "flor": {
      g.add(new THREE.Mesh(inflado("flor", formaPetalos(6, 0.032, 0.026, 0.017), 0.012, 0.01, 4), matAcrilico(c.color)));
      const centro = new THREE.Mesh(geo("flor-c", () => new THREE.SphereGeometry(0.022, 24, 16)), matAcrilico(c.color2 || "#f6c945"));
      centro.scale.z = 0.75;
      centro.position.z = 0.016;
      g.add(centro);
      break;
    }
    case "carita": {
      const cara = new THREE.Mesh(geo("carita", () => new THREE.SphereGeometry(0.05, 32, 20)), matAcrilico(c.color));
      cara.scale.z = 0.72;
      g.add(cara);
      const tinta = matMate(c.color2 || "#2b2118");
      const ojo = geo("ojo", () => new THREE.SphereGeometry(0.0062, 10, 8));
      [-0.016, 0.016].forEach((x) => {
        const e = new THREE.Mesh(ojo, tinta);
        e.position.set(x, 0.012, 0.033);
        e.scale.set(0.8, 1.3, 0.6);
        g.add(e);
      });
      const boca = new THREE.Mesh(geo("boca", () => new THREE.TorusGeometry(0.019, 0.0042, 8, 20, Math.PI)), tinta);
      boca.rotation.z = Math.PI;
      boca.position.set(0, 0.002, 0.032);
      boca.rotation.x = -0.35;
      g.add(boca);
      break;
    }
    case "estrella":
      g.add(new THREE.Mesh(inflado("estrella", formaEstrella(0.52), 0.022, 0.014), matAcrilico(c.color)));
      break;
    case "pelota": {
      g.add(new THREE.Mesh(geo("redonda", () => new THREE.SphereGeometry(0.048, 32, 20)), matAcrilico(c.color)));
      const costura = geo("costura", () => new THREE.TorusGeometry(0.0335, 0.0034, 8, 40));
      [-0.0345, 0.0345].forEach((x) => {
        const r = new THREE.Mesh(costura, matMate(c.color2 || "#e53935"));
        r.rotation.y = Math.PI / 2;
        r.position.x = x;
        g.add(r);
      });
      break;
    }
    case "mono":
      g.add(new THREE.Mesh(inflado("mono", formaMono(1), 0.018, 0.014), matAcrilico(c.color)));
      break;
    default:
      g.add(new THREE.Mesh(geo("redonda", () => new THREE.SphereGeometry(0.048, 32, 20)), m));
  }
  g.scale.setScalar(ESC_CUENTA * (c.escala || 1));
  return new THREE.Group().add(g);
}

/* ------------------------------------------------------------------ */
/* El collar                                                           */
/* ------------------------------------------------------------------ */
class Collar {
  constructor(ctx, { instant = false } = {}) {
    this.ctx = ctx;
    this.D = ctx.D;
    this.instant = instant;
    this.group = new THREE.Group();
    this.tweens = new Tweens();
    this.piezas = new Map(); // clave -> {obj, s, sT, dy, spin}
    this.colgantes = new Map();
    this.fila = new THREE.Group();
    this.colgGrupo = new THREE.Group();
    this.sombra = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), matSombra());
    this.sombra.rotation.x = -Math.PI / 2;
    this.sombra.renderOrder = -1;
    this.group.add(this.fila, this.colgGrupo, this.sombra);
    this.cfg = null;
  }

  sombras(o) {
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return o;
  }

  medidas(cfg) {
    const t = byId(this.D.talles, cfg.talle);
    const cordon = byId(this.D.cordones, cfg.cordon);
    const tipo = byId(this.D.tiposCordon, cordon.tipo);
    return { t, cordon, tipo, R: t.radio, rc: tipo.grosor };
  }

  set(cfg) {
    const prev = this.cfg;
    this.cfg = JSON.parse(JSON.stringify(cfg));
    this.m = this.medidas(cfg);
    this.sombra.scale.setScalar(this.m.R / 0.33);
    this.sombra.position.y = -0.5;
    const forma = !prev || prev.talle !== cfg.talle || this.medidas(prev).tipo.id !== this.m.tipo.id;
    if (forma || prev.cordon !== cfg.cordon) {
      this.construirCordon();
      if (prev && !forma && !this.instant) this.pop(this.cordonObj, 1.03);
    }
    if (forma) {
      this.piezas.forEach((p) => this.quitar(p.obj));
      this.piezas.clear();
      this.colgantes.forEach((h) => this.quitar(h.pivot));
      this.colgantes.clear();
    }
    this.construirFila(forma);
    this.construirColgantes();
    if (prev && forma && !this.instant) this.pop(this.group, 0.94);
  }

  pop(obj, desde = 0.9) {
    const s0 = obj.scale.clone();
    this.tweens.add(0.55, (p) => {
      const k = desde + (1 - desde) * ease.outElastic(p);
      obj.scale.set(s0.x * k, s0.y * k, s0.z * k);
    });
  }

  quitar(obj) { obj && obj.parent && obj.parent.remove(obj); }

  /* --------- cordón con nudos corredizos atrás --------- */
  construirCordon() {
    const { R, rc, tipo, cordon } = this.m;
    this.quitar(this.cordonObj);
    const g = new THREE.Group();
    const base = col(cordon.color);
    const oscuro = base.clone().multiplyScalar(0.62);
    const paracord = tipo.id === "paracord";
    const K = Math.round((TAU * R) / (rc * (paracord ? 3.2 : 5)));
    const perfil = (u, v) => {
      const ph = v * TAU;
      const r = paracord
        ? rc * (1 + 0.075 * (Math.cos(4 * ph - TAU * K * u) + Math.cos(4 * ph + TAU * K * u)))
        : rc * (1 + 0.06 * Math.cos(3 * ph - TAU * K * u));
      return [r * Math.cos(ph), r * Math.sin(ph)];
    };
    const color = (u, v, out) => {
      const ph = v * TAU;
      const b = paracord
        ? 0.5 + 0.25 * (Math.cos(4 * ph - TAU * K * u) + Math.cos(4 * ph + TAU * K * u))
        : 0.5 + 0.5 * Math.cos(3 * ph - TAU * K * u);
      out.copy(oscuro).lerp(base, 0.35 + 0.65 * Math.pow(clamp(b, 0, 1), 0.6));
    };
    const th = -Math.PI / 2;
    const R2 = R + rc * 2.15;
    const ext = 0.46;
    const tex = TEXTURAS && TEXTURAS[tipo.id];
    if (tex) {
      // relieve trenzado horneado en Blender sobre un tubo liso
      const liso = (u, v) => [rc * Math.cos(v * TAU), rc * Math.sin(v * TAU)];
      const tile = TILE_CORDON[tipo.id] * rc * 0.75;
      const mat = new THREE.MeshPhysicalMaterial({
        color: base, roughness: paracord ? 0.7 : 0.5, sheen: paracord ? 0.12 : 0.05, sheenRoughness: 0.6,
        sheenColor: base.clone().lerp(col("#ffffff"), 0.15), normalMap: tex.normal, normalScale: new THREE.Vector2(0.55, 0.55),
        aoMap: tex.ao, aoMapIntensity: 0.3, clearcoat: paracord ? 0 : 0.35, clearcoatRoughness: 0.4,
      });
      const segs = Math.round((TAU * R) / (rc * 0.5));
      g.add(new THREE.Mesh(barrido({ R, segs, ring: 18, perfil: liso, uvRep: Math.round((TAU * R) / tile) }), mat));
      const largo = 2 * ext * R2;
      g.add(new THREE.Mesh(barrido({ R: R2, th0: th - ext, th1: th + ext, segs: Math.round(largo / (rc * 0.5)), ring: 16, perfil: liso, uvRep: largo / tile }), mat));
    } else {
      const mat = new THREE.MeshPhysicalMaterial({ vertexColors: true, roughness: 0.78, sheen: 0.55, sheenRoughness: 0.5, sheenColor: base.clone().lerp(col("#ffffff"), 0.4) });
      g.add(new THREE.Mesh(barrido({ R, segs: K * (paracord ? 6 : 4), ring: 20, perfil, color }), mat));
      g.add(new THREE.Mesh(barrido({ R: R2, th0: th - ext, th1: th + ext, segs: Math.round(K * (ext / Math.PI) * 6), ring: 16, perfil, color }), mat));
    }
    const punta = geo("punta-" + rc, () => new THREE.SphereGeometry(rc * 1.05, 16, 12));
    [th - ext, th + ext].forEach((a) => {
      const p = new THREE.Mesh(punta, matCordon("#" + oscuro.getHexString()));
      p.position.set(R2 * Math.cos(a), 0, R2 * Math.sin(a));
      g.add(p);
    });
    // dos nudos corredizos (espirales de cordón)
    const vuelta = geo("vuelta-" + rc, () => new THREE.TorusGeometry(rc * 2.05, rc * 0.92, 12, 28));
    const mNudo = matCordon("#" + base.clone().multiplyScalar(0.86).getHexString());
    [th - 0.2, th + 0.2].forEach((a) => {
      const nudo = new THREE.Group();
      if (MODELOS && MODELOS.has("nudo")) {
        const v = new THREE.Mesh(MODELOS.get("nudo"), mNudo);
        v.scale.setScalar(rc);
        nudo.add(v);
      } else for (let i = 0; i < 5; i++) {
        const v = new THREE.Mesh(vuelta, mNudo);
        v.rotation.y = Math.PI / 2;
        v.rotation.z = (i % 2 ? 1 : -1) * 0.12;
        v.position.x = (i - 2) * rc * 1.55;
        nudo.add(v);
      }
      const rr = R + rc * 1.07;
      nudo.position.set(rr * Math.cos(a), 0, rr * Math.sin(a));
      nudo.rotation.y = Math.PI / 2 - a;
      g.add(nudo);
    });
    this.cordonObj = this.sombras(g);
    this.group.add(g);
  }

  /* --------- la fila: letras al medio, cuentas a los costados --------- */
  secuencia() {
    const D = this.D, c = this.cfg, { R } = this.m;
    const estilo = byId(D.letras.estilos, c.estiloLetras) || D.letras.estilos[0];
    const paleta = byId(D.paletas, c.paleta) || D.paletas[0];
    const texto = [...(c.letras || "").toUpperCase()].filter((ch) => ch.trim());
    const centro = [];
    texto.forEach((ch, i) => {
      if (i) {
        const perlita = { tipo: "redonda", color: paleta.espaciador.color, escala: ESC_PERLITA };
        centro.push({ clave: `e${i}:${perlita.color}`, cuenta: perlita, w: ANCHO_CUENTA.redonda * ESC_PERLITA });
      }
      const color = estilo.colores[i % estilo.colores.length];
      centro.push({ clave: `L${i}:${ch}:${color}`, letra: ch, color, w: this.anchoLetra(ch) + 0.008 });
    });
    const gap = 0.002;
    const largoCentro = centro.reduce((a, it) => a + it.w + gap, 0);
    // como en los collares reales: nombre al medio, pocas cuentas y cordón a la vista
    const lado = Math.max(0.3, (0.5 * TAU * R - largoCentro) / 2);
    const especiales = (c.detalles || []).map((id) => byId(D.detalles, id)).filter(Boolean);
    const slots = [1, 4, 7];
    const costado = [];
    let usado = 0, k = 0;
    while (usado < lado && k < 60) {
      const si = slots.indexOf(k);
      const cuenta = si >= 0 && especiales[si] ? especiales[si] : paleta.cuentas[k % paleta.cuentas.length];
      const w = ANCHO_CUENTA[cuenta.tipo] || 0.08;
      costado.push({ k, cuenta, w });
      usado += w + gap;
      k++;
    }
    // ubicar: s = distancia sobre el aro desde el frente
    const items = [];
    let s = -largoCentro / 2;
    centro.forEach((it) => { items.push({ ...it, s: s + it.w / 2 }); s += it.w + gap; });
    // dijes: uno a la izquierda del nombre (como en las fotos), o uno a cada lado
    const nDijes = (c.dijes || []).filter((id) => byId(D.dijes, id)).length;
    const ladosDije = nDijes >= 2 ? [-1, 1] : nDijes === 1 ? (centro.length ? [-1] : [0]) : [];
    this.sDijes = ladosDije.includes(0) ? [0] : [];
    [1, -1].forEach((lado) => {
      let d = centro.length ? largoCentro / 2 : gap / 2;
      if (ladosDije.includes(lado)) {
        // una cuenta entre el nombre y la argolla, así el dije no queda tapado por la letra
        const esp = paleta.espaciador, w = ANCHO_CUENTA[esp.tipo] || 0.08;
        items.push({ clave: `${lado > 0 ? "d" : "i"}D:${esp.tipo}:${esp.color}`, cuenta: esp, w, s: lado * (d + w / 2), orden: 0 });
        d += w + gap;
        this.sDijes[ladosDije.indexOf(lado)] = lado * (d + HUECO_DIJE / 2);
        d += HUECO_DIJE;
      }
      if (ladosDije.includes(0)) d += HUECO_DIJE / 2;
      costado.forEach((it) => {
        items.push({ clave: `${lado > 0 ? "d" : "i"}${it.k}:${it.cuenta.tipo}:${it.cuenta.color}`, cuenta: it.cuenta, w: it.w, s: lado * (d + it.w / 2), orden: it.k });
        d += it.w + gap;
      });
    });
    return items.map((it) => ({ ...it, th: Math.PI / 2 - it.s / R }));
  }

  geoLetra(ch) {
    const m = MODELOS && MODELOS.get("L_" + ch.codePointAt(0));
    if (m) return m;
    return geo("letra-" + ch, () => {
      const g = new TextGeometry(ch, {
        font: this.ctx.fuente, size: 0.16, depth: 0.045, curveSegments: 10,
        bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.017, bevelSegments: 6,
      });
      g.computeBoundingBox();
      const b = g.boundingBox;
      g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
      g.computeBoundingBox();
      return g;
    });
  }
  anchoLetra(ch) {
    const b = this.geoLetra(ch).boundingBox;
    return (b.max.x - b.min.x) * ESC_LETRA[0];
  }

  construirFila(rehacer) {
    const items = this.secuencia();
    const { R } = this.m;
    const vivas = new Set();
    items.forEach((it, idx) => {
      vivas.add(it.clave);
      let p = this.piezas.get(it.clave);
      if (!p) {
        const obj = it.letra ? new THREE.Group().add(new THREE.Mesh(this.geoLetra(it.letra), matAcrilico(it.color))) : crearCuenta(it.cuenta);
        if (it.letra) {
          const m = obj.children[0];
          m.scale.set(...ESC_LETRA);
          const r = (k) => Math.sin(idx * 12.9898 + k * 78.233) * 43758.5453 % 1;
          m.rotation.set(r(1) * 0.1, r(2) * 0.16, r(3) * 0.09);
        }
        this.sombras(obj);
        this.fila.add(obj);
        p = { obj, th: it.th, thT: it.th, dy: 0, spin: 0 };
        this.piezas.set(it.clave, p);
        if (!this.instant) {
          obj.scale.setScalar(0.001);
          // cascada desde el centro hacia los costados
          const delay = rehacer ? Math.abs(it.s) * 0.45 : it.letra ? 0 : 0.05 + (it.orden || 0) * 0.012;
          const alto = it.letra ? 0.45 : 0.25;
          p.dy = alto;
          this.tweens.add(it.letra ? 0.7 : 0.5, (q) => {
            obj.scale.setScalar(Math.max(0.001, it.letra ? ease.outElastic(q) : ease.outBack(Math.min(1, q * 1.3))));
            p.dy = alto * (1 - ease.outBounce(Math.min(1, q * 1.2)));
            p.spin = it.letra ? (1 - ease.outCubic(q)) * 1.3 : 0;
          }, { delay });
        }
      }
      p.thT = it.th;
    });
    for (const [k, p] of this.piezas) {
      if (vivas.has(k)) continue;
      this.piezas.delete(k);
      if (this.instant) { this.quitar(p.obj); continue; }
      const o = p.obj, s0 = o.scale.x;
      this.tweens.add(0.2, (q) => o.scale.setScalar(Math.max(0.001, s0 * (1 - ease.inCubic(q)))), { done: () => this.quitar(o) });
    }
    this.radioFila = R;
    this.ubicarFila(0);
  }

  ubicarFila(dt) {
    const r = this.radioFila;
    for (const p of this.piezas.values()) {
      p.th = dt && !this.instant ? damp(p.th, p.thT, 11, dt) : p.thT;
      p.obj.position.set(r * Math.cos(p.th), p.dy || 0, r * Math.sin(p.th));
      p.obj.rotation.set(0, Math.PI / 2 - p.th + (p.spin || 0), 0);
    }
  }

  /* --------- dijes colgantes al medio --------- */
  crearDije(d) {
    if (MODELOS && MODELOS.has(`dije_${d.forma}_c1`)) {
      const g = new THREE.Group();
      const resina = !MODELOS.has(`dije_${d.forma}_metal`);
      const pinta = (hex) => (resina ? matAcrilico(hex) : matEsmalte(hex));
      const mats = {
        metal: () => matMetal(d.borde || "dorado"), argolla: () => matMetal(d.borde || "plateado"),
        c1: () => pinta(d.color), c2: () => pinta(d.color2 || "#ffffff"), c3: () => pinta(d.color3 || "#2b2118"),
      };
      for (const suf of Object.keys(mats)) {
        const geo_ = MODELOS.get(`dije_${d.forma}_${suf}`);
        if (geo_) g.add(new THREE.Mesh(geo_, mats[suf]()));
      }
      g.scale.setScalar(ESC_DIJE);
      return new THREE.Group().add(g);
    }
    const g = new THREE.Group();
    const formas = { huella: () => formaHuella(0.52), corazon: () => formaCorazon(0.42), hueso: () => formaHueso(0.55), estrella: () => formaEstrella(0.95) };
    const def = formas[d.forma]();
    const borde = new THREE.Mesh(inflado("dije-" + d.forma, def, 0.014, 0.008, 3), matMetal(d.borde));
    const b = borde.geometry.boundingBox;
    const alto = b.max.y - b.min.y;
    const esmalte = new THREE.Mesh(inflado("dije-" + d.forma, def, 0.014, 0.008, 3), matEsmalte(d.color));
    esmalte.scale.set(0.8, 0.8, 1.15);
    g.add(borde, esmalte);
    g.position.y = -alto / 2;
    const w = new THREE.Group();
    w.add(g);
    return w;
  }

  construirColgantes() {
    const c = this.cfg;
    const ids = (c.dijes || []).filter((id) => byId(this.D.dijes, id));
    const angs = ids.map(() => 0);
    const vivas = new Set(ids);
    for (const [k, h] of this.colgantes) {
      if (vivas.has(k)) continue;
      this.colgantes.delete(k);
      if (this.instant) { this.quitar(h.pivot); continue; }
      const o = h.pivot;
      this.tweens.add(0.25, (p) => o.scale.setScalar(Math.max(0.001, 1 - ease.inCubic(p))), { done: () => this.quitar(o) });
    }
    const { R, rc } = this.m;
    this.pivote = new THREE.Vector3(0, 0, R);
    const rAro = rc + 0.014;
    ids.forEach((id, i) => {
      let h = this.colgantes.get(id);
      if (!h) {
        const pivot = new THREE.Group();
        // argollita que abraza el cordón; el dije cuelga de ella
        const aro = new THREE.Mesh(geo("aro-" + rAro.toFixed(3), () => new THREE.TorusGeometry(rAro, 0.0065, 10, 32)), matMetal(byId(this.D.dijes, id).borde));
        aro.rotation.y = Math.PI / 2;
        aro.position.y = -0.006;
        pivot.add(aro);
        const cuerpo = this.crearDije(byId(this.D.dijes, id));
        cuerpo.position.y = -rAro - 0.004;
        pivot.add(cuerpo);
        this.sombras(pivot);
        pivot.rotation.order = "YXZ";
        h = { pivot, ax: 0, axV: 0, az: angs[i], azV: 0, rest: angs[i], restT: angs[i], th: Math.PI / 2 };
        this.colgantes.set(id, h);
        this.colgGrupo.add(pivot);
        if (!this.instant) {
          pivot.scale.setScalar(0.001);
          h.drop = 0.4;
          this.tweens.add(0.75, (p) => {
            pivot.scale.setScalar(Math.max(0.001, ease.outBack(Math.min(1, p * 1.4))));
            h.drop = 0.4 * (1 - ease.outBounce(p));
          }, { done: () => { h.azV += (Math.random() - 0.5) * 8; h.axV += 3; } });
        }
      }
      h.restT = angs[i];
      h.thT = Math.PI / 2 - (this.sDijes[i] || 0) / R;
    });
    this.ubicarColgantes(0);
  }

  // giro del collar que deja el primer dije de frente (para la vista "dijes")
  yawDije() {
    const h = this.colgantes.values().next().value;
    return h ? h.thT - Math.PI / 2 : null;
  }

  ubicarColgantes(dt) {
    for (const h of this.colgantes.values()) {
      h.rest = dt ? damp(h.rest, h.restT, 6, dt) : h.restT;
      h.th = dt && !this.instant ? damp(h.th, h.thT, 11, dt) : h.thT;
      const r = this.pivote.z;
      h.pivot.position.set(r * Math.cos(h.th), h.drop || 0, r * Math.sin(h.th));
      h.pivot.rotation.set(h.ax, Math.PI / 2 - h.th, h.az);
    }
  }

  /* --------- física de péndulo --------- */
  fisica(dt, w, alfa, t) {
    const g = 9.8, L = 0.22, c = 2.4;
    const r = this.pivote ? this.pivote.z : 1;
    const aOut = w * w * r;
    const aTan = -alfa * r;
    const sub = 3, h = dt / sub;
    for (const p of this.colgantes.values()) {
      const brisa = Math.sin(t * 1.3 + p.rest * 7) * 0.15;
      for (let i = 0; i < sub; i++) {
        const axA = -(g / L) * Math.sin(p.ax) - c * p.axV - (aOut / L) * Math.cos(p.ax);
        const azA = -(g / L) * Math.sin(p.az - p.rest) - c * p.azV + ((aTan + brisa) / L) * Math.cos(p.az);
        p.axV += axA * h; p.azV += azA * h;
        p.ax = clamp(p.ax + p.axV * h, -0.7, 0.45);
        p.az = clamp(p.az + p.azV * h, -1.5, 1.5);
      }
    }
  }

  update(dt, w, alfa, t) {
    this.tweens.update(dt);
    this.ubicarFila(dt);
    this.fisica(dt, w, alfa, t);
    this.ubicarColgantes(dt);
  }

  patear(f = 1) {
    for (const p of this.colgantes.values()) { p.azV += (Math.random() - 0.5) * 10 * f; p.axV += 2 * f; }
  }
}

/* ------------------------------------------------------------------ */
/* Visor: escena, cámara, interacción                                  */
/* ------------------------------------------------------------------ */
const VISTAS = {
  general: { target: [0, -0.25, 0], dist: 5.0, elev: 0.38 },
  talle: { target: [0, -0.25, 0], dist: 5.0, elev: 0.38 },
  cordon: { target: [0, -0.02, 0.8], dist: 2.5, elev: 0.3, yaw: Math.PI },
  letras: { target: [0, -0.03, 0.95], dist: 3.1, elev: 0.12, yaw: 0 },
  cuentas: { target: [0, -0.05, 0.55], dist: 3.5, elev: 0.3, yaw: 0 },
  detalles: { target: [0, -0.05, 0.6], dist: 3.2, elev: 0.26, yaw: 0 },
  dijes: { target: [0, -0.16, 0.98], dist: 2.4, elev: 0.1, yaw: 0 },
  foto: { target: [0, -0.2, 0.1], dist: 3.4, elev: 0.55 },
};

export function soportaWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export async function crearVisor(contenedor, D, { fuente, modelos = "assets/modelos/", texturas = "assets/texturas/" }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const movil = matchMedia("(max-width: 800px)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, movil ? 2 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = false;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "visor-canvas";
  contenedor.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  scene.environmentIntensity = 0.55;

  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 60);

  const key = new THREE.DirectionalLight("#fff4e6", 2.2);
  key.position.set(2.2, 5.5, 3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(movil ? 1024 : 2048, movil ? 1024 : 2048);
  key.shadow.camera.left = -2; key.shadow.camera.right = 2;
  key.shadow.camera.top = 2; key.shadow.camera.bottom = -2;
  key.shadow.camera.near = 1; key.shadow.camera.far = 14;
  key.shadow.bias = -0.0004;
  key.shadow.normalBias = 0.02;
  key.shadow.radius = 5;
  scene.add(key);
  const rim = new THREE.DirectionalLight("#cfe3ff", 1.1);
  rim.position.set(-3, 2.5, -4);
  scene.add(rim);
  scene.add(new THREE.HemisphereLight("#fff8f0", "#d9c3a8", 0.25));


  const [fontData] = await Promise.all([
    fetch(fuente).then((r) => r.json()),
    cargarModelos(modelos).then((m) => { MODELOS = m; }).catch((e) => console.warn("Modelos 3D: uso las formas de respaldo", e)),
    cargarTexturas(texturas, renderer).then((t) => { TEXTURAS = t; }).catch((e) => console.warn("Texturas del cordón no disponibles", e)),
  ]);
  const ctx = { D, fuente: new FontLoader().parse(fontData), gltf: new GLTFLoader() };

  const rig = new THREE.Group();
  scene.add(rig);
  const collar = new Collar(ctx);
  rig.add(collar.group);

  /* ---- estado de cámara y giro ---- */
  const st = {
    yaw: -1.4, yawVel: 2.4, alfa: 0, lastVel: 0,
    vista: "general", yawLock: null, ultimoToque: -10, arrastrando: false,
    elevExtra: 0, zoom: 1,
    target: new THREE.Vector3(0, -0.3, 0), dist: 6.5, elev: 0.5,
    intro: 0,
  };

  function enfocar(nombre) {
    st.vista = VISTAS[nombre] ? nombre : "general";
    const v = VISTAS[st.vista];
    st.yawLock = v.yaw ?? null;
    st.elevExtra = 0;
    st.zoom = 1;
  }

  /* ---- interacción: arrastrar para girar ---- */
  const el = renderer.domElement;
  let px = 0, py = 0, pt = 0, toques = new Map(), pinch0 = 0, zoom0 = 1;
  el.addEventListener("pointerdown", (e) => {
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      pinch0 = Math.hypot(a.x - b.x, a.y - b.y);
      zoom0 = st.zoom;
    }
    st.arrastrando = true;
    px = e.clientX; py = e.clientY; pt = performance.now();
    el.setPointerCapture(e.pointerId);
    contenedor.classList.add("tocado");
  });
  el.addEventListener("pointermove", (e) => {
    if (!toques.has(e.pointerId)) return;
    toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (toques.size === 2) {
      const [a, b] = [...toques.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinch0) st.zoom = clamp(zoom0 * (pinch0 / d), 0.45, 1.4);
      return;
    }
    const now = performance.now();
    const dx = e.clientX - px, dy = e.clientY - py;
    const dtp = Math.max(1, now - pt) / 1000;
    st.yaw += dx * 0.0105;
    st.yawVel = damp(st.yawVel, (dx * 0.0105) / dtp, 18, dtp);
    if (e.pointerType === "mouse") st.elevExtra = clamp(st.elevExtra + dy * 0.004, -0.3, 0.7);
    px = e.clientX; py = e.clientY; pt = now;
    st.ultimoToque = reloj.elapsedTime;
  });
  const soltar = (e) => {
    toques.delete(e.pointerId);
    if (toques.size === 0) { st.arrastrando = false; st.ultimoToque = reloj.elapsedTime; }
    pinch0 = 0;
  };
  el.addEventListener("pointerup", soltar);
  el.addEventListener("pointercancel", soltar);
  el.addEventListener("dblclick", () => { collar.patear(1.2); });

  /* ---- tamaño ---- */
  function ajustar() {
    const w = contenedor.clientWidth, h = contenedor.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  new ResizeObserver(ajustar).observe(contenedor);
  ajustar();

  /* ---- bucle ---- */
  const reloj = new THREE.Clock();
  let visible = true;
  new IntersectionObserver(([e]) => (visible = e.isIntersecting)).observe(contenedor);

  function camara(dt, inst) {
    const v = VISTAS[st.vista];
    const aspecto = camera.aspect || 1;
    const ajusteAspecto = aspecto < 1 ? 1 / Math.pow(aspecto, 0.85) : 1;
    const dist = v.dist * st.zoom * ajusteAspecto;
    const elev = v.elev + st.elevExtra;
    const k = inst ? 1e6 : 3.2;
    st.target.x = damp(st.target.x, v.target[0], k, dt);
    st.target.y = damp(st.target.y, v.target[1], k, dt);
    st.target.z = damp(st.target.z, v.target[2], k, dt);
    st.dist = damp(st.dist, dist, k, dt);
    st.elev = damp(st.elev, elev, k, dt);
    camera.position.set(st.target.x, st.target.y + Math.sin(st.elev) * st.dist, st.target.z + Math.cos(st.elev) * st.dist);
    camera.lookAt(st.target);
  }

  function giro(dt, t) {
    const quieto = t - st.ultimoToque > 2.6;
    if (!st.arrastrando) {
      const lock = st.vista === "dijes" ? collar.yawDije() ?? st.yawLock : st.yawLock;
      if (lock !== null && quieto) {
        const obj = lock + TAU * Math.round((st.yaw - lock) / TAU);
        const acc = 26 * (obj - st.yaw) - 9 * st.yawVel;
        st.yawVel += acc * dt;
      } else if (quieto) {
        st.yawVel = damp(st.yawVel, 0.32, 1.2, dt);
      } else {
        st.yawVel *= Math.exp(-dt * 2.2);
      }
      st.yaw += st.yawVel * dt;
    }
    const a = (st.yawVel - st.lastVel) / Math.max(dt, 1e-3);
    st.alfa = damp(st.alfa, a, 20, dt);
    st.lastVel = st.yawVel;
    rig.rotation.y = st.yaw;
  }

  function frame() {
    requestAnimationFrame(frame);
    const dt = Math.min(reloj.getDelta(), 1 / 30);
    const t = reloj.elapsedTime;
    if (!visible || document.hidden) return;
    giro(dt, t);
    // entrada con flotación
    st.intro = Math.min(1, st.intro + dt / 1.3);
    const e = ease.outBack(st.intro);
    rig.position.y = (1 - e) * 0.9 + Math.sin(t * 1.1) * 0.025;
    rig.scale.setScalar(0.7 + 0.3 * ease.outCubic(st.intro));
    rig.rotation.x = Math.sin(t * 0.7) * 0.025;
    collar.update(dt, st.yawVel, st.alfa, t);
    camara(dt);
    renderer.render(scene, camera);
  }

  /* ---- foto para carrito e inspiración ---- */
  function captura(cfg, w = 480, h = 360) {
    const temp = new Collar(ctx, { instant: true });
    temp.set(cfg);
    temp.update(0.016, 0, 0, 0);
    const yaw0 = rig.rotation.y, pos0 = rig.position.clone(), rot0 = rig.rotation.x, s0 = rig.scale.clone();
    rig.remove(collar.group);
    rig.add(temp.group);
    rig.rotation.set(0, -0.2, 0);
    rig.position.set(0, 0, 0);
    rig.scale.setScalar(1);
    const cam0 = camera.clone();
    const v = VISTAS.foto;
    const aspecto = w / h;
    const c2 = new THREE.PerspectiveCamera(30, aspecto, 0.1, 60);
    c2.position.set(v.target[0], v.target[1] + Math.sin(v.elev) * v.dist, v.target[2] + Math.cos(v.elev) * v.dist);
    c2.lookAt(new THREE.Vector3(...v.target));
    const size = renderer.getSize(new THREE.Vector2());
    const pr = renderer.getPixelRatio();
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    renderer.render(scene, c2);
    const url = renderer.domElement.toDataURL("image/webp", 0.85);
    renderer.setPixelRatio(pr);
    renderer.setSize(size.x, size.y, false);
    rig.remove(temp.group);
    rig.add(collar.group);
    rig.rotation.set(rot0, yaw0, 0);
    rig.position.copy(pos0);
    rig.scale.copy(s0);
    camera.copy(cam0);
    renderer.render(scene, camera);
    return url;
  }

  requestAnimationFrame(frame);

  return {
    set(cfg) { collar.set(cfg); },
    enfocar,
    zoom(f) { st.zoom = clamp(st.zoom * f, 0.45, 1.4); st.ultimoToque = reloj.elapsedTime; },
    festejar() {
      st.ultimoToque = reloj.elapsedTime - 1.4;
      st.yawVel += 11;
      collar.patear(1.5);
    },
    patear() { collar.patear(1); },
    captura,
  };
}
