import { crearVisor, soportaWebGL } from "./visor3d.bundle.js";

const D = window.SR_BIGOTES;
const $ = (s) => document.querySelector(s);
const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: D.tienda.moneda, maximumFractionDigits: 0 });
const fmt = (n) => money.format(n);
const byId = (list, id) => list.find((x) => x.id === id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const LS_CART = "srb3d-carrito";
const LS_CFG = "srb3d-armado";

const PASOS = [
  { id: "talle", titulo: "Talle", vista: "talle" },
  { id: "correa", titulo: "Material", vista: "correa" },
  { id: "cierre", titulo: "Cierre", vista: "cierre" },
  { id: "letras", titulo: "Letras", vista: "letras" },
  { id: "dijes", titulo: "Dijes", vista: "dijes" },
  { id: "chapita", titulo: "Chapita", vista: "chapita" },
];

/* ---------------- Estado ---------------- */
const leer = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
let carrito = leer(LS_CART, []);
let cfg = Object.assign(
  { talle: "M", correa: "co-coral", hebilla: "traba-plateada", letras: "", estiloLetras: D.letras.estilos[0].id, dijes: [], chapita: "hueso-plata", nombre: "", telefono: "" },
  leer(LS_CFG, {})
);
let paso = 0;
let tabMaterial = null;
let visor = null;

function guardar() {
  try {
    localStorage.setItem(LS_CART, JSON.stringify(carrito));
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));
  } catch {
    // sin espacio: guardamos el carrito sin fotos
    try { localStorage.setItem(LS_CART, JSON.stringify(carrito.map((it) => ({ ...it, foto: null })))); } catch {}
  }
}

/* ---------------- Stock ---------------- */
const formaDe = (c = cfg) => byId(D.materiales, byId(D.correas, c.correa).material).forma;
const soloLetras = (s) => (s || "").toUpperCase().replace(/[^A-ZÑ0-9 ]/g, "");
const contarLetras = (s) => [...soloLetras(s)].filter((c) => c !== " ").length;

function usado(tipo, id, talle) {
  return carrito.reduce((acc, it) => {
    const c = it.cfg;
    let n = 0;
    if (tipo === "correa") n = c.correa === id && c.talle === talle ? 1 : 0;
    else if (tipo === "dije") n = (c.dijes || []).filter((d) => d === id).length;
    else n = c[tipo] === id ? 1 : 0;
    return acc + n * it.cant;
  }, 0);
}
function disponible(tipo, id, talle) {
  if (tipo === "correa") return (byId(D.correas, id).stock[talle] || 0) - usado("correa", id, talle);
  const lista = { hebilla: D.hebillas, chapita: D.chapitas, dije: D.dijes }[tipo];
  return byId(lista, id).stock - usado(tipo, id);
}
const hayStockTalle = (t) => D.correas.some((c) => disponible("correa", c.id, t) > 0);

function stockLetra(estiloId, ch) {
  const e = byId(D.letras.estilos, estiloId);
  const base = e.stock[ch] ?? e.stock._resto ?? 0;
  const enCarrito = carrito.reduce((a, it) => a + (it.cfg.estiloLetras === estiloId ? [...soloLetras(it.cfg.letras)].filter((c) => c === ch).length * it.cant : 0), 0);
  return base - enCarrito;
}
function letrasSinStock(c = cfg) {
  const faltan = [];
  const cuenta = {};
  for (const ch of soloLetras(c.letras)) {
    if (ch === " ") continue;
    cuenta[ch] = (cuenta[ch] || 0) + 1;
  }
  for (const [ch, n] of Object.entries(cuenta)) {
    if (stockLetra(c.estiloLetras, ch) < n) faltan.push(ch);
  }
  return faltan;
}

function normalizar() {
  if (!byId(D.talles, cfg.talle) || !hayStockTalle(cfg.talle)) cfg.talle = (D.talles.find((t) => hayStockTalle(t.id)) || D.talles[0]).id;
  const c = byId(D.correas, cfg.correa);
  if (!c || disponible("correa", c.id, cfg.talle) <= 0) {
    const mat = c ? c.material : D.materiales[0].id;
    cfg.correa = (D.correas.find((x) => x.material === mat && disponible("correa", x.id, cfg.talle) > 0) ||
      D.correas.find((x) => disponible("correa", x.id, cfg.talle) > 0) || D.correas[0]).id;
  }
  const forma = formaDe();
  const h = byId(D.hebillas, cfg.hebilla);
  if (!h || h.para !== forma || disponible("hebilla", h.id) <= 0) {
    cfg.hebilla = (D.hebillas.find((x) => x.para === forma && disponible("hebilla", x.id) > 0) || D.hebillas.find((x) => x.para === forma)).id;
  }
  const ch = byId(D.chapitas, cfg.chapita);
  if (!ch || disponible("chapita", ch.id) <= 0) cfg.chapita = "ninguna";
  cfg.dijes = (cfg.dijes || []).filter((id) => byId(D.dijes, id) && disponible("dije", id) > 0).slice(0, D.maxDijes);
  if (!byId(D.letras.estilos, cfg.estiloLetras)) cfg.estiloLetras = D.letras.estilos[0].id;
  cfg.letras = soloLetras(cfg.letras).slice(0, D.letras.max);
  if (!tabMaterial) tabMaterial = byId(D.correas, cfg.correa).material;
}

function precio(c = cfg) {
  let p = byId(D.correas, c.correa).precio + byId(D.talles, c.talle).extra;
  p += byId(D.hebillas, c.hebilla).precio;
  p += contarLetras(c.letras) * byId(D.letras.estilos, c.estiloLetras).precioLetra;
  p += (c.dijes || []).reduce((a, id) => a + byId(D.dijes, id).precio, 0);
  p += byId(D.chapitas, c.chapita).precio;
  return p;
}

/* ---------------- Íconos de las tarjetas ---------------- */
const ACAB = { plateado: "#c7ccd4", dorado: "#e3b84b", rosado: "#e9a995", negro: "#222" };
const svg = (inner) => `<svg viewBox="0 0 40 28" aria-hidden="true">${inner}</svg>`;
function icCierre(h) {
  const c = ACAB[h.acabado];
  if (h.tipo === "clip") return svg(`<rect x="3" y="7" width="34" height="14" rx="4" fill="#222"/><path d="M16 7v14" stroke="#000" stroke-width="1.5"/><rect x="20" y="10" width="13" height="8" rx="2" fill="#333"/>`);
  if (h.tipo === "traba") return svg(`<rect x="4" y="9" width="15" height="10" rx="5" fill="${c}"/><rect x="21" y="9" width="15" height="10" rx="5" fill="${c}"/><path d="M8 9v10M12 9v10M28 9v10M32 9v10" stroke="rgba(0,0,0,.18)"/>`);
  return svg(`<rect x="6" y="5" width="16" height="18" rx="4" fill="none" stroke="${c}" stroke-width="3.5"/><path d="M14 14h21" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`);
}
const DIJE_SVG = {
  estrella: (c) => `<path fill="${c}" d="M20 2l3.3 7 7.6.9-5.6 5.2 1.5 7.5L20 19l-6.8 3.6 1.5-7.5L9.1 9.9l7.6-.9z"/>`,
  corazon: (c) => `<path fill="${c}" d="M20 25C6 16 8 3 15 3c3 0 5 2 5 4 0-2 2-4 5-4 7 0 9 13-5 22z"/>`,
  huesito: (c) => `<path fill="${c}" d="M9 14a4.5 4.5 0 1 1 3.5-6h15a4.5 4.5 0 1 1 3.5 6 4.5 4.5 0 1 1-3.5 6h-15A4.5 4.5 0 1 1 9 14z"/>`,
  luna: (c) => `<path fill="${c}" d="M22 3a11 11 0 1 0 0 22 14 14 0 0 1 0-22z"/>`,
  flor: (c) => [0, 72, 144, 216, 288].map((r) => `<ellipse cx="20" cy="7.5" rx="4.5" ry="6" fill="${c}" transform="rotate(${r} 20 14)"/>`).join("") + `<circle cx="20" cy="14" r="3.4" fill="#f6c945"/>`,
  cascabel: (c) => `<circle cx="20" cy="15" r="10" fill="${c}"/><path d="M12 17h16" stroke="#5a430c" stroke-width="1.6"/><circle cx="20" cy="21" r="1.8" fill="#3a2b06"/>`,
  rayo: (c) => `<path fill="${c}" d="M23 2 11 16h7l-3 10 13-15h-7z"/>`,
};
const icDije = (d) => svg(DIJE_SVG[d.forma](d.acabado ? ACAB[d.acabado] : d.color));
function icChapita(c) {
  const k = c.acabado ? ACAB[c.acabado] : "none";
  switch (c.forma) {
    case "hueso": return svg(`<path fill="${k}" d="M8 14a4.5 4.5 0 1 1 4-6h16a4.5 4.5 0 1 1 4 6 4.5 4.5 0 1 1-4 6H12a4.5 4.5 0 1 1-4-6z"/>`);
    case "corazon": return svg(DIJE_SVG.corazon(k));
    case "circulo": return svg(`<circle cx="20" cy="14" r="11" fill="${k}"/>`);
    case "huella": return svg(`<g fill="${k}"><ellipse cx="20" cy="18" rx="7.5" ry="6.5"/><circle cx="12" cy="10" r="3.2"/><circle cx="17" cy="5.5" r="3.2"/><circle cx="23" cy="5.5" r="3.2"/><circle cx="28" cy="10" r="3.2"/></g>`);
    default: return svg(`<circle cx="20" cy="14" r="10" fill="none" stroke="#bbb" stroke-width="2" stroke-dasharray="3 3"/>`);
  }
}
function icEstilo(e) {
  if (e.tipo === "cubo") {
    const bases = Array.isArray(e.base) ? e.base : [e.base, e.base, e.base];
    return svg(bases.slice(0, 3).map((b, i) => `<rect x="${3 + i * 12}" y="7" width="11" height="14" rx="2.5" fill="${b}" stroke="rgba(0,0,0,.12)"/><text x="${8.5 + i * 12}" y="17.5" font-size="9" font-weight="900" text-anchor="middle" fill="${e.letra}" font-family="Nunito">${"ABC"[i]}</text>`).join(""));
  }
  return svg(`<text x="20" y="21" font-size="17" font-weight="900" text-anchor="middle" fill="${ACAB[e.acabado]}" font-family="Nunito" stroke="rgba(0,0,0,.15)" stroke-width=".5">ABC</text>`);
}

const etiqueta = (n) => (n <= 0 ? `<span class="badge out">Agotado</span>` : n <= 3 ? `<span class="badge low">¡Quedan ${n}!</span>` : "");

function tarjeta({ attr, id, on, disabled, ic, nombre, precio: p, stock, check }) {
  return `<button type="button" class="card ${on ? "on" : ""}" data-${attr}="${id}" ${disabled ? "disabled" : ""} aria-pressed="${!!on}">
    ${check ? `<span class="check" aria-hidden="true">✓</span>` : ""}
    <span class="card-ic">${ic}</span>
    <span class="card-name">${esc(nombre)}</span>
    <span class="card-price">${p ? "+" + fmt(p) : "Incluido"}</span>
    ${stock ?? ""}
  </button>`;
}

/* ---------------- Pasos ---------------- */
function pasoTalle() {
  const t = byId(D.talles, cfg.talle);
  return `<h3 class="q">¿Qué talle usa?</h3>
  <div class="grid grid-talles">${D.talles.map((x) => `<button type="button" class="chip ${cfg.talle === x.id ? "on" : ""}" data-talle="${x.id}" ${hayStockTalle(x.id) ? "" : "disabled"} aria-pressed="${cfg.talle === x.id}">
      <b>${x.nombre}</b><small>${x.cuello}</small></button>`).join("")}</div>
  <p class="hint">${t.para} · ancho ${t.ancho}${t.extra ? ` · +${fmt(t.extra)}` : ""}. <a href="#medTitulo">¿Cómo medir?</a></p>`;
}

function pasoCorrea() {
  const mat = byId(D.materiales, tabMaterial);
  const lista = D.correas.filter((c) => c.material === tabMaterial);
  const sel = byId(D.correas, cfg.correa);
  return `<h3 class="q">Material y color</h3>
  <div class="tabs" role="tablist">${D.materiales.map((m) => `<button type="button" role="tab" class="tab ${tabMaterial === m.id ? "on" : ""}" aria-selected="${tabMaterial === m.id}" data-material="${m.id}">${m.nombre}</button>`).join("")}</div>
  <div class="grid grid-sw">${lista.map((c) => {
    const n = disponible("correa", c.id, cfg.talle);
    const bg = c.color2 ? (c.material === "cordon"
      ? `background: repeating-linear-gradient(60deg, ${c.color} 0 7px, ${c.color2} 7px 10px, ${c.color} 10px 14px)`
      : `background: linear-gradient(135deg, ${c.color} 0 50%, ${c.color2} 50% 100%)`) : `background:${c.color}`;
    return `<button type="button" class="swatch ${cfg.correa === c.id ? "on" : ""}" data-correa="${c.id}" ${n > 0 ? "" : "disabled"} aria-pressed="${cfg.correa === c.id}" aria-label="${esc(c.nombre)}${n > 0 ? "" : ", agotado"}">
      <span class="sw" style="${bg}"></span><span class="sw-name">${esc(c.nombre)}</span>${etiqueta(n)}</button>`;
  }).join("")}</div>
  <p class="hint">${mat.detalle}${sel.material === tabMaterial ? ` · ${fmt(sel.precio)}` : ` · No quedan en talle ${cfg.talle}`}</p>`;
}

function pasoCierre() {
  const forma = formaDe();
  const lista = D.hebillas.filter((h) => h.para === forma);
  return `<h3 class="q">${forma === "cordon" ? "Traba del cordón" : "Hebilla"}</h3>
  <div class="grid grid-cards">${lista.map((h) => {
    const n = disponible("hebilla", h.id);
    return tarjeta({ attr: "hebilla", id: h.id, on: cfg.hebilla === h.id, disabled: n <= 0, ic: icCierre(h), nombre: h.nombre, precio: h.precio, stock: etiqueta(n) });
  }).join("")}</div>
  <p class="hint">Girá el collar: el cierre va atrás, en la nuca.</p>`;
}

function estadoLetras() {
  const texto = soloLetras(cfg.letras);
  if (!texto.trim()) return `<p class="hint">Opcional: el nombre de tu mascota en letras enhebradas.</p>`;
  const faltan = letrasSinStock();
  const est = byId(D.letras.estilos, cfg.estiloLetras);
  return `<div class="letter-row">${[...texto].map((c) => c === " " ? `<span class="lt sp"></span>` : `<span class="lt ${faltan.includes(c) ? "bad" : ""}">${c}</span>`).join("")}</div>
  <p class="hint ${faltan.length ? "warn" : ""}">${faltan.length
      ? `No nos quedan <b>${faltan.join(", ")}</b> en ${est.nombre.toLowerCase()}. Probá otro estilo.`
      : `${contarLetras(texto)} letras × ${fmt(est.precioLetra)}`}</p>`;
}

function pasoLetras() {
  return `<h3 class="q">Letras enhebradas</h3>
  <label class="field">
    <span>Texto (hasta ${D.letras.max} letras)</span>
    <input type="text" id="inLetras" value="${esc(cfg.letras)}" maxlength="${D.letras.max}" placeholder="Ej: LOLA" autocapitalize="characters" spellcheck="false">
  </label>
  <div id="letrasEstado">${estadoLetras()}</div>
  <div class="grid grid-cards">${D.letras.estilos.map((e) => tarjeta({
    attr: "estilo", id: e.id, on: cfg.estiloLetras === e.id, ic: icEstilo(e), nombre: e.nombre, precio: 0,
    stock: `<span class="card-price">${fmt(e.precioLetra)} c/u</span>`,
  }).replace(/<span class="card-price">Incluido<\/span>/, "")).join("")}</div>`;
}

function pasoDijes() {
  const n = cfg.dijes.length;
  return `<h3 class="q">Dijes <small>${n}/${D.maxDijes}</small></h3>
  <div class="grid grid-cards">${D.dijes.map((d) => {
    const on = cfg.dijes.includes(d.id);
    const libre = disponible("dije", d.id);
    const lleno = !on && n >= D.maxDijes;
    return tarjeta({ attr: "dije", id: d.id, on, check: on, disabled: (!on && libre <= 0) || lleno, ic: icDije(d), nombre: d.nombre, precio: d.precio, stock: etiqueta(libre) });
  }).join("")}</div>
  <p class="hint">Tocá para sumar o sacar. Cuelgan de la argolla junto a la chapita.</p>`;
}

function pasoChapita() {
  const con = byId(D.chapitas, cfg.chapita).forma !== "ninguna";
  return `<h3 class="q">Chapita grabada</h3>
  <div class="grid grid-cards">${D.chapitas.map((c) => {
    const n = disponible("chapita", c.id);
    return tarjeta({ attr: "chapita", id: c.id, on: cfg.chapita === c.id, disabled: n <= 0, ic: icChapita(c), nombre: c.nombre, precio: c.precio, stock: c.stock < 999 ? etiqueta(n) : "" });
  }).join("")}</div>
  <div class="engrave" ${con ? "" : "hidden"}>
    <label class="field"><span>Nombre (frente)</span>
      <input type="text" id="inNombre" value="${esc(cfg.nombre)}" maxlength="${D.grabado.maxNombre}" placeholder="Ej: Firulais"></label>
    <label class="field"><span>Teléfono (dorso — girá el collar para verlo)</span>
      <input type="tel" id="inTel" value="${esc(cfg.telefono)}" maxlength="${D.grabado.maxTelefono}" inputmode="tel" placeholder="Ej: 11 5555 5555"></label>
  </div>`;
}

const RENDER = { talle: pasoTalle, correa: pasoCorrea, cierre: pasoCierre, letras: pasoLetras, dijes: pasoDijes, chapita: pasoChapita };

function renderPasos() {
  $("#steps").innerHTML = PASOS.map((p, i) => `<button type="button" role="tab" class="step-pill ${i === paso ? "on" : ""}" aria-selected="${i === paso}" data-paso="${i}">
    <span class="n">${i + 1}</span>${p.titulo}</button>`).join("");
  // centra el paso activo moviendo solo la fila de pasos (no la página)
  const fila = $("#steps"), on = $("#steps .on");
  if (on) fila.scrollTo({ left: on.offsetLeft - (fila.clientWidth - on.offsetWidth) / 2, behavior: "smooth" });
}

function renderPanel(animar) {
  const body = $("#panelBody");
  body.innerHTML = `<div class="step-body ${animar ? "enter" : ""}">${RENDER[PASOS[paso].id]()}
    ${paso < PASOS.length - 1 ? `<button type="button" class="next-link" data-ir="${paso + 1}">Siguiente: ${PASOS[paso + 1].titulo} →</button>` : ""}</div>`;
  if (animar) body.scrollTop = 0;
  $("#btnSiguiente").hidden = paso >= PASOS.length - 1;
  bindInputs();
}

function renderPrecio() {
  $("#precioTotal").textContent = fmt(precio());
  const c = byId(D.correas, cfg.correa);
  const t = byId(D.talles, cfg.talle);
  $("#stageMeta").textContent = `${byId(D.materiales, c.material).nombre} ${c.nombre} · Talle ${t.nombre}`;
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

$("#panelBody").addEventListener("click", (e) => {
  const b = e.target.closest("button");
  if (!b || b.disabled) return;
  const d = b.dataset;
  if (d.ir) return irPaso(+d.ir);
  if (d.talle) cfg.talle = d.talle;
  else if (d.material) {
    tabMaterial = d.material;
    const primera = D.correas.find((c) => c.material === d.material && disponible("correa", c.id, cfg.talle) > 0);
    if (primera) cfg.correa = primera.id;
  } else if (d.correa) cfg.correa = d.correa;
  else if (d.hebilla) cfg.hebilla = d.hebilla;
  else if (d.estilo) cfg.estiloLetras = d.estilo;
  else if (d.dije) {
    cfg.dijes = cfg.dijes.includes(d.dije) ? cfg.dijes.filter((x) => x !== d.dije) : [...cfg.dijes, d.dije];
  } else if (d.chapita) {
    cfg.chapita = d.chapita;
    if (d.chapita !== "ninguna" && !cfg.nombre && cfg.letras.trim()) cfg.nombre = cfg.letras.trim().charAt(0) + cfg.letras.trim().slice(1).toLowerCase();
  } else return;
  const scroll = $("#panelBody").scrollTop;
  actualizar();
  $("#panelBody").scrollTop = scroll;
});

let tTexto;
function bindInputs() {
  const l = $("#inLetras");
  if (l) l.addEventListener("input", () => {
    const limpio = soloLetras(l.value).slice(0, D.letras.max);
    if (l.value !== limpio) { const p = l.selectionStart; l.value = limpio; l.setSelectionRange(p, p); }
    cfg.letras = limpio;
    $("#letrasEstado").innerHTML = estadoLetras();
    actualizar({ panel: false });
  });
  const n = $("#inNombre");
  const t = $("#inTel");
  const grabar = () => {
    cfg.nombre = n.value.slice(0, D.grabado.maxNombre);
    cfg.telefono = t.value.replace(/[^\d +()-]/g, "").slice(0, D.grabado.maxTelefono);
    clearTimeout(tTexto);
    tTexto = setTimeout(() => actualizar({ panel: false }), 160);
  };
  n && n.addEventListener("input", grabar);
  t && t.addEventListener("input", grabar);
}

document.querySelectorAll("[data-zoom]").forEach((b) => b.addEventListener("click", () => visor && visor.zoom(+b.dataset.zoom)));
$("#btnSacudir").addEventListener("click", () => visor && visor.patear());

/* ---------------- Carrito ---------------- */
function descripcion(c) {
  const t = byId(D.talles, c.talle);
  const co = byId(D.correas, c.correa);
  const partes = [`${byId(D.materiales, co.material).nombre} ${co.nombre}`, `Talle ${t.nombre}`, byId(D.hebillas, c.hebilla).nombre];
  const txt = soloLetras(c.letras).trim();
  if (txt) partes.push(`Letras "${txt}" (${byId(D.letras.estilos, c.estiloLetras).nombre.toLowerCase()})`);
  if (c.dijes && c.dijes.length) partes.push(`Dijes: ${c.dijes.map((id) => byId(D.dijes, id).nombre.toLowerCase()).join(", ")}`);
  const ch = byId(D.chapitas, c.chapita);
  if (ch.forma !== "ninguna") {
    let s = ch.nombre;
    if (c.nombre) s += ` grabado "${c.nombre}"`;
    if (c.telefono) s += ` (tel. ${c.telefono})`;
    partes.push(s);
  }
  return partes;
}

function puedeSumar(c) {
  const necesita = {};
  for (const ch of soloLetras(c.letras)) if (ch !== " ") necesita[ch] = (necesita[ch] || 0) + 1;
  const letrasOk = Object.entries(necesita).every(([ch, n]) => stockLetra(c.estiloLetras, ch) >= n);
  return disponible("correa", c.correa, c.talle) > 0 && disponible("hebilla", c.hebilla) > 0 &&
    disponible("chapita", c.chapita) > 0 && (c.dijes || []).every((d) => disponible("dije", d) > 0) && letrasOk;
}

$("#addToCart").addEventListener("click", () => {
  const ch = byId(D.chapitas, cfg.chapita);
  if (ch.forma !== "ninguna" && !cfg.nombre.trim()) {
    toast("Escribí el nombre para grabar la chapita");
    irPaso(PASOS.findIndex((p) => p.id === "chapita"));
    setTimeout(() => $("#inNombre") && $("#inNombre").focus(), 350);
    return;
  }
  if (letrasSinStock().length) {
    toast("Hay letras sin stock en ese estilo");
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
    cfg = Object.assign({}, it.cfg);
    tabMaterial = byId(D.correas, cfg.correa).material;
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
  window.open(`https://wa.me/${D.tienda.whatsapp}?text=${encodeURIComponent(msg)}`, "_blank", "noopener");
});

/* ---------------- Inspiración y talles ---------------- */
const cfgSugerido = (s) => Object.assign({ letras: "", estiloLetras: D.letras.estilos[0].id, dijes: [], chapita: "ninguna", nombre: "", telefono: "" }, s.config);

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
  cfg = Object.assign({}, cfg, cfgSugerido(s));
  tabMaterial = byId(D.correas, cfg.correa).material;
  const antes = JSON.stringify(cfg);
  normalizar();
  $("#armador").scrollIntoView({ behavior: "smooth" });
  paso = 0;
  visor && visor.enfocar("general");
  actualizar({ animar: true });
  toast(antes === JSON.stringify(cfg) ? `Cargamos "${s.titulo}"` : `Cargamos "${s.titulo}" (cambiamos piezas sin stock)`);
});

$("#tablaTalles tbody").innerHTML = D.talles.map((t) => `<tr><td><b>${t.nombre}</b></td><td>${t.cuello}</td><td>${t.ancho}</td><td>${t.para}</td></tr>`).join("");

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
    visor = await crearVisor(stage, D, { fuente: "assets/fonts/nunito-black.typeface.json" });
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
