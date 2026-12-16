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
const col = (hex) => new THREE.Color(hex);

/* ------------------------------------------------------------------ */
/* Materiales                                                          */
/* ------------------------------------------------------------------ */
const METAL = { plateado: "#eef1f5", dorado: "#f5c75e", rosado: "#f3b49f" };
const matCache = new Map();
function matMetal(acabado) {
  const k = "metal-" + acabado;
  if (!matCache.has(k)) {
    const m =
      acabado === "negro"
        ? new THREE.MeshPhysicalMaterial({ color: "#1b1b1d", roughness: 0.42, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.35 })
        : new THREE.MeshPhysicalMaterial({ color: METAL[acabado] || METAL.plateado, metalness: 1, roughness: 0.17 });
    matCache.set(k, m);
  }
  return matCache.get(k);
}
function matGrabado(acabado) {
  const k = "grab-" + acabado;
  if (!matCache.has(k)) {
    const c = acabado === "dorado" ? "#5a3f0b" : acabado === "rosado" ? "#6b3326" : "#2e333b";
    matCache.set(k, new THREE.MeshStandardMaterial({ color: c, metalness: 0.6, roughness: 0.55 }));
  }
  return matCache.get(k);
}
function matEsmalte(hex) {
  const k = "esm-" + hex;
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.08 }));
  }
  return matCache.get(k);
}
function matAcrilico(hex) {
  const k = "acr-" + hex;
  if (!matCache.has(k)) {
    matCache.set(k, new THREE.MeshPhysicalMaterial({ color: hex, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.2 }));
  }
  return matCache.get(k);
}
function matPintura(hex) {
  const k = "pin-" + hex;
  if (!matCache.has(k)) matCache.set(k, new THREE.MeshStandardMaterial({ color: hex, roughness: 0.45 }));
  return matCache.get(k);
}

/* Texturas dibujadas en canvas (estampados y relieve) */
function canvasTex(w, h, draw, srgb = true) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function dibujarHuella(g, x, y, s, rot) {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  g.scale(s, s);
  g.beginPath(); g.ellipse(0, 3, 4.2, 3.4, 0, 0, TAU); g.fill();
  [[-4.2, -2.2], [-1.5, -4.6], [1.6, -4.6], [4.3, -2.2]].forEach(([a, b]) => { g.beginPath(); g.ellipse(a, b, 1.5, 1.9, 0, 0, TAU); g.fill(); });
  g.restore();
}

function texturaCorrea(c) {
  return canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = c.color;
    g.fillRect(0, 0, w, h);
    const b = c.color2 || "#ffffff";
    g.fillStyle = b;
    switch (c.patron) {
      case "rayas":
        for (let x = -h; x < w + h; x += 32) {
          g.beginPath(); g.moveTo(x, h); g.lineTo(x + 14, h); g.lineTo(x + 14 + h * 0.7, 0); g.lineTo(x + h * 0.7, 0); g.fill();
        }
        break;
      case "lunares":
        for (let x = 0; x < w; x += 32) {
          g.beginPath(); g.arc(x + 8, 18, 6, 0, TAU); g.fill();
          g.beginPath(); g.arc(x + 24, 46, 6, 0, TAU); g.fill();
        }
        break;
      case "huellitas":
        for (let x = 0; x < w; x += 64) {
          dibujarHuella(g, x + 16, 22, 2, -0.3);
          dibujarHuella(g, x + 48, 44, 2, 0.35);
        }
        break;
      case "escoces":
        g.globalAlpha = 0.55;
        for (let x = 0; x < w; x += 32) g.fillRect(x + 10, 0, 10, h);
        g.fillRect(0, 22, w, 12);
        g.globalAlpha = 0.7;
        g.fillStyle = "#f3e3a6";
        for (let x = 0; x < w; x += 32) g.fillRect(x + 26, 0, 2, h);
        g.fillRect(0, 50, w, 2);
        g.globalAlpha = 1;
        break;
    }
    // ruido sutil para que no se vea plástico
    const img = g.getImageData(0, 0, w, h);
    for (let i = 0; i < img.data.length; i += 4) {
      const n = (Math.random() - 0.5) * 10;
      img.data[i] += n; img.data[i + 1] += n; img.data[i + 2] += n;
    }
    g.putImageData(img, 0, 0);
    if (c.material === "nylon") {
      g.fillStyle = "rgba(0,0,0,.22)";
      g.fillRect(0, 0, w, 3); g.fillRect(0, h - 3, w, 3);
    }
  });
}

let _relieves;
function relieves() {
  if (_relieves) return _relieves;
  const trama = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 2) { g.fillStyle = x % 4 ? "#9a9a9a" : "#5c5c5c"; g.fillRect(x, 0, 1, h); }
    for (let y = 0; y < h; y += 4) { g.fillStyle = "rgba(0,0,0,.15)"; g.fillRect(0, y, w, 1); }
  }, false);
  const grano = canvasTex(256, 64, (g, w, h) => {
    g.fillStyle = "#808080"; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2600; i++) {
      const v = 100 + Math.random() * 70;
      g.fillStyle = `rgb(${v},${v},${v})`;
      g.beginPath(); g.arc(Math.random() * w, Math.random() * h, Math.random() * 1.4 + 0.3, 0, TAU); g.fill();
    }
  }, false);
  _relieves = { trama, grano };
  return _relieves;
}

function materialCorrea(c, mat) {
  if (mat.forma === "cordon") {
    return new THREE.MeshPhysicalMaterial({
      vertexColors: true, roughness: 0.82, sheen: 0.45, sheenRoughness: 0.5,
      sheenColor: col(c.color).lerp(col("#ffffff"), 0.25), envMapIntensity: 0.7,
    });
  }
  const map = texturaCorrea(c);
  const r = relieves();
  if (c.material === "cuero") {
    return new THREE.MeshPhysicalMaterial({ map, roughness: 0.52, bumpMap: r.grano, bumpScale: 1.4, clearcoat: 0.3, clearcoatRoughness: 0.55 });
  }
  if (c.material === "biothane") {
    return new THREE.MeshPhysicalMaterial({ map, roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.12 });
  }
  return new THREE.MeshPhysicalMaterial({ map, roughness: 0.78, bumpMap: r.trama, bumpScale: 1.2, sheen: 0.7, sheenRoughness: 0.55, sheenColor: "#ffffff" });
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

/* Curva cerrada tipo rectángulo redondeado (para hebillas y pasadores) */
class CurvaRect extends THREE.Curve {
  constructor(A, B, plano = "xy", n = 6) { super(); this.A = A; this.B = B; this.plano = plano; this.n = n; }
  getPoint(t, out = new THREE.Vector3()) {
    const [a, b] = superelipse(t, this.A, this.B, this.n);
    return this.plano === "xy" ? out.set(a, b, 0) : out.set(0, b, a);
  }
}

/* ------------------------------------------------------------------ */
/* Formas 2D de dijes y chapitas                                       */
/* ------------------------------------------------------------------ */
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
function formaLuna(esc = 1) {
  const k = esc;
  const s = new THREE.Shape();
  s.moveTo(0, 0.115 * k);
  s.absarc(0, 0, 0.115 * k, Math.PI / 2, (3 * Math.PI) / 2, false);
  s.quadraticCurveTo(-0.055 * k, 0, 0, 0.115 * k);
  return { shapes: [s], top: 0.11 * k };
}
function formaFlor(esc = 1) {
  const shapes = [];
  for (let i = 0; i < 5; i++) {
    const a = Math.PI / 2 + (i * TAU) / 5;
    const p = new THREE.Shape();
    p.absarc(Math.cos(a) * 0.058 * esc, Math.sin(a) * 0.058 * esc, 0.05 * esc, 0, TAU, false);
    shapes.push(p);
  }
  return { shapes, top: 0.105 * esc };
}
function formaRayo(esc = 1) {
  const pts = [[0.03, 0.13], [-0.075, -0.005], [-0.008, -0.005], [-0.035, -0.13], [0.075, 0.03], [0.008, 0.03]];
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * esc, y * esc)));
  return { shapes: [s], top: 0.12 * esc, x: 0.025 * esc };
}

const FORMAS_CHAPITA = { hueso: formaHueso, corazon: formaCorazon, circulo: formaCirculo, huella: formaHuella };
const FORMAS_DIJE = {
  estrella: () => formaEstrella(1),
  corazon: () => formaCorazon(0.48),
  huesito: () => formaHueso(0.5),
  luna: () => formaLuna(1),
  flor: () => formaFlor(1),
  rayo: () => formaRayo(1),
};

const geoCache = new Map();
function extruir(key, def, depth, bevel) {
  if (geoCache.has(key)) return geoCache.get(key);
  const g = new THREE.ExtrudeGeometry(def.shapes, {
    depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.85,
    bevelSegments: 4, curveSegments: 28,
  });
  g.translate(-(def.x || 0), -def.top, -depth / 2);
  geoCache.set(key, g);
  return g;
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
    this.letras = []; // {obj, ch, th, thT, idx}
    this.colgantes = new Map(); // key -> {pivot, ax, axV, az, azV, x}
    this.cfg = null;
  }

  sombras(o) {
    o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
    return o;
  }

  medidas(cfg) {
    const t = byId(this.D.talles, cfg.talle);
    const correa = byId(this.D.correas, cfg.correa);
    const mat = byId(this.D.materiales, correa.material);
    const R = t.radio, W = t.ancho3d;
    const cordon = mat.forma === "cordon";
    return { t, correa, mat, R, W, cordon, T: 0.045, r0: W * 0.29 };
  }

  set(cfg) {
    const prev = this.cfg;
    this.cfg = JSON.parse(JSON.stringify(cfg));
    const m = this.medidas(cfg);
    const cambioForma = !prev || prev.talle !== cfg.talle || this.medidas(prev).cordon !== m.cordon;
    if (cambioForma) {
      this.m = m;
      this.construirBase(true);
      this.construirCorrea();
      this.construirCierre();
      this.construirLetras(true);
      this.construirColgantes(true);
      if (prev && !this.instant) this.pop(this.group, 0.94);
      return;
    }
    this.m = m;
    if (prev.correa !== cfg.correa) { this.construirCorrea(); if (!this.instant) this.pop(this.correa, 1.04); }
    if (prev.hebilla !== cfg.hebilla) this.construirCierre(true);
    if (prev.letras !== cfg.letras || prev.estiloLetras !== cfg.estiloLetras) this.construirLetras(prev.estiloLetras !== cfg.estiloLetras);
    this.construirColgantes(false, prev);
  }

  pop(obj, desde = 0.9) {
    const s0 = obj.scale.clone();
    this.tweens.add(0.55, (p) => {
      const k = desde + (1 - desde) * ease.outElastic(p);
      obj.scale.set(s0.x * k, s0.y * k, s0.z * k);
    });
  }

  quitar(obj) {
    if (!obj) return;
    obj.parent && obj.parent.remove(obj);
  }

  /* --------- base: limpia todo al cambiar talle o forma --------- */
  construirBase() {
    [this.correa, this.cierre, this.argolla, this.letrasGrupo, this.colgGrupo, this.costura, this.punta].forEach((o) => this.quitar(o));
    this.letras = [];
    this.colgantes.clear();
    this.letrasGrupo = new THREE.Group();
    this.colgGrupo = new THREE.Group();
    this.group.add(this.letrasGrupo, this.colgGrupo);
    this.construirArgolla();
  }

  /* --------- la correa o el cordón --------- */
  construirCorrea() {
    const { R, W, T, r0, cordon, correa, mat } = this.m;
    [this.correa, this.costura, this.punta].forEach((o) => this.quitar(o));
    this.costura = this.punta = null;
    const material = materialCorrea(correa, mat);
    let geo;
    if (cordon) {
      const vueltas = Math.round((TAU * R) / 0.085);
      const c1 = col(correa.color), c2 = col(correa.color2 || correa.color);
      geo = barrido({
        R, segs: vueltas * 7, ring: 22,
        perfil: (u, v) => {
          const ph = v * TAU;
          const bump = Math.cos(3 * ph - TAU * vueltas * u);
          const fibra = Math.cos(18 * ph - TAU * vueltas * 6 * u) * 0.025;
          const r = r0 * (1 + 0.15 * bump + fibra);
          return [r * Math.cos(ph), r * Math.sin(ph)];
        },
        color: (u, v, out) => {
          const ph = v * TAU;
          const fase = (3 * ph - TAU * vueltas * u) / TAU;
          const hebra = ((Math.round(fase) % 3) + 3) % 3;
          const bump = Math.cos(3 * ph - TAU * vueltas * u);
          out.copy(hebra === 1 ? c2 : c1).multiplyScalar(0.42 + 0.58 * Math.pow((bump + 1) / 2, 0.7));
        },
      });
    } else {
      const rep = Math.max(1, Math.round((TAU * R) / (W * 4)));
      geo = barrido({
        R, segs: 260, ring: 36, uvRep: rep,
        perfil: (u, v) => superelipse(v, T / 2, W / 2, 10),
        uvV: (b) => b / W + 0.5,
      });
    }
    this.correa = new THREE.Mesh(geo, material);
    this.sombras(this.correa);
    this.group.add(this.correa);

    if (!cordon && correa.material === "cuero") this.construirCostura();
  }

  construirCostura() {
    const { R, W, T, correa } = this.m;
    const hilo = new THREE.MeshStandardMaterial({ color: correa.color === "#2a2422" ? "#d9c7a7" : "#f4e6cc", roughness: 0.8 });
    const g = new THREE.CapsuleGeometry(0.0045, 0.022, 3, 6);
    g.rotateZ(Math.PI / 2);
    const paso = 0.045;
    const n = Math.floor((TAU * R) / paso);
    const inst = new THREE.InstancedMesh(g, hilo, n * 2);
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(1, 1, 1);
    let k = 0;
    for (let i = 0; i < n; i++) {
      const th = (i / n) * TAU;
      // sin costura bajo la hebilla
      if (Math.abs(((th + Math.PI / 2 + TAU) % TAU) - 0) < 0.2 || Math.abs(((th + Math.PI / 2 + TAU) % TAU) - TAU) < 0.2) continue;
      q.setFromAxisAngle(Y, -th - Math.PI / 2);
      for (const b of [W / 2 - 0.022, -(W / 2 - 0.022)]) {
        const p = new THREE.Vector3((R + T / 2 + 0.001) * Math.cos(th), b, (R + T / 2 + 0.001) * Math.sin(th));
        m4.compose(p, q, s);
        inst.setMatrixAt(k++, m4);
      }
    }
    inst.count = k;
    this.costura = inst;
    this.group.add(inst);
  }

  /* --------- cierre: hebilla, clip o traba (atrás del collar) --------- */
  construirCierre(animar = false) {
    const { R, W, T, r0, cordon, correa, mat } = this.m;
    this.quitar(this.cierre);
    this.quitar(this.punta);
    this.punta = null;
    const h = byId(this.D.hebillas, this.cfg.hebilla);
    const g = new THREE.Group();
    const metal = matMetal(h.acabado);
    const thB = -Math.PI / 2;

    if (cordon || h.tipo === "traba") {
      // traba tipo barril: dos mitades con ranuras
      const rr = r0 * 1.75;
      const cap = new THREE.CapsuleGeometry(rr, 0.11, 8, 24);
      cap.rotateZ(Math.PI / 2);
      [-0.085, 0.085].forEach((x) => {
        const m = new THREE.Mesh(cap, metal);
        m.position.x = x;
        g.add(m);
        [-0.03, 0, 0.03].forEach((dx) => {
          const ring = new THREE.Mesh(new THREE.TorusGeometry(rr * 1.0, 0.004, 6, 32), matMetal(h.acabado));
          ring.rotation.y = Math.PI / 2;
          ring.position.x = x + dx;
          ring.scale.setScalar(1.005);
          g.add(ring);
        });
      });
      const rosca = new THREE.Mesh(new THREE.CylinderGeometry(rr * 0.7, rr * 0.7, 0.04, 24), matGrabado(h.acabado === "negro" ? "plateado" : h.acabado));
      rosca.rotation.z = Math.PI / 2;
      g.add(rosca);
    } else if (h.tipo === "clip") {
      const negro = matMetal("negro");
      const cuerpo = new THREE.Mesh(new RoundedBoxGeometry(0.36, W + 0.06, T + 0.07, 4, 0.03), negro);
      g.add(cuerpo);
      const tapa = new THREE.Mesh(new RoundedBoxGeometry(0.2, W + 0.02, 0.02, 3, 0.008), new THREE.MeshPhysicalMaterial({ color: "#2b2b2e", roughness: 0.6 }));
      tapa.position.set(0.06, 0, (T + 0.07) / 2);
      g.add(tapa);
      const ranura = new THREE.Mesh(new THREE.BoxGeometry(0.008, W + 0.061, T + 0.071), new THREE.MeshBasicMaterial({ color: "#050505" }));
      ranura.position.x = -0.04;
      g.add(ranura);
      [1, -1].forEach((sy) => {
        const boton = new THREE.Mesh(new RoundedBoxGeometry(0.09, 0.025, T + 0.05, 2, 0.008), negro);
        boton.position.set(-0.1, sy * (W / 2 + 0.035), 0);
        g.add(boton);
      });
    } else {
      // hebilla de metal + pasador + punta con agujeros
      const marco = new THREE.Mesh(new THREE.TubeGeometry(new CurvaRect(0.085, W / 2 + 0.035, "xy", 6), 96, 0.017, 12, true), metal);
      marco.position.set(0.04, 0, T / 2 + 0.02);
      g.add(marco);
      const lengua = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, 0.12, 4, 10), metal);
      lengua.rotation.z = Math.PI / 2;
      lengua.position.set(-0.02, 0, T + 0.03);
      g.add(lengua);
      const pasador = new THREE.Mesh(new THREE.TubeGeometry(new CurvaRect(T * 1.4, W / 2 + 0.012, "zy", 6), 64, 0.012, 8, true), materialCorrea(correa, mat));
      pasador.position.set(-0.16, 0, T * 0.6);
      g.add(pasador);

      // punta superpuesta (la parte con agujeros)
      const largo = 0.62;
      const geo = barrido({
        R: R + T * 1.05, th0: thB - 0.08, th1: thB + largo, segs: 70, ring: 32,
        uvRep: (largo * R) / (W * 4),
        perfil: (u, v) => {
          let k = 1;
          const fin = 0.18;
          if (u > 1 - fin) k = Math.sqrt(Math.max(0, 1 - Math.pow((u - (1 - fin)) / fin, 2)));
          if (u < 0.04) k = Math.max(0.05, u / 0.04);
          const [a, b] = superelipse(v, (T / 2) * Math.max(k, 0.3), (W / 2) * k, 10);
          return [a, b];
        },
        uvV: (b) => b / W + 0.5,
      });
      this.punta = this.sombras(new THREE.Mesh(geo, this.correa.material));
      const agujero = new THREE.CylinderGeometry(0.011, 0.011, 0.012, 14);
      agujero.rotateX(Math.PI / 2);
      const oscuro = new THREE.MeshBasicMaterial({ color: "#120d08" });
      for (let i = 0; i < 5; i++) {
        const th = thB + 0.14 + i * 0.075;
        const rr = R + T * 1.05 + T / 2 + 0.001;
        const a = new THREE.Mesh(agujero, oscuro);
        a.position.set(rr * Math.cos(th), 0, rr * Math.sin(th));
        a.rotation.y = Math.PI / 2 - th;
        this.punta.add(a);
        const ojal = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0035, 6, 20), metal);
        ojal.position.copy(a.position);
        ojal.rotation.y = Math.PI / 2 - th;
        this.punta.add(ojal);
      }
      this.group.add(this.punta);
    }

    g.position.set(R * Math.cos(thB), 0, R * Math.sin(thB));
    g.rotation.y = Math.PI / 2 - thB;
    this.cierre = this.sombras(g);
    this.group.add(g);
    if (animar && !this.instant) this.pop(g, 0.6);
  }

  /* --------- argolla delantera de donde cuelgan dijes y chapita --------- */
  construirArgolla() {
    const { R, W, T, r0, cordon } = this.m;
    this.quitar(this.argolla);
    const g = new THREE.Group();
    const acabado = this.acabadoArgolla();
    const metal = matMetal(acabado);
    if (cordon) {
      const rr = r0 * 1.55 + 0.02;
      const anillo = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.011, 10, 48), metal);
      anillo.rotation.y = Math.PI / 2;
      anillo.position.y = -rr + r0 * 0.9;
      g.add(anillo);
      this.pivote = new THREE.Vector3(0, -2 * rr + r0 * 0.9, R);
    } else {
      const rr = W * 0.36 + 0.03;
      const d = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.015, 10, 48, Math.PI), metal);
      d.rotation.z = Math.PI;
      d.position.set(0, -W / 2 + 0.01, T / 2 + 0.018);
      g.add(d);
      this.pivote = new THREE.Vector3(0, -W / 2 + 0.01 - rr, R + T / 2 + 0.018);
    }
    g.position.set(0, 0, R);
    this.argolla = this.sombras(g);
    this.group.add(g);
  }

  acabadoArgolla() {
    const h = this.cfg && byId(this.D.hebillas, this.cfg.hebilla);
    return h && h.acabado !== "negro" ? h.acabado : "plateado";
  }

  /* --------- letras --------- */
  layoutLetras(texto, estilo) {
    const { R, W, T, r0, cordon } = this.m;
    const chars = [...texto];
    let ancho, radio;
    const items = chars.map((ch) => ({ ch }));
    if (estilo.tipo === "cubo") {
      const s = cordon ? 0.15 : W * 0.95;
      ancho = cordon ? s : s * 0.92;
      radio = cordon ? R : R + T / 2 + 0.035;
      items.forEach((it) => (it.w = ch(it.ch) ? ancho * 1.06 : ancho * 0.6));
    } else {
      radio = cordon ? R + r0 * 0.35 : R + T / 2 + 0.03;
      items.forEach((it) => (it.w = ch(it.ch) ? this.anchoLetraMetal(it.ch) + 0.018 : 0.06));
    }
    function ch(c) { return c !== " "; }
    // con dijes en cordón dejamos un hueco central para la argolla
    const hayColg = this.cantidadColgantes() > 0;
    const hueco = cordon && hayColg && items.length ? 0.05 : 0;
    let total = items.reduce((a, it) => a + it.w, 0) + hueco;
    let x = -total / 2;
    const mitad = Math.ceil(items.length / 2);
    items.forEach((it, i) => {
      if (i === mitad && hueco) x += hueco;
      it.th = Math.PI / 2 - (x + it.w / 2) / radio;
      x += it.w;
    });
    return { items, radio };
  }

  cantidadColgantes() {
    const c = this.cfg;
    const ch = byId(this.D.chapitas, c.chapita);
    return (c.dijes || []).length + (ch && ch.forma !== "ninguna" ? 1 : 0);
  }

  anchoLetraMetal(ch) {
    const g = this.geoLetraMetal(ch);
    return g.boundingBox.max.x - g.boundingBox.min.x;
  }

  geoLetraMetal(ch) {
    const { W, cordon } = this.m;
    const size = cordon ? 0.15 : W * 0.78;
    const k = `lm-${ch}-${size.toFixed(3)}`;
    if (!geoCache.has(k)) {
      const g = new TextGeometry(ch, { font: this.ctx.fuente, size, depth: 0.028, curveSegments: 8, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.006, bevelSegments: 3 });
      g.computeBoundingBox();
      const b = g.boundingBox;
      g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2);
      g.computeBoundingBox();
      geoCache.set(k, g);
    }
    return geoCache.get(k);
  }

  crearLetra(ch, estilo, i) {
    const { W, cordon } = this.m;
    const o = new THREE.Group();
    if (ch === " ") return o;
    if (estilo.tipo === "cubo") {
      const s = cordon ? 0.15 : W * 0.95;
      const base = Array.isArray(estilo.base) ? estilo.base[i % estilo.base.length] : estilo.base;
      const kg = `cubo-${s.toFixed(3)}-${cordon}`;
      if (!geoCache.has(kg)) {
        geoCache.set(kg, cordon ? new RoundedBoxGeometry(s, s, s, 3, s * 0.18) : new RoundedBoxGeometry(s * 0.92, W * 1.14, 0.07, 3, 0.02));
      }
      o.add(new THREE.Mesh(geoCache.get(kg), matAcrilico(base)));
      const kt = `lc-${ch}-${s.toFixed(3)}`;
      if (!geoCache.has(kt)) {
        const g = new TextGeometry(ch, { font: this.ctx.fuente, size: s * 0.58, depth: 0.01, curveSegments: 8, bevelEnabled: false });
        g.computeBoundingBox();
        const b = g.boundingBox;
        g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, 0);
        geoCache.set(kt, g);
      }
      const t = new THREE.Mesh(geoCache.get(kt), matPintura(estilo.letra));
      t.position.z = (cordon ? s / 2 : 0.035) - 0.004;
      o.add(t);
    } else {
      o.add(new THREE.Mesh(this.geoLetraMetal(ch), matMetal(estilo.acabado)));
    }
    return this.sombras(o);
  }

  construirLetras(rehacer) {
    const texto = (this.cfg.letras || "").toUpperCase();
    const estilo = byId(this.D.letras.estilos, this.cfg.estiloLetras) || this.D.letras.estilos[0];
    const { items, radio } = this.layoutLetras(texto, estilo);
    this.radioLetras = radio;

    // emparejar letras viejas con nuevas para que las que quedan se deslicen
    const viejas = rehacer ? [] : this.letras.slice();
    if (rehacer) this.letras.forEach((l) => this.sacarLetra(l));
    const nuevas = [];
    items.forEach((it, i) => {
      let mejor = -1, dist = Infinity;
      viejas.forEach((l, j) => {
        if (l && l.ch === it.ch) {
          const d = Math.abs(l.idx - i);
          if (d < dist) { dist = d; mejor = j; }
        }
      });
      if (mejor >= 0 && dist <= 2) {
        const l = viejas[mejor];
        viejas[mejor] = null;
        l.thT = it.th; l.idx = i;
        // los cubos pastel cambian de color según la posición: rehacer si cambia
        nuevas.push(l);
      } else {
        const obj = this.crearLetra(it.ch, estilo, i);
        const l = { obj, ch: it.ch, th: it.th, thT: it.th, idx: i, dy: 0 };
        this.letrasGrupo.add(obj);
        if (!this.instant && it.ch !== " ") {
          obj.scale.setScalar(0.001);
          l.dy = 0.5;
          const delay = rehacer ? i * 0.05 : 0;
          this.tweens.add(0.7, (p) => {
            obj.scale.setScalar(Math.max(0.001, ease.outElastic(p)));
            l.dy = 0.5 * (1 - ease.outBounce(Math.min(1, p * 1.25)));
            l.spin = (1 - ease.outCubic(p)) * 1.2;
          }, { delay });
        }
        nuevas.push(l);
      }
    });
    viejas.forEach((l) => l && this.sacarLetra(l));
    this.letras = nuevas;
    this.ubicarLetras(0, true);
  }

  sacarLetra(l) {
    if (this.instant) return this.quitar(l.obj);
    const o = l.obj;
    const s0 = o.scale.x;
    this.tweens.add(0.22, (p) => {
      o.scale.setScalar(Math.max(0.001, s0 * (1 - ease.inCubic(p))));
      o.position.y += 0.01;
    }, { done: () => this.quitar(o) });
  }

  ubicarLetras(dt, inst) {
    const r = this.radioLetras || this.m.R;
    for (const l of this.letras) {
      l.th = inst && this.instant ? l.thT : dt ? damp(l.th, l.thT, 12, dt) : l.th;
      if (this.instant) l.th = l.thT;
      l.obj.position.set(r * Math.cos(l.th), l.dy || 0, r * Math.sin(l.th));
      l.obj.rotation.set(0, Math.PI / 2 - l.th + (l.spin || 0), 0);
    }
  }

  /* --------- dijes y chapita --------- */
  construirColgantes(rehacer, prev) {
    const c = this.cfg;
    const quiero = [];
    const ch = byId(this.D.chapitas, c.chapita);
    if (ch && ch.forma !== "ninguna") quiero.push({ key: `chapita:${ch.id}:${c.nombre || ""}:${c.telefono || ""}`, tipo: "chapita", item: ch });
    (c.dijes || []).forEach((id) => {
      const d = byId(this.D.dijes, id);
      if (d) quiero.push({ key: `dije:${id}`, tipo: "dije", item: d });
    });
    // en abanico: la chapita al medio y los dijes abiertos a los costados
    const hayChapita = quiero.length && quiero[0].tipo === "chapita";
    const dijesN = quiero.length - (hayChapita ? 1 : 0);
    const angDijes = hayChapita
      ? [-0.62, 0.62, -1.0, 1.0]
      : dijesN === 1 ? [0] : dijesN === 2 ? [-0.28, 0.28] : [0, -0.5, 0.5];
    let k = 0;
    const orden = quiero.map((q) => {
      if (q.tipo === "chapita") return { ...q, x: 0, rest: 0, z: 0 };
      const rest = angDijes[k] ?? 0;
      k++;
      return { ...q, x: Math.sign(rest) * 0.012, rest, z: hayChapita ? 0.024 + k * 0.006 : k * 0.006 };
    });

    const vivas = new Set(orden.map((q) => q.key));
    for (const [k, h] of this.colgantes) {
      if (!vivas.has(k) || rehacer) {
        this.colgantes.delete(k);
        if (this.instant || rehacer) this.quitar(h.pivot);
        else {
          const o = h.pivot;
          this.tweens.add(0.25, (p) => o.scale.setScalar(Math.max(0.001, 1 - ease.inCubic(p))), { done: () => this.quitar(o) });
        }
      }
    }
    // la argolla cambia de color con la hebilla
    if (prev && prev.hebilla !== c.hebilla) this.construirArgolla();

    orden.forEach((q, i) => {
      let h = this.colgantes.get(q.key);
      if (!h) {
        const pivot = new THREE.Group();
        const aro = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 8, 28), matMetal(this.acabadoArgolla()));
        aro.rotation.y = Math.PI / 2;
        aro.position.y = -0.028;
        pivot.add(aro);
        const cuerpo = q.tipo === "chapita" ? this.crearChapita(q.item) : this.crearDije(q.item);
        cuerpo.position.y = -0.05;
        pivot.add(cuerpo);
        this.sombras(pivot);
        h = { pivot, ax: 0, axV: 0, az: q.rest, azV: 0, x: q.x, xT: q.x, z: q.z, rest: q.rest, restT: q.rest };
        this.colgantes.set(q.key, h);
        this.colgGrupo.add(pivot);
        if (!this.instant) {
          pivot.scale.setScalar(0.001);
          h.drop = 0.45;
          this.tweens.add(0.75, (p) => {
            pivot.scale.setScalar(Math.max(0.001, ease.outBack(Math.min(1, p * 1.4))));
            h.drop = 0.45 * (1 - ease.outBounce(p));
          }, { done: () => { h.azV += (Math.random() - 0.5) * 8; h.axV += 3; } });
        }
      }
      h.xT = q.x;
      h.restT = q.rest;
      h.zT = q.z;
    });
    if (!rehacer && prev && this.cantidadColgantesDe(prev) !== this.cantidadColgantes() && this.m.cordon) {
      this.construirLetras(false);
    }
    this.ubicarColgantes(0);
  }

  cantidadColgantesDe(c) {
    const ch = byId(this.D.chapitas, c.chapita);
    return (c.dijes || []).length + (ch && ch.forma !== "ninguna" ? 1 : 0);
  }

  crearChapita(ch) {
    const def = FORMAS_CHAPITA[ch.forma](1);
    const depth = 0.028, bevel = 0.012;
    const g = new THREE.Group();
    g.add(new THREE.Mesh(extruir(`ch-${ch.forma}`, def, depth, bevel), matMetal(ch.acabado)));
    const frente = depth / 2 + bevel - 0.003;
    const cy = -def.top + (def.textoY || 0);
    const nombre = (this.cfg.nombre || "").trim();
    if (nombre) g.add(this.texto(nombre, def.ancho, def.alto, ch.acabado, cy, frente, false));
    const tel = (this.cfg.telefono || "").trim();
    if (tel) g.add(this.texto(tel, def.ancho * 1.05, def.alto * 0.55, ch.acabado, cy, -frente, true));
    return g;
  }

  texto(str, maxW, maxH, acabado, cy, z, dorso) {
    const g = new TextGeometry(str, { font: this.ctx.fuente, size: 0.1, depth: 0.006, curveSegments: 6, bevelEnabled: false });
    g.computeBoundingBox();
    const b = g.boundingBox;
    g.translate(-(b.max.x + b.min.x) / 2, -(b.max.y + b.min.y) / 2, 0);
    const k = Math.min(maxW / (b.max.x - b.min.x), maxH / (b.max.y - b.min.y));
    const m = new THREE.Mesh(g, matGrabado(acabado));
    m.scale.set(k, k, 1);
    m.position.set(0, cy, z);
    if (dorso) m.rotation.y = Math.PI;
    return m;
  }

  crearDije(d) {
    const g = new THREE.Group();
    const mat = d.acabado ? matMetal(d.acabado) : matEsmalte(d.color);
    if (d.forma === "cascabel") {
      const r = 0.085;
      const esfera = new THREE.Mesh(new THREE.SphereGeometry(r, 40, 28), mat);
      esfera.position.y = -r;
      g.add(esfera);
      const oscuro = new THREE.MeshStandardMaterial({ color: "#1a1206", roughness: 0.6 });
      const ranura = new THREE.Mesh(new THREE.CapsuleGeometry(0.009, r * 0.9, 4, 10), oscuro);
      ranura.rotation.z = Math.PI / 2;
      ranura.position.set(0, -r * 1.42, r * 0.71);
      g.add(ranura);
      const agujero = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 8), oscuro);
      agujero.position.set(0, -r * 1.62, r * 0.62);
      g.add(agujero);
      const linea = new THREE.Mesh(new THREE.TorusGeometry(r * 1.002, 0.004, 6, 40), mat);
      linea.rotation.x = Math.PI / 2;
      linea.position.y = -r;
      g.add(linea);
    } else {
      const def = FORMAS_DIJE[d.forma]();
      g.add(new THREE.Mesh(extruir(`dj-${d.forma}`, def, 0.022, 0.01), mat));
      if (d.forma === "flor") {
        const centro = new THREE.Mesh(new THREE.SphereGeometry(0.034, 24, 16), matEsmalte("#f6c945"));
        centro.scale.z = 0.7;
        centro.position.set(0, -def.top, 0.02);
        g.add(centro);
      }
    }
    if (d.modelo) this.cargarModelo(d, g);
    return g;
  }

  // Si el dije tiene un .glb propio, reemplaza la forma generada
  cargarModelo(d, g) {
    this.ctx.gltf.loadAsync(d.modelo).then((gl) => {
      const m = gl.scene;
      const box = new THREE.Box3().setFromObject(m);
      const size = box.getSize(new THREE.Vector3());
      const k = 0.24 / Math.max(size.x, size.y, size.z);
      m.scale.setScalar(k);
      const c = box.getCenter(new THREE.Vector3());
      m.position.set(-c.x * k, -box.max.y * k, -c.z * k);
      g.clear();
      g.add(this.sombras(m));
    }).catch(() => {});
  }

  ubicarColgantes(dt) {
    for (const h of this.colgantes.values()) {
      h.x = dt ? damp(h.x, h.xT, 10, dt) : h.xT;
      h.rest = dt ? damp(h.rest, h.restT, 6, dt) : h.restT;
      h.z = dt ? damp(h.z, h.zT ?? h.z, 10, dt) : h.zT ?? h.z;
      h.pivot.position.set(this.pivote.x + h.x, this.pivote.y + (h.drop || 0), this.pivote.z + h.z);
      h.pivot.rotation.set(h.ax, 0, h.az);
    }
  }

  /* --------- física de péndulo --------- */
  fisica(dt, w, alfa, t) {
    const g = 9.8, L = 0.3, c = 2.2;
    const r = this.pivote ? this.pivote.z : 1;
    const aOut = w * w * r;
    const aTan = -alfa * r;
    const sub = 3, h = dt / sub;
    for (const p of this.colgantes.values()) {
      const brisa = Math.sin(t * 1.3 + p.x * 20) * 0.15;
      for (let i = 0; i < sub; i++) {
        const axA = -(g / L) * Math.sin(p.ax) - c * p.axV - (aOut / L) * Math.cos(p.ax);
        const azA = -(g / L) * Math.sin(p.az - p.rest) - c * p.azV + ((aTan + brisa) / L) * Math.cos(p.az);
        p.axV += axA * h; p.azV += azA * h;
        p.ax = clamp(p.ax + p.axV * h, -0.7, 0.45);
        p.az = clamp(p.az + p.azV * h, -1.6, 1.6);
      }
    }
  }

  update(dt, w, alfa, t) {
    this.tweens.update(dt);
    this.ubicarLetras(dt);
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
  general: { target: [0, -0.3, 0], dist: 5.1, elev: 0.36 },
  talle: { target: [0, -0.3, 0], dist: 5.1, elev: 0.36 },
  correa: { target: [0, -0.18, 0], dist: 4.3, elev: 0.42 },
  cierre: { target: [0, -0.02, 0.85], dist: 2.4, elev: 0.3, yaw: Math.PI },
  letras: { target: [0, -0.04, 0.9], dist: 2.5, elev: 0.14, yaw: 0 },
  dijes: { target: [0, -0.42, 0.9], dist: 2.7, elev: 0.12, yaw: 0 },
  chapita: { target: [0, -0.4, 0.95], dist: 2.45, elev: 0.08, yaw: 0 },
  foto: { target: [0, -0.3, 0], dist: 4.7, elev: 0.42 },
};

export function soportaWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

export async function crearVisor(contenedor, D, { fuente }) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  const movil = matchMedia("(max-width: 800px)").matches;
  renderer.setPixelRatio(Math.min(devicePixelRatio, movil ? 2 : 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.className = "visor-canvas";
  contenedor.appendChild(renderer.domElement);

  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.035).texture;
  scene.environmentIntensity = 0.9;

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
  scene.add(new THREE.HemisphereLight("#fff8f0", "#d9c3a8", 0.35));

  const piso = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), new THREE.ShadowMaterial({ opacity: 0.13 }));
  piso.rotation.x = -Math.PI / 2;
  piso.position.y = -1.32;
  piso.receiveShadow = true;
  scene.add(piso);

  const fontData = await (await fetch(fuente)).json();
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
      if (st.yawLock !== null && quieto) {
        const obj = st.yawLock + TAU * Math.round((st.yaw - st.yawLock) / TAU);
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
    rig.rotation.set(0, -0.55, 0);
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
