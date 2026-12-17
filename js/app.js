import { crearVisor, soportaWebGL } from "./visor3d.bundle.js";

const D = window.SR_BIGOTES;
const $ = (s) => document.querySelector(s);
const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: D.tienda.moneda, maximumFractionDigits: 0 });
const fmt = (n) => money.format(n);
const byId = (list, id) => list.find((x) => x.id === id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LS_CART = "srb-carrito-v3";
const LS_CFG = "srb-armado-v3";
const FUENTE = "assets/fonts/fredoka-bold.typeface.json";

const PASOS = [
  { id: "letras", titulo: "Nombre", vista: "letras" },
  { id: "cordon", titulo: "Cordón", vista: "cordon" },
  { id: "cuentas", titulo: "Cuentas", vista: "cuentas" },
  { id: "dijes", titulo: "Dije", vista: "dijes" },
  { id: "talle", titulo: "Talle", vista: "talle" },
];

const BASE = { talle: "S", cordon: D.cordones[0].id, letras: "", estiloLetras: D.letras.estilos[0].id, paleta: D.paletas[0].id, detalles: [], dijes: [] };

/* ---------------- Estado ---------------- */
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let carrito = leer(LS_CART, []);
let cfg = Object.assign({}, BASE, D.sugeridos[0] ? D.sugeridos[0].config : {}, leer(LS_CFG, {}));
let paso = 0;
let tabTipo = null;
let visor = null;

function guardar() {
  try {
    localStorage.setItem(LS_CART, JSON.stringify(carrito));
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));
  } catch {
    try { localStorage.setItem(LS_CART, JSON.stringify(carrito.map((it) => ({ ...it, foto: null })))); } catch {}
  }
}

/* ---------------- Stock ---------------- */
const soloLetras = (s) => (s || "").toUpperCase().replace(/[^A-ZÑ0-9 ]/g, "");
const contarLetras = (s) => [...soloLetras(s)].filter((c) => c !== " ").length;

// cuántas unidades de algo ya están reservadas en el carrito
function usado(tipo, id, talle) {
  return carrito.reduce((acc, it) => {
    const c = it.cfg;
    let n = 0;
    if (tipo === "cordon") n = c.cordon === id && c.talle === talle ? 1 : 0;
    else if (tipo === "paleta") n = c.paleta === id ? 1 : 0;
    else if (tipo === "detalle") n = (c.detalles || []).filter((d) => d === id).length;
    else if (tipo === "dije") n = (c.dijes || []).filter((d) => d === id).length;
    return acc + n * it.cant;
  }, 0);
}
function disponible(tipo, id, talle) {
  if (tipo === "cordon") return (byId(D.cordones, id).stock[talle] || 0) - usado("cordon", id, talle);
  const lista = { paleta: D.paletas, detalle: D.detalles, dije: D.dijes }[tipo];
  return byId(lista, id).stock - usado(tipo, id);
}
const hayStockTalle = (t) => D.cordones.some((c) => disponible("cordon", c.id, t) > 0);

function stockLetra(estiloId, ch) {
  const e = byId(D.letras.estilos, estiloId);
  const base = e.stock[ch] ?? e.stock._resto ?? 0;
  const enCarrito = carrito.reduce((a, it) => a + (it.cfg.estiloLetras === estiloId ? [...soloLetras(it.cfg.letras)].filter((c) => c === ch).length * it.cant : 0), 0);
  return base - enCarrito;
}
function letrasSinStock(c = cfg) {
  const cuenta = {};
  for (const ch of soloLetras(c.letras)) if (ch !== " ") cuenta[ch] = (cuenta[ch] || 0) + 1;
  return Object.entries(cuenta).filter(([ch, n]) => stockLetra(c.estiloLetras, ch) < n).map(([ch]) => ch);
}

function normalizar() {
  if (!byId(D.talles, cfg.talle) || !hayStockTalle(cfg.talle)) cfg.talle = (D.talles.find((t) => hayStockTalle(t.id)) || D.talles[0]).id;
  const co = byId(D.cordones, cfg.cordon);
  if (!co || disponible("cordon", co.id, cfg.talle) <= 0) {
    const tipo = co ? co.tipo : D.tiposCordon[0].id;
    cfg.cordon = (D.cordones.find((x) => x.tipo === tipo && disponible("cordon", x.id, cfg.talle) > 0) ||
      D.cordones.find((x) => disponible("cordon", x.id, cfg.talle) > 0) || D.cordones[0]).id;
  }
  if (!byId(D.letras.estilos, cfg.estiloLetras)) cfg.estiloLetras = D.letras.estilos[0].id;
  cfg.letras = soloLetras(cfg.letras).slice(0, D.letras.max);
  const pa = byId(D.paletas, cfg.paleta);
  if (!pa || disponible("paleta", pa.id) <= 0) cfg.paleta = (D.paletas.find((p) => disponible("paleta", p.id) > 0) || D.paletas[0]).id;
  cfg.detalles = [...new Set(cfg.detalles || [])].filter((id) => byId(D.detalles, id) && disponible("detalle", id) > 0).slice(0, D.maxDetalles);
  cfg.dijes = [...new Set(cfg.dijes || [])].filter((id) => byId(D.dijes, id) && disponible("dije", id) > 0).slice(0, D.maxDijes);
  if (!tabTipo) tabTipo = byId(D.cordones, cfg.cordon).tipo;
}

function precio(c = cfg) {
  let p = byId(D.cordones, c.cordon).precio + byId(D.talles, c.talle).extra;
  p += contarLetras(c.letras) * byId(D.letras.estilos, c.estiloLetras).precioLetra;
  p += byId(D.paletas, c.paleta).precio;
  p += (c.detalles || []).reduce((a, id) => a + byId(D.detalles, id).precio, 0);
  p += (c.dijes || []).reduce((a, id) => a + byId(D.dijes, id).precio, 0);
  return p;
}

/* ---------------- Íconos ---------------- */
const svg = (inner, vb = "0 0 40 28") => `<svg viewBox="${vb}" aria-hidden="true">${inner}</svg>`;
const GRAD = `<defs><radialGradient id="brillo" cx=".35" cy=".3" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".85"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>`;

// una cuenta dibujada chiquita (para paletas y detalles)
function cuentaSVG(c, x, y, r) {
  const sh = `<circle cx="${x}" cy="${y}" r="${r}" fill="url(#brillo)"/>`;
  switch (c.tipo) {
    case "pony": return `<rect x="${x - r}" y="${y - r * 1.05}" width="${r * 2}" height="${r * 2.1}" rx="${r * 0.75}" fill="${c.color}" stroke="rgba(0,0,0,.1)"/>${sh}`;
    case "corazon": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.08)"/><path transform="translate(${x} ${y + r * 0.1}) scale(${r / 11})" fill="${c.color2}" d="M0 7C-9 1-7-6-3-6c2 0 3 1.3 3 2.6C0-4.7 1-6 3-6c4 0 6 7-3 13z"/>`;
    case "flor": return [0, 60, 120, 180, 240, 300].map((a) => `<ellipse cx="${x}" cy="${y - r * 0.55}" rx="${r * 0.4}" ry="${r * 0.55}" fill="${c.color}" stroke="rgba(0,0,0,.08)" transform="rotate(${a} ${x} ${y})"/>`).join("") + `<circle cx="${x}" cy="${y}" r="${r * 0.38}" fill="${c.color2}"/>`;
    case "carita": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.1)"/><circle cx="${x - r * 0.35}" cy="${y - r * 0.2}" r="${r * 0.13}" fill="${c.color2}"/><circle cx="${x + r * 0.35}" cy="${y - r * 0.2}" r="${r * 0.13}" fill="${c.color2}"/><path d="M${x - r * 0.45} ${y + r * 0.2}q${r * 0.45} ${r * 0.45} ${r * 0.9} 0" fill="none" stroke="${c.color2}" stroke-width="${r * 0.16}" stroke-linecap="round"/>`;
    case "estrella": return `<path transform="translate(${x} ${y}) scale(${r / 10})" fill="${c.color}" stroke="rgba(0,0,0,.12)" stroke-linejoin="round" d="M0-10 2.9-4 9.5-3.1 4.7 1.5 5.9 8.1 0 5 -5.9 8.1-4.7 1.5-9.5-3.1-2.9-4z"/>`;
    case "pelota": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.1)"/><path d="M${x - r * 0.55} ${y - r * 0.8}q${r * 0.5} ${r * 0.8} 0 ${r * 1.6}M${x + r * 0.55} ${y - r * 0.8}q${-r * 0.5} ${r * 0.8} 0 ${r * 1.6}" fill="none" stroke="${c.color2}" stroke-width="${r * 0.14}" stroke-dasharray="${r * 0.2} ${r * 0.12}"/>`;
    case "mono": return `<path transform="translate(${x} ${y}) scale(${r / 10})" fill="${c.color}" stroke="rgba(0,0,0,.12)" d="M0 0C-4-6-11-8-11-2S-4 6 0 0C4 6 11 4 11-2S4-6 0 0z"/><circle cx="${x}" cy="${y}" r="${r * 0.25}" fill="${c.color}" stroke="rgba(0,0,0,.15)"/>`;
    case "tenis": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.1)"/><path d="M${x - r * 0.95} ${y - r * 0.3}q${r * 0.95} ${r * 0.75} ${r * 1.9} 0M${x - r * 0.95} ${y + r * 0.3}" fill="none" stroke="${c.color2}" stroke-width="${r * 0.16}"/><path d="M${x - r * 0.7} ${y - r * 0.75}q${r * 0.7} ${r * 0.6} ${r * 1.4} 0" fill="none" stroke="${c.color2}" stroke-width="${r * 0.16}" transform="rotate(180 ${x} ${y})"/>${sh}`;
    case "basquet": return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.12)"/><path d="M${x - r} ${y}h${r * 2}M${x} ${y - r}v${r * 2}M${x - r * 0.7} ${y - r * 0.7}q${r * 0.45} ${r * 0.7} 0 ${r * 1.4}M${x + r * 0.7} ${y - r * 0.7}q${-r * 0.45} ${r * 0.7} 0 ${r * 1.4}" fill="none" stroke="${c.color2}" stroke-width="${r * 0.1}"/>${sh}`;
    case "rugby": return `<ellipse cx="${x}" cy="${y}" rx="${r * 1.05}" ry="${r * 0.72}" fill="${c.color}" stroke="rgba(0,0,0,.12)"/><path d="M${x - r * 0.4} ${y}h${r * 0.8}${[-0.25, 0, 0.25].map((k) => `M${x + r * k} ${y - r * 0.15}v${r * 0.3}`).join("")}" stroke="${c.color2}" stroke-width="${r * 0.1}" stroke-linecap="round"/>${sh}`;
    case "osito": return `<g fill="${c.color}" fill-opacity=".85" stroke="rgba(0,0,0,.12)"><circle cx="${x - r * 0.55}" cy="${y - r * 0.75}" r="${r * 0.3}"/><circle cx="${x + r * 0.55}" cy="${y - r * 0.75}" r="${r * 0.3}"/><circle cx="${x}" cy="${y - r * 0.35}" r="${r * 0.6}"/><ellipse cx="${x}" cy="${y + r * 0.45}" rx="${r * 0.65}" ry="${r * 0.6}"/></g>${sh}`;
    case "conejo": return `<g fill="${c.color}" stroke="rgba(0,0,0,.12)"><ellipse cx="${x - r * 0.32}" cy="${y - r * 0.7}" rx="${r * 0.22}" ry="${r * 0.5}"/><ellipse cx="${x + r * 0.32}" cy="${y - r * 0.7}" rx="${r * 0.22}" ry="${r * 0.5}"/><circle cx="${x}" cy="${y + r * 0.15}" r="${r * 0.7}"/></g><circle cx="${x - r * 0.25}" cy="${y + r * 0.05}" r="${r * 0.08}" fill="#2b2118"/><circle cx="${x + r * 0.25}" cy="${y + r * 0.05}" r="${r * 0.08}" fill="#2b2118"/>`;
    case "perla": return `<circle cx="${x}" cy="${y}" r="${r * 0.9}" fill="${c.color}" stroke="rgba(0,0,0,.08)"/>${sh}`;
    default: return `<circle cx="${x}" cy="${y}" r="${r}" fill="${c.color}" stroke="rgba(0,0,0,.1)"/>${sh}`;
  }
}
function icPaleta(p) {
  const seq = [p.cuentas[0], p.espaciador, p.cuentas[1], p.cuentas[2], p.espaciador, p.cuentas[3]].filter(Boolean);
  const w = 14 + seq.length * 15;
  return svg(GRAD + `<path d="M2 15h${w}" stroke="#d8c9ae" stroke-width="1.5"/>` + seq.map((c, i) => cuentaSVG(c, 12 + i * 15, 15, 6.4)).join(""), `0 0 ${w + 6} 30`);
}
const icDetalle = (d) => svg(GRAD + `<path d="M0 14h40" stroke="#d8c9ae" stroke-width="1.4"/>` + cuentaSVG(d, 20, 14, 10.5));

const DIJE_FORMA = {
  huella: `<ellipse cx="20" cy="20" rx="7.8" ry="6.6"/><circle cx="11.5" cy="12.5" r="3.3"/><circle cx="16.8" cy="7.6" r="3.3"/><circle cx="23.2" cy="7.6" r="3.3"/><circle cx="28.5" cy="12.5" r="3.3"/>`,
  corazon: `<path d="M20 26C6 17 8 4 15 4c3 0 5 2 5 4 0-2 2-4 5-4 7 0 9 13-5 22z"/>`,
  hueso: `<path d="M9 15a4.5 4.5 0 1 1 3.5-6h15a4.5 4.5 0 1 1 3.5 6 4.5 4.5 0 1 1-3.5 6h-15A4.5 4.5 0 1 1 9 15z"/>`,
  estrella: `<path d="M20 3l3.3 7 7.6.9-5.6 5.2 1.5 7.5L20 20l-6.8 3.6 1.5-7.5L9.1 10.9l7.6-.9z"/>`,
};
const PETALOS = (n, rx, ry, d) => Array.from({ length: n }, (_, i) => `<ellipse cx="20" cy="${15 - d}" rx="${rx}" ry="${ry}" transform="rotate(${(360 / n) * i} 20 15)"/>`).join("");
Object.assign(DIJE_FORMA, {
  margarita: (d) => `${PETALOS(8, 3.2, 5.2, 6.5)}<circle cx="20" cy="15" r="4.2" fill="${d.color2}"/>`,
  medalla: (d) => `<circle cx="20" cy="15" r="11"/><path fill="${d.color2}" stroke="none" d="M20 21C12 16 13.5 9 17 9c1.6 0 3 1 3 2.2 0-1.2 1.4-2.2 3-2.2 3.5 0 5 7-3 12z"/>`,
  sandia: (d) => `<path fill="${d.color2}" d="M6 8h28L20 27z"/><path d="M9 9.5h22L20 24.5z" stroke="none"/>${[[15, 12], [20, 13], [25, 12], [20, 17]].map(([a, b]) => `<ellipse cx="${a}" cy="${b}" rx=".9" ry="1.4" fill="${d.color3}" stroke="none"/>`).join("")}`,
  flor: (d) => `${PETALOS(5, 4.6, 5.4, 6)}<circle cx="20" cy="15" r="3.6" fill="${d.color2}"/>`,
  girasol: (d) => `${PETALOS(12, 2.6, 4.6, 8)}<circle cx="20" cy="15" r="6.6" fill="${d.color2}"/><g fill="${d.color3}" stroke="none"><circle cx="17.6" cy="13.6" r="1"/><circle cx="22.4" cy="13.6" r="1"/></g><path d="M17 16.6q3 2.6 6 0" fill="none" stroke="${d.color3}" stroke-width="1.1" stroke-linecap="round"/>`,
  huellar: (d) => `<ellipse cx="20" cy="17" rx="11" ry="10"/><g fill="${d.color2}" stroke="none"><ellipse cx="20" cy="20" rx="4.6" ry="3.8"/><circle cx="14.2" cy="14" r="2"/><circle cx="18" cy="11" r="2"/><circle cx="22" cy="11" r="2"/><circle cx="25.8" cy="14" r="2"/></g>`,
});
DIJE_FORMA.corazonr = DIJE_FORMA.corazon;
DIJE_FORMA.estrellar = DIJE_FORMA.estrella;
const DIJE_RESINA = new Set(["flor", "girasol", "huellar", "corazonr", "estrellar"]);
const METAL = { dorado: "#d9ad45", plateado: "#c3c9d2" };
const icDije = (d) => {
  const f = DIJE_FORMA[d.forma] || DIJE_FORMA.huella;
  const borde = DIJE_RESINA.has(d.forma) ? "rgba(0,0,0,.14)" : METAL[d.borde] || METAL.dorado;
  return svg(`<g fill="${d.color}" stroke="${borde}" stroke-width="${DIJE_RESINA.has(d.forma) ? 0.8 : 2.2}" stroke-linejoin="round">${typeof f === "function" ? f(d) : f}</g>`);
};

function icEstilo(e) {
  return svg(["A", "B", "C"].map((l, i) => `<text x="${8 + i * 12}" y="21" font-size="17" font-weight="700" text-anchor="middle" fill="${e.colores[i % e.colores.length]}" font-family="Fredoka, Nunito, sans-serif" stroke="rgba(0,0,0,.18)" stroke-width=".6" paint-order="stroke">${l}</text>`).join(""));
}

const etiqueta = (n, unidad = "") => (n <= 0 ? `<span class="badge out">Agotado</span>` : n <= 3 ? `<span class="badge low">¡Quedan ${n}${unidad}!</span>` : "");

function tarjeta({ attr, id, on, disabled, ic, nombre, precio: p, nota, stock, check, ancha }) {
  return `<button type="button" class="card ${on ? "on" : ""} ${ancha ? "wide" : ""}" data-${attr}="${id}" ${disabled ? "disabled" : ""} aria-pressed="${!!on}">
    ${check ? `<span class="check" aria-hidden="true">✓</span>` : ""}
    <span class="card-ic">${ic}</span>
    <span class="card-name">${esc(nombre)}</span>
    <span class="card-price">${nota ?? (p ? "+" + fmt(p) : "Incluido")}</span>
    ${stock ?? ""}
  </button>`;
}

/* ---------------- Pasos ---------------- */
function resumen(c = cfg) {
  const co = byId(D.cordones, c.cordon);
  const est = byId(D.letras.estilos, c.estiloLetras);
  const pa = byId(D.paletas, c.paleta);
  const t = byId(D.talles, c.talle);
  const n = contarLetras(c.letras);
  const filas = [
    [`${byId(D.tiposCordon, co.tipo).nombre} ${co.nombre.toLowerCase()}`, co.precio],
    n ? [`"${soloLetras(c.letras).trim()}" en letras ${est.nombre.toLowerCase()}`, n * est.precioLetra] : null,
    [`Cuentas ${pa.nombre.toLowerCase()}`, pa.precio],
    ...(c.detalles || []).map((id) => { const d = byId(D.detalles, id); return [`${d.nombre} (par)`, d.precio]; }),
    ...(c.dijes || []).map((id) => { const d = byId(D.dijes, id); return [`Dije ${d.nombre.toLowerCase()}`, d.precio]; }),
    t.extra ? [`Talle ${t.nombre}`, t.extra] : null,
  ].filter(Boolean);
  return `<div class="resumen"><h4>Tu collar</h4><ul>${filas.map(([a, b]) => `<li><span>${esc(a)}</span><b>${fmt(b)}</b></li>`).join("")}</ul>
    <p class="resumen-total"><span>Total</span><b>${fmt(precio(c))}</b></p></div>`;
}

function pasoTalle() {
  const t = byId(D.talles, cfg.talle);
  return `<h3 class="q">¿Qué talle usa?</h3>
  <div class="grid grid-talles">${D.talles.map((x) => `<button type="button" class="chip ${cfg.talle === x.id ? "on" : ""}" data-talle="${x.id}" ${hayStockTalle(x.id) ? "" : "disabled"} aria-pressed="${cfg.talle === x.id}">
      <b>${x.nombre}</b><small>${x.cuello}</small></button>`).join("")}</div>
  <p class="hint">${t.para}${t.extra ? ` · +${fmt(t.extra)}` : ""}. Se ajusta con nudo corredizo. <a href="#medTitulo">¿Cómo medir?</a></p>
  ${resumen()}`;
}

function pasoCordon() {
  const tipo = byId(D.tiposCordon, tabTipo);
  const lista = D.cordones.filter((c) => c.tipo === tabTipo);
  const sel = byId(D.cordones, cfg.cordon);
  return `<h3 class="q">Cordón</h3>
  <div class="tabs" role="tablist">${D.tiposCordon.map((m) => `<button type="button" role="tab" class="tab ${tabTipo === m.id ? "on" : ""}" aria-selected="${tabTipo === m.id}" data-tipo="${m.id}">${m.nombre}</button>`).join("")}</div>
  <div class="grid grid-sw">${lista.map((c) => {
    const n = disponible("cordon", c.id, cfg.talle);
    const bg = c.tipo === "paracord"
      ? `background: repeating-linear-gradient(55deg, ${c.color} 0 5px, color-mix(in srgb, ${c.color} 78%, #000) 5px 7px)`
      : `background: repeating-linear-gradient(-35deg, ${c.color} 0 3px, color-mix(in srgb, ${c.color} 86%, #000) 3px 4px)`;
    return `<button type="button" class="swatch ${cfg.cordon === c.id ? "on" : ""}" data-cordon="${c.id}" ${n > 0 ? "" : "disabled"} aria-pressed="${cfg.cordon === c.id}" aria-label="${esc(c.nombre)}${n > 0 ? "" : ", agotado"}">
      <span class="sw ${c.tipo}" style="${bg}"></span><span class="sw-name">${esc(c.nombre)}</span>${etiqueta(n)}</button>`;
  }).join("")}</div>
  <p class="hint">${tipo.detalle}${sel.tipo === tabTipo ? ` · ${fmt(sel.precio)}` : ` · No quedan en talle ${cfg.talle}`}</p>`;
}

function estadoLetras() {
  const texto = soloLetras(cfg.letras);
  if (!texto.trim()) return `<p class="hint">Escribí el nombre de tu mascota: lo enhebramos en letras burbuja.</p>`;
  const faltan = letrasSinStock();
  const est = byId(D.letras.estilos, cfg.estiloLetras);
  let k = 0;
  return `<div class="letter-row">${[...texto].map((c) => c === " " ? `<span class="lt sp"></span>`
      : `<span class="lt ${faltan.includes(c) ? "bad" : ""}" style="--c:${est.colores[k++ % est.colores.length]}">${c}</span>`).join("")}</div>
  <p class="hint ${faltan.length ? "warn" : ""}">${faltan.length
      ? `No nos quedan <b>${faltan.join(", ")}</b> en ${est.nombre.toLowerCase()}. Probá otro color.`
      : `${contarLetras(texto)} letras × ${fmt(est.precioLetra)}`}</p>`;
}

function pasoLetras() {
  return `<h3 class="q">¿Cómo se llama?</h3>
  <label class="field">
    <span>Nombre de tu mascota (hasta ${D.letras.max} letras)</span>
    <input type="text" id="inLetras" value="${esc(cfg.letras)}" maxlength="${D.letras.max}" placeholder="Ej: LOLA" autocapitalize="characters" autocomplete="off" spellcheck="false">
  </label>
  <div id="letrasEstado">${estadoLetras()}</div>
  <h3 class="q sub">Color de las letras</h3>
  <div class="grid grid-cards">${D.letras.estilos.map((e) => tarjeta({
    attr: "estilo", id: e.id, on: cfg.estiloLetras === e.id, ic: icEstilo(e), nombre: e.nombre, nota: `${fmt(e.precioLetra)} c/u`,
  })).join("")}</div>`;
}

function pasoCuentas() {
  return `<h3 class="q">Elegí las cuentas</h3>
  <div class="grid grid-paletas">${D.paletas.map((p) => {
    const n = disponible("paleta", p.id);
    return tarjeta({ attr: "paleta", id: p.id, on: cfg.paleta === p.id, disabled: n <= 0, ic: icPaleta(p), nombre: p.nombre, precio: p.precio, stock: etiqueta(n), ancha: true });
  }).join("")}</div>
  <p class="hint">Van entre las letras y a los costados.</p>
  ${bloqueDetalles()}`;
}

function bloqueDetalles() {
  const n = cfg.detalles.length;
  return `<h3 class="q sub">Detalles <small>opcional · ${n}/${D.maxDetalles}</small></h3>
  <div class="grid grid-cards">${D.detalles.map((d) => {
    const on = cfg.detalles.includes(d.id);
    const libre = disponible("detalle", d.id);
    return tarjeta({ attr: "detalle", id: d.id, on, check: on, disabled: (!on && libre <= 0) || (!on && n >= D.maxDetalles), ic: icDetalle(d), nombre: d.nombre, nota: `+${fmt(d.precio)} el par`, stock: etiqueta(libre, " pares") });
  }).join("")}</div>
  <p class="hint">Van de a par, una de cada lado. Tocá para sumar o sacar.</p>`;
}

function pasoDijes() {
  const n = cfg.dijes.length;
  return `<h3 class="q">Dije colgante <small>opcional · ${n}/${D.maxDijes}</small></h3>
  <div class="grid grid-cards">${D.dijes.map((d) => {
    const on = cfg.dijes.includes(d.id);
    const libre = disponible("dije", d.id);
    return tarjeta({ attr: "dije", id: d.id, on, check: on, disabled: (!on && libre <= 0) || (!on && n >= D.maxDijes), ic: icDije(d), nombre: d.nombre, precio: d.precio, stock: etiqueta(libre) });
  }).join("")}</div>
  <p class="hint">Opcional. Esmaltados con borde de metal, cuelgan al medio.</p>`;
}

const RENDER = { talle: pasoTalle, cordon: pasoCordon, letras: pasoLetras, cuentas: pasoCuentas, dijes: pasoDijes };

function renderPasos() {
  $("#steps").innerHTML = PASOS.map((p, i) => `<button type="button" role="tab" class="step-pill ${i === paso ? "on" : ""}" aria-selected="${i === paso}" data-paso="${i}">
    <span class="n">${i + 1}</span>${p.titulo}</button>`).join("");
  const fila = $("#steps"), on = $("#steps .on");
  if (on) fila.scrollTo({ left: on.offsetLeft - (fila.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
}

function renderPanel(animar) {
  const body = $("#panelBody");
  body.innerHTML = `<div class="step-body ${animar ? "enter" : ""}">${RENDER[PASOS[paso].id]()}
    </div>`;
  if (animar) body.scrollTop = 0;
  const ultimo = paso >= PASOS.length - 1;
  $("#btnSiguiente").hidden = ultimo;
  $("#btnSiguiente").textContent = ultimo ? "" : `Siguiente: ${PASOS[paso + 1].titulo}`;
  $("#addToCart").hidden = !ultimo;
  bindInputs();
}

function renderPrecio() {
  $("#precioTotal").textContent = fmt(precio());
  const c = byId(D.cordones, cfg.cordon);
  $("#stageMeta").textContent = `${byId(D.tiposCordon, c.tipo).nombre} ${c.nombre.toLowerCase()} · Talle ${cfg.talle}`;
}

function actualizar({ panel = true, animar = false } = {}) {
  normalizar();
  if (panel) renderPanel(animar);
  renderPasos();
  renderPrecio();
  visor && visor.set(cfg);
  guardar();
}

function irPaso(i) {
  paso = Math.max(0, Math.min(PASOS.length - 1, i));
  visor && visor.enfocar(PASOS[paso].vista);
  renderPanel(true);
  renderPasos();
}

/* ---------------- Eventos ---------------- */
$("#steps").addEventListener("click", (e) => {
  const b = e.target.closest("[data-paso]");
  if (b) irPaso(+b.dataset.paso);
});
$("#btnSiguiente").addEventListener("click", () => irPaso(paso + 1));

const alternar = (lista, id) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]);

$("#panelBody").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.ir) return irPaso(+d.ir);
  if (d.talle) cfg.talle = d.talle;
  else if (d.tipo) {
    tabTipo = d.tipo;
    const primera = D.cordones.find((c) => c.tipo === d.tipo && disponible("cordon", c.id, cfg.talle) > 0);
    if (primera) cfg.cordon = primera.id;
  } else if (d.cordon) cfg.cordon = d.cordon;
  else if (d.estilo) cfg.estiloLetras = d.estilo;
  else if (d.paleta) cfg.paleta = d.paleta;
  else if (d.detalle) cfg.detalles = alternar(cfg.detalles, d.detalle);
  else if (d.dije) cfg.dijes = alternar(cfg.dijes, d.dije);
  else return;
  const scroll = $("#panelBody").scrollTop;
  actualizar();
  $("#panelBody").scrollTop = scroll;
});

function bindInputs() {
  const l = $("#inLetras");
  if (l) l.addEventListener("input", () => {
    const limpio = soloLetras(l.value).slice(0, D.letras.max);
    if (l.value !== limpio) { const p = l.selectionStart; l.value = limpio; l.setSelectionRange(p, p); }
    cfg.letras = limpio;
    $("#letrasEstado").innerHTML = estadoLetras();
    actualizar({ panel: false });
  });
}

document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => visor && visor.zoom(+b.dataset.zoom)));
$("#btnSacudir").addEventListener("click", () => visor && visor.patear());

/* ---------------- Carrito ---------------- */
function descripcion(c) {
  const co = byId(D.cordones, c.cordon);
  const partes = [`${byId(D.tiposCordon, co.tipo).nombre} ${co.nombre.toLowerCase()} · Talle ${c.talle}`];
  const txt = soloLetras(c.letras).trim();
  if (txt) partes.push(`Nombre "${txt}" (letras ${byId(D.letras.estilos, c.estiloLetras).nombre.toLowerCase()})`);
  partes.push(`Cuentas ${byId(D.paletas, c.paleta).nombre.toLowerCase()}`);
  if (c.detalles && c.detalles.length) partes.push(`Detalles: ${c.detalles.map((id) => byId(D.detalles, id).nombre.toLowerCase()).join(", ")}`);
  if (c.dijes && c.dijes.length) partes.push(`Dije: ${c.dijes.map((id) => byId(D.dijes, id).nombre.toLowerCase()).join(", ")}`);
  return partes;
}

function puedeSumar(c) {
  const necesita = {};
  for (const ch of soloLetras(c.letras)) if (ch !== " ") necesita[ch] = (necesita[ch] || 0) + 1;
  const letrasOk = Object.entries(necesita).every(([ch, n]) => stockLetra(c.estiloLetras, ch) >= n);
  return disponible("cordon", c.cordon, c.talle) > 0 && disponible("paleta", c.paleta) > 0 &&
    (c.detalles || []).every((d) => disponible("detalle", d) > 0) && (c.dijes || []).every((d) => disponible("dije", d) > 0) && letrasOk;
}

$("#addToCart").addEventListener("click", () => {
  if (!soloLetras(cfg.letras).trim()) {
    toast("Escribí el nombre de tu mascota");
    irPaso(PASOS.findIndex((p) => p.id === "letras"));
    setTimeout(() => $("#inLetras") && $("#inLetras").focus(), 350);
    return;
  }
  if (letrasSinStock().length) {
    toast("Hay letras sin stock en ese color");
    irPaso(PASOS.findIndex((p) => p.id === "letras"));
    return;
  }
  if (!puedeSumar(cfg)) { toast("Uy, no queda stock de alguna pieza"); actualizar(); return; }
  const snap = JSON.parse(JSON.stringify(cfg));
  const clave = JSON.stringify(snap);
  const existe = carrito.find((it) => JSON.stringify(it.cfg) === clave);
  if (existe) existe.cant++;
  else {
    let foto = null;
    try { foto = visor ? visor.captura(snap, 360, 270) : null; } catch {}
    carrito.push({ id: Date.now().toString(36), cfg: snap, precio: precio(snap), cant: 1, foto });
  }
  visor && visor.festejar();
  actualizar();
  renderCarrito();
  toast("¡Collar agregado al carrito! 🐾");
  pulse($("#cartOpen"));
});

function renderCarrito() {
  const total = carrito.reduce((a, it) => a + it.precio * it.cant, 0);
  const n = carrito.reduce((a, it) => a + it.cant, 0);
  $("#cartCount").hidden = n === 0;
  $("#cartCount").textContent = n;
  $("#cartTotal").textContent = fmt(total);
  $("#cartFoot").hidden = n === 0;
  if (!n) {
    $("#cartItems").innerHTML = `<div class="empty"><p>Tu carrito está vacío.</p><button class="btn btn-soft" type="button" data-cerrar>Diseñar un collar</button></div>`;
    return;
  }
  $("#cartItems").innerHTML = carrito.map((it) => `<article class="line">
    <div class="line-img">${it.foto ? `<img src="${it.foto}" alt="" loading="lazy">` : ""}</div>
    <div class="line-info">
      <ul>${descripcion(it.cfg).map((p) => `<li>${esc(p)}</li>`).join("")}</ul>
      <div class="line-row">
        <div class="qty">
          <button type="button" data-menos="${it.id}" aria-label="Restar uno">−</button>
          <span>${it.cant}</span>
          <button type="button" data-mas="${it.id}" aria-label="Sumar uno" ${puedeSumar(it.cfg) ? "" : "disabled"}>+</button>
        </div>
        <strong>${fmt(it.precio * it.cant)}</strong>
      </div>
      <div class="line-actions">
        <button type="button" class="link" data-editar="${it.id}">Editar</button>
        <button type="button" class="link" data-quitar="${it.id}">Quitar</button>
      </div>
    </div></article>`).join("");
}

$("#cartItems").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b) return;
  const d = b.dataset;
  if ("cerrar" in d) { cerrarCarrito(); $("#armador").scrollIntoView({ behavior: "smooth" }); return; }
  const id = d.mas || d.menos || d.quitar || d.editar;
  const it = carrito.find((x) => x.id === id);
  if (!it) return;
  if (d.mas && puedeSumar(it.cfg)) it.cant++;
  if (d.menos) it.cant--;
  if (d.quitar || it.cant <= 0) carrito = carrito.filter((x) => x !== it);
  if (d.editar) {
    carrito = carrito.filter((x) => x !== it);
    cfg = Object.assign({}, BASE, it.cfg);
    tabTipo = byId(D.cordones, cfg.cordon).tipo;
    cerrarCarrito();
    $("#armador").scrollIntoView({ behavior: "smooth" });
    irPaso(0);
    toast("Lo sacamos del carrito para que lo edites");
  }
  actualizar();
  renderCarrito();
});

let ultimoFoco = null;
function abrirCarrito() {
  ultimoFoco = document.activeElement;
  renderCarrito();
  $("#cart").classList.add("open");
  $("#cart").setAttribute("aria-hidden", "false");
  $("#cartBackdrop").hidden = false;
  requestAnimationFrame(() => $("#cartBackdrop").classList.add("open"));
  document.body.classList.add("lock");
  $("#cartClose").focus();
}
function cerrarCarrito() {
  $("#cart").classList.remove("open");
  $("#cart").setAttribute("aria-hidden", "true");
  $("#cartBackdrop").classList.remove("open");
  setTimeout(() => ($("#cartBackdrop").hidden = true), 250);
  document.body.classList.remove("lock");
  ultimoFoco && ultimoFoco.focus();
}
$("#cartOpen").addEventListener("click", abrirCarrito);
$("#cartClose").addEventListener("click", cerrarCarrito);
$("#cartBackdrop").addEventListener("click", cerrarCarrito);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && $("#cart").classList.contains("open")) cerrarCarrito(); });

$("#checkout").addEventListener("click", () => {
  const cliente = $("#inCliente").value.trim();
  if (!cliente) { toast("Contanos tu nombre"); $("#inCliente").focus(); return; }
  const entrega = document.querySelector('input[name="entrega"]:checked').value;
  const total = carrito.reduce((a, it) => a + it.precio * it.cant, 0);
  let msg = `¡Hola ${D.tienda.nombre}! 🐾 Soy ${cliente} y quiero hacer este pedido:\n\n`;
  carrito.forEach((it, i) => {
    msg += `*Collar ${i + 1}* (x${it.cant}) — ${fmt(it.precio * it.cant)}\n`;
    msg += descripcion(it.cfg).map((p) => `• ${p}`).join("\n") + "\n\n";
  });
  msg += `*Total: ${fmt(total)}*\nEntrega: ${entrega}`;
  const a = document.createElement("a");
  a.href = `https://wa.me/${D.tienda.whatsapp}?text=${encodeURIComponent(msg)}`;
  a.target = "_blank";
  a.rel = "noopener";
  document.body.append(a);
  a.click();
  a.remove();
});

/* ---------------- Inspiración y talles ---------------- */
const cfgSugerido = (s) => Object.assign({}, BASE, s.config);

function renderInspo(fotos = []) {
  $("#inspo").innerHTML = D.sugeridos.map((s, i) => `<button type="button" class="inspo-card" data-inspo="${i}">
    <span class="inspo-img">${fotos[i] ? `<img src="${fotos[i]}" alt="">` : `<span class="shimmer"></span>`}</span>
    <span class="inspo-title">${esc(s.titulo)}</span>
    <span class="inspo-price">${fmt(precio(cfgSugerido(s)))}</span>
  </button>`).join("");
}
$("#inspo").addEventListener("click", (e) => {
  const b = e.target.closest("[data-inspo]");
  if (!b) return;
  const s = D.sugeridos[+b.dataset.inspo];
  cfg = cfgSugerido(s);
  tabTipo = byId(D.cordones, cfg.cordon).tipo;
  const antes = JSON.stringify(cfg);
  normalizar();
  $("#armador").scrollIntoView({ behavior: "smooth" });
  paso = 0;
  visor && visor.enfocar("general");
  actualizar({ animar: true });
  toast(antes === JSON.stringify(cfg) ? `Cargamos "${s.titulo}"` : `Cargamos "${s.titulo}" (cambiamos piezas sin stock)`);
});

$("#tablaTalles tbody").innerHTML = D.talles.map((t) => `<tr><td><b>${t.nombre}</b></td><td>${t.cuello}</td><td>${t.para}</td></tr>`).join("");

/* ---------------- Utilidades ---------------- */
let tId;
function toast(t) {
  const el = $("#toast");
  el.textContent = t;
  el.classList.add("show");
  clearTimeout(tId);
  tId = setTimeout(() => el.classList.remove("show"), 2400);
}
function pulse(el) { el.classList.remove("pulse"); void el.offsetWidth; el.classList.add("pulse"); }

/* ---------------- Inicio ---------------- */
$("#waLink").href = `https://wa.me/${D.tienda.whatsapp}`;
$("#igLink").href = `https://instagram.com/${D.tienda.instagram}`;
renderInspo();
actualizar({ animar: false });
renderCarrito();

(async () => {
  const stage = $("#stage");
  if (!soportaWebGL()) {
    $("#stageLoading").innerHTML = `<span>Tu navegador no muestra 3D, pero podés armar y pedir tu collar igual 🐾</span>`;
    return;
  }
  try {
    visor = await crearVisor(stage, D, { fuente: FUENTE });
    visor.set(cfg);
    visor.enfocar(PASOS[paso].vista);
    stage.classList.add("listo");
    // fotos de inspiración generadas con el mismo motor 3D
    setTimeout(() => {
      const fotos = D.sugeridos.map((s) => { try { return visor.captura(cfgSugerido(s)); } catch { return null; } });
      renderInspo(fotos);
    }, 600);
  } catch (err) {
    console.error(err);
    $("#stageLoading").innerHTML = `<span>No pudimos cargar el 3D. Podés armar y pedir tu collar igual 🐾</span>`;
  }
})();
