(function () {
  const D = window.SR_BIGOTES;
  const $ = (s) => document.querySelector(s);
  const money = new Intl.NumberFormat("es-AR", { style: "currency", currency: D.tienda.moneda, maximumFractionDigits: 0 });
  const fmt = (n) => money.format(n);
  const byId = (list, id) => list.find((x) => x.id === id);

  const LS_CART = "srb-carrito";
  const LS_CFG = "srb-armado";

  // ---------- Estado ----------
  let carrito = leer(LS_CART, []);
  let cfg = Object.assign(
    {
      talle: "M",
      material: "nylon",
      correa: null,
      hebilla: "metal-plateada",
      chapita: "hueso-plata",
      dije: "ninguno",
      nombre: "",
      telefono: "",
      bordado: false,
      textoBordado: "",
      colorBordado: D.bordado.colores[0].id,
    },
    leer(LS_CFG, {})
  );

  function leer(k, def) {
    try { return JSON.parse(localStorage.getItem(k)) ?? def; } catch { return def; }
  }
  function guardar() {
    localStorage.setItem(LS_CART, JSON.stringify(carrito));
    localStorage.setItem(LS_CFG, JSON.stringify(cfg));
  }

  // ---------- Stock ----------
  // Unidades reservadas por lo que ya está en el carrito
  function usado(tipo, id, talle) {
    return carrito.reduce((acc, it) => {
      const c = it.cfg;
      let match = false;
      if (tipo === "correa") match = c.correa === id && c.talle === talle;
      else match = c[tipo] === id;
      return acc + (match ? it.cant : 0);
    }, 0);
  }
  function disponible(tipo, id, talle) {
    if (tipo === "correa") {
      const c = byId(D.correas, id);
      return (c.stock[talle] || 0) - usado("correa", id, talle);
    }
    const lista = { hebilla: D.hebillas, chapita: D.chapitas, dije: D.dijes }[tipo];
    return byId(lista, id).stock - usado(tipo, id);
  }
  function hayStockTalle(talle) {
    return D.correas.some((c) => disponible("correa", c.id, talle) > 0);
  }

  // Asegura que la configuración actual use piezas disponibles
  function normalizar() {
    if (!byId(D.talles, cfg.talle) || !hayStockTalle(cfg.talle)) {
      cfg.talle = (D.talles.find((t) => hayStockTalle(t.id)) || D.talles[0]).id;
    }
    const correa = byId(D.correas, cfg.correa);
    if (!correa || disponible("correa", correa.id, cfg.talle) <= 0) {
      const mismoMat = D.correas.find((c) => c.material === cfg.material && disponible("correa", c.id, cfg.talle) > 0);
      const cualquiera = D.correas.find((c) => disponible("correa", c.id, cfg.talle) > 0);
      cfg.correa = (mismoMat || cualquiera || D.correas[0]).id;
    }
    cfg.material = byId(D.correas, cfg.correa).material;
    for (const [tipo, lista] of [["hebilla", D.hebillas], ["chapita", D.chapitas], ["dije", D.dijes]]) {
      if (!byId(lista, cfg[tipo]) || disponible(tipo, cfg[tipo]) <= 0) {
        cfg[tipo] = (lista.find((x) => disponible(tipo, x.id) > 0) || lista[0]).id;
      }
    }
  }

  function precio(c = cfg) {
    const t = byId(D.talles, c.talle);
    let p = byId(D.correas, c.correa).precio + t.extra;
    p += byId(D.hebillas, c.hebilla).precio;
    p += byId(D.chapitas, c.chapita).precio;
    p += byId(D.dijes, c.dije).precio;
    if (c.bordado && c.textoBordado.trim()) p += D.bordado.precio;
    return p;
  }

  // ---------- Render de opciones ----------
  const etiquetaStock = (n) =>
    n <= 0 ? `<span class="badge out">Agotado</span>` : n <= 3 ? `<span class="badge low">¡Quedan ${n}!</span>` : "";

  function renderTalles() {
    $("#optTalle").innerHTML = D.talles
      .map((t) => {
        const ok = hayStockTalle(t.id);
        return `<button type="button" class="chip ${cfg.talle === t.id ? "on" : ""}" data-talle="${t.id}" ${ok ? "" : "disabled"} aria-pressed="${cfg.talle === t.id}">
          <b>${t.nombre}</b><small>${t.cuello}</small></button>`;
      })
      .join("");
    const t = byId(D.talles, cfg.talle);
    $("#talleHint").textContent = `${t.para} · ancho ${t.ancho}${t.extra ? ` · +${fmt(t.extra)}` : ""}`;
  }

  function renderMateriales() {
    $("#optMaterial").innerHTML = D.materiales
      .map((m) => `<button type="button" role="tab" class="tab ${cfg.material === m.id ? "on" : ""}" aria-selected="${cfg.material === m.id}" data-material="${m.id}">${m.nombre}</button>`)
      .join("");
  }

  function renderCorreas() {
    const lista = D.correas.filter((c) => c.material === cfg.material);
    $("#optCorrea").innerHTML = lista
      .map((c) => {
        const n = disponible("correa", c.id, cfg.talle);
        const bg = c.color2
          ? `background: linear-gradient(135deg, ${c.color} 0 50%, ${c.color2} 50% 100%)`
          : `background:${c.color}`;
        return `<button type="button" class="swatch ${cfg.correa === c.id ? "on" : ""}" data-correa="${c.id}" ${n > 0 ? "" : "disabled"} aria-pressed="${cfg.correa === c.id}" aria-label="${c.nombre}${n > 0 ? "" : ", agotado"}">
          <span class="sw" style="${bg}"></span>
          <span class="sw-name">${c.nombre}</span>
          ${etiquetaStock(n)}
        </button>`;
      })
      .join("");
    const sel = byId(D.correas, cfg.correa);
    const mat = byId(D.materiales, cfg.material);
    $("#correaHint").textContent = sel.material === cfg.material
      ? `${mat.detalle} · ${fmt(sel.precio)}`
      : `${mat.detalle} · No hay colores de ${mat.nombre.toLowerCase()} en talle ${cfg.talle}`;
  }

  function cardsHtml(tipo, lista, dibujoFn) {
    return lista
      .map((x) => {
        const n = disponible(tipo, x.id);
        const on = cfg[tipo] === x.id;
        return `<button type="button" class="card ${on ? "on" : ""}" data-${tipo}="${x.id}" ${n > 0 ? "" : "disabled"} aria-pressed="${on}">
          <span class="card-ic">${dibujoFn(x)}</span>
          <span class="card-name">${x.nombre}</span>
          <span class="card-price">${x.precio ? "+" + fmt(x.precio) : "Incluido"}</span>
          ${x.stock < 999 ? etiquetaStock(n) : ""}
        </button>`;
      })
      .join("");
  }

  const ACABADO = { plateado: "#c3c9d2", dorado: "#e0b84a", rosado: "#e5a593", negro: "#222" };
  const icHebilla = (h) =>
    h.tipo === "plastica"
      ? `<svg viewBox="0 0 40 24"><rect x="2" y="3" width="36" height="18" rx="5" fill="#222"/><path d="M17 3v18M21 3v18" stroke="#000" stroke-width="1.5"/></svg>`
      : `<svg viewBox="0 0 40 24"><rect x="6" y="3" width="16" height="18" rx="4" fill="none" stroke="${ACABADO[h.acabado]}" stroke-width="3.5"/><path d="M14 12h20" stroke="${ACABADO[h.acabado]}" stroke-width="3" stroke-linecap="round"/></svg>`;
  const icChapita = (c) => {
    const col = c.acabado ? ACABADO[c.acabado] : "none";
    switch (c.forma) {
      case "hueso": return `<svg viewBox="0 0 40 24"><path fill="${col}" d="M8 12a4.5 4.5 0 1 1 4-5h16a4.5 4.5 0 1 1 4 5a4.5 4.5 0 1 1-4 5H12a4.5 4.5 0 1 1-4-5z"/></svg>`;
      case "corazon": return `<svg viewBox="0 0 40 24"><path fill="${col}" d="M20 22C6 14 8 2 15 2c3 0 5 2 5 4c0-2 2-4 5-4c7 0 9 12-5 20z"/></svg>`;
      case "circulo": return `<svg viewBox="0 0 40 24"><circle cx="20" cy="12" r="10" fill="${col}"/></svg>`;
      case "huella": return `<svg viewBox="0 0 40 24"><g fill="${col}"><ellipse cx="20" cy="16" rx="7" ry="6"/><circle cx="12" cy="8" r="3"/><circle cx="17" cy="4" r="3"/><circle cx="23" cy="4" r="3"/><circle cx="28" cy="8" r="3"/></g></svg>`;
      default: return `<svg viewBox="0 0 40 24"><circle cx="20" cy="12" r="9" fill="none" stroke="#bbb" stroke-width="2" stroke-dasharray="3 3"/></svg>`;
    }
  };
  const icDije = (d) => {
    switch (d.forma) {
      case "estrella": return `<svg viewBox="0 0 40 24"><path fill="${d.color}" d="M20 2l3 6.5 7 .9-5.1 4.8 1.3 7-6.2-3.4-6.2 3.4 1.3-7L10 9.4l7-.9z"/></svg>`;
      case "cascabel": return `<svg viewBox="0 0 40 24"><circle cx="20" cy="12" r="9" fill="${d.color}"/><path d="M13 14h14" stroke="#6b520c" stroke-width="1.5"/></svg>`;
      case "flor": return `<svg viewBox="0 0 40 24"><g fill="${d.color}">${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="20" cy="6" rx="3.5" ry="5" transform="rotate(${r} 20 12)"/>`).join("")}</g><circle cx="20" cy="12" r="3" fill="#f6c945"/></svg>`;
      case "mono": return `<svg viewBox="0 0 40 24"><path fill="${d.color}" d="M20 12L8 4q-3 8 0 16zM20 12l12-8q3 8 0 16z"/><rect x="17" y="8" width="6" height="8" rx="2" fill="#555"/></svg>`;
      default: return `<svg viewBox="0 0 40 24"><circle cx="20" cy="12" r="9" fill="none" stroke="#bbb" stroke-width="2" stroke-dasharray="3 3"/></svg>`;
    }
  };

  function renderGrabado() {
    const con = byId(D.chapitas, cfg.chapita).forma !== "ninguna";
    $("#grabado").hidden = !con;
  }

  function renderBordado() {
    $("#bordadoPrecio").textContent = `+${fmt(D.bordado.precio)}`;
    $("#inBordado").checked = cfg.bordado;
    $("#bordadoCampos").hidden = !cfg.bordado;
    $("#optBordadoColor").innerHTML = D.bordado.colores
      .map((c) => `<button type="button" class="dot ${cfg.colorBordado === c.id ? "on" : ""}" data-hilo="${c.id}" style="background:${c.hex}" aria-label="${c.nombre}" aria-pressed="${cfg.colorBordado === c.id}"></button>`)
      .join("");
  }

  function renderPreview() {
    $("#preview").innerHTML = window.dibujarCollar(cfg, "main", { placeholder: true });
    const t = byId(D.talles, cfg.talle);
    const c = byId(D.correas, cfg.correa);
    const m = byId(D.materiales, c.material);
    $("#previewMeta").textContent = `${m.nombre} ${c.nombre} · Talle ${t.nombre} (${t.cuello})`;
    $("#precioTotal").textContent = fmt(precio());
  }

  function renderTodo() {
    normalizar();
    renderTalles();
    renderMateriales();
    renderCorreas();
    $("#optHebilla").innerHTML = cardsHtml("hebilla", D.hebillas, icHebilla);
    $("#optChapita").innerHTML = cardsHtml("chapita", D.chapitas, icChapita);
    $("#optDije").innerHTML = cardsHtml("dije", D.dijes, icDije);
    renderGrabado();
    renderBordado();
    renderPreview();
    guardar();
  }

  // ---------- Eventos del armador ----------
  $("#options").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    const d = b.dataset;
    if (d.talle) cfg.talle = d.talle;
    else if (d.material) {
      cfg.material = d.material;
      const primera = D.correas.find((c) => c.material === d.material && disponible("correa", c.id, cfg.talle) > 0);
      if (primera) cfg.correa = primera.id;
      // si no hay ninguna, mantenemos la correa anterior pero mostramos el material elegido
      renderMateriales(); renderCorreas(); renderPreview(); guardar();
      return;
    }
    else if (d.correa) cfg.correa = d.correa;
    else if (d.hebilla) cfg.hebilla = d.hebilla;
    else if (d.chapita) cfg.chapita = d.chapita;
    else if (d.dije) cfg.dije = d.dije;
    else if (d.hilo) cfg.colorBordado = d.hilo;
    else return;
    renderTodo();
  });

  const limitar = (input, max, campo, transform = (v) => v) => {
    input.maxLength = max;
    input.value = cfg[campo];
    input.addEventListener("input", () => {
      cfg[campo] = transform(input.value).slice(0, max);
      renderPreview();
      guardar();
    });
  };
  limitar($("#inNombre"), D.grabado.maxNombre, "nombre");
  limitar($("#inTel"), D.grabado.maxTelefono, "telefono", (v) => v.replace(/[^\d +()-]/g, ""));
  limitar($("#inBordadoTexto"), D.bordado.maxCaracteres, "textoBordado");

  $("#inBordado").addEventListener("change", (e) => {
    cfg.bordado = e.target.checked;
    renderBordado();
    renderPreview();
    guardar();
    if (cfg.bordado) $("#inBordadoTexto").focus();
  });

  // ---------- Carrito ----------
  function descripcion(c) {
    const t = byId(D.talles, c.talle);
    const co = byId(D.correas, c.correa);
    const partes = [
      `${byId(D.materiales, co.material).nombre} ${co.nombre}`,
      `Talle ${t.nombre}`,
      `Hebilla ${byId(D.hebillas, c.hebilla).nombre.toLowerCase()}`,
    ];
    const ch = byId(D.chapitas, c.chapita);
    if (ch.forma !== "ninguna") {
      let s = ch.nombre;
      if (c.nombre) s += ` grabado "${c.nombre}"`;
      if (c.telefono) s += ` (tel. ${c.telefono})`;
      partes.push(s);
    }
    const dj = byId(D.dijes, c.dije);
    if (dj.forma !== "ninguno") partes.push(`Dije ${dj.nombre.toLowerCase()}`);
    if (c.bordado && c.textoBordado.trim()) {
      const col = D.bordado.colores.find((x) => x.id === c.colorBordado);
      partes.push(`Bordado "${c.textoBordado}" en ${col.nombre.toLowerCase()}`);
    }
    return partes;
  }

  function puedeSumar(c) {
    return (
      disponible("correa", c.correa, c.talle) > 0 &&
      disponible("hebilla", c.hebilla) > 0 &&
      disponible("chapita", c.chapita) > 0 &&
      disponible("dije", c.dije) > 0
    );
  }

  $("#addToCart").addEventListener("click", () => {
    const ch = byId(D.chapitas, cfg.chapita);
    if (ch.forma !== "ninguna" && !cfg.nombre.trim()) {
      toast("Escribí el nombre para grabar la chapita");
      const inp = $("#inNombre");
      inp.scrollIntoView({ behavior: "smooth", block: "center" });
      inp.focus({ preventScroll: true });
      return;
    }
    if (!puedeSumar(cfg)) { toast("Uy, no queda stock de alguna pieza"); renderTodo(); return; }
    const snap = JSON.parse(JSON.stringify(cfg));
    const clave = JSON.stringify(snap);
    const existe = carrito.find((it) => JSON.stringify(it.cfg) === clave);
    if (existe) existe.cant++;
    else carrito.push({ id: Date.now().toString(36), cfg: snap, precio: precio(snap), cant: 1 });
    renderTodo();
    renderCarrito();
    toast("¡Collar agregado al carrito! 🐾");
    pulse($("#cartOpen"));
  });

  function renderCarrito() {
    const total = carrito.reduce((a, it) => a + it.precio * it.cant, 0);
    const n = carrito.reduce((a, it) => a + it.cant, 0);
    const cc = $("#cartCount");
    cc.hidden = n === 0;
    cc.textContent = n;
    $("#cartTotal").textContent = fmt(total);
    $("#cartFoot").hidden = n === 0;

    if (!n) {
      $("#cartItems").innerHTML = `<div class="empty"><p>Tu carrito está vacío.</p><button class="btn btn-ghost" type="button" data-cerrar>Armar un collar</button></div>`;
      return;
    }
    $("#cartItems").innerHTML = carrito
      .map(
        (it) => `<article class="line">
          <div class="line-img">${window.dibujarCollar(it.cfg, "ci" + it.id)}</div>
          <div class="line-info">
            <ul>${descripcion(it.cfg).map((p) => `<li>${p.replace(/[<>&]/g, "")}</li>`).join("")}</ul>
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
          </div>
        </article>`
      )
      .join("");
  }

  $("#cartItems").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b) return;
    const d = b.dataset;
    if ("cerrar" in d) { cerrarCarrito(); location.hash = "#armador"; return; }
    const id = d.mas || d.menos || d.quitar || d.editar;
    const it = carrito.find((x) => x.id === id);
    if (!it) return;
    if (d.mas && puedeSumar(it.cfg)) it.cant++;
    if (d.menos) it.cant--;
    if (d.quitar || it.cant <= 0) carrito = carrito.filter((x) => x !== it);
    if (d.editar) {
      carrito = carrito.filter((x) => x !== it);
      cfg = Object.assign({}, it.cfg);
      $("#inNombre").value = cfg.nombre; $("#inTel").value = cfg.telefono; $("#inBordadoTexto").value = cfg.textoBordado;
      cerrarCarrito();
      document.getElementById("armador").scrollIntoView({ behavior: "smooth" });
      toast("Lo sacamos del carrito para que lo edites");
    }
    renderTodo();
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
    if (ultimoFoco) ultimoFoco.focus();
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

  // ---------- Inspiración y tabla ----------
  function renderInspo() {
    $("#inspo").innerHTML = D.sugeridos
      .map((s, i) => {
        const c = Object.assign({ telefono: "", textoBordado: "", colorBordado: D.bordado.colores[0].id }, s.config);
        return `<button type="button" class="inspo-card" data-inspo="${i}">
          <span class="inspo-img">${window.dibujarCollar(c, "insp" + i)}</span>
          <span class="inspo-title">${s.titulo}</span>
          <span class="inspo-price">${fmt(precio(c))}</span>
        </button>`;
      })
      .join("");
  }
  $("#inspo").addEventListener("click", (e) => {
    const b = e.target.closest("[data-inspo]");
    if (!b) return;
    const s = D.sugeridos[+b.dataset.inspo];
    cfg = Object.assign({}, cfg, { telefono: "", bordado: false, textoBordado: "" }, s.config);
    cfg.material = byId(D.correas, cfg.correa).material;
    const antes = JSON.stringify(cfg);
    renderTodo();
    $("#inNombre").value = cfg.nombre; $("#inBordadoTexto").value = cfg.textoBordado; $("#inTel").value = cfg.telefono;
    document.getElementById("armador").scrollIntoView({ behavior: "smooth" });
    toast(antes === JSON.stringify(cfg) ? `Cargamos "${s.titulo}"` : `Cargamos "${s.titulo}" (cambiamos piezas sin stock)`);
  });

  function renderTabla() {
    $("#tablaTalles tbody").innerHTML = D.talles
      .map((t) => `<tr><td><b>${t.nombre}</b></td><td>${t.cuello}</td><td>${t.ancho}</td><td>${t.para}</td></tr>`)
      .join("");
  }

  function renderHero() {
    const s = D.sugeridos[2] || D.sugeridos[0];
    $("#heroArt").innerHTML = window.dibujarCollar(Object.assign({ telefono: "", textoBordado: "", colorBordado: "dorado" }, s.config), "hero");
  }

  // ---------- Utilidades UI ----------
  let tId;
  function toast(t) {
    const el = $("#toast");
    el.textContent = t;
    el.classList.add("show");
    clearTimeout(tId);
    tId = setTimeout(() => el.classList.remove("show"), 2400);
  }
  function pulse(el) {
    el.classList.remove("pulse");
    void el.offsetWidth;
    el.classList.add("pulse");
  }

  // ---------- Init ----------
  $("#waLink").href = `https://wa.me/${D.tienda.whatsapp}`;
  $("#igLink").href = `https://instagram.com/${D.tienda.instagram}`;
  renderHero();
  renderInspo();
  renderTabla();
  renderTodo();
  renderCarrito();
})();
