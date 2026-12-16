/*
 * Dibuja el collar en SVG a partir de una configuración.
 * window.dibujarCollar(cfg, uid) -> string SVG
 */
(function () {
  const D = window.SR_BIGOTES;

  const METALES = {
    plateado: ["#f4f6f9", "#aab2bd", "#e6e9ee", "#7d8794"],
    dorado: ["#fff1b8", "#d4a72c", "#f7d774", "#9b7414"],
    rosado: ["#fde3da", "#d99581", "#f4c1b1", "#a8644f"],
    negro: ["#5a5a5a", "#1c1c1c", "#3a3a3a", "#000000"],
  };

  const esc = (s) =>
    String(s || "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  const byId = (list, id) => list.find((x) => x.id === id) || list[0];

  function oscurecer(hex, f) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.round(((n >> 16) & 255) * f);
    const g = Math.round(((n >> 8) & 255) * f);
    const b = Math.round((n & 255) * f);
    return `rgb(${r},${g},${b})`;
  }

  function luminancia(hex) {
    const n = parseInt(hex.slice(1), 16);
    return (0.299 * ((n >> 16) & 255) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  }

  function patron(c, id) {
    const a = c.color;
    const b = c.color2 || "#ffffff";
    switch (c.patron) {
      case "rayas":
        return `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(-35)">
          <rect width="10" height="10" fill="${a}"/><rect width="4" height="10" fill="${b}"/></pattern>`;
      case "lunares":
        return `<pattern id="${id}" width="14" height="14" patternUnits="userSpaceOnUse">
          <rect width="14" height="14" fill="${a}"/><circle cx="3.5" cy="3.5" r="2.2" fill="${b}"/><circle cx="10.5" cy="10.5" r="2.2" fill="${b}"/></pattern>`;
      case "huellitas":
        return `<pattern id="${id}" width="22" height="20" patternUnits="userSpaceOnUse">
          <rect width="22" height="20" fill="${a}"/>
          <g fill="${b}" opacity=".85" transform="translate(6 6) rotate(-15)">
            <ellipse cx="0" cy="3" rx="3" ry="2.4"/><circle cx="-3" cy="-1.5" r="1.1"/><circle cx="-1" cy="-3" r="1.1"/><circle cx="1.4" cy="-3" r="1.1"/><circle cx="3.3" cy="-1.3" r="1.1"/>
          </g>
          <g fill="${b}" opacity=".85" transform="translate(17 15) rotate(20) scale(.8)">
            <ellipse cx="0" cy="3" rx="3" ry="2.4"/><circle cx="-3" cy="-1.5" r="1.1"/><circle cx="-1" cy="-3" r="1.1"/><circle cx="1.4" cy="-3" r="1.1"/><circle cx="3.3" cy="-1.3" r="1.1"/>
          </g></pattern>`;
      case "escoces":
        return `<pattern id="${id}" width="16" height="16" patternUnits="userSpaceOnUse">
          <rect width="16" height="16" fill="${a}"/>
          <rect y="5" width="16" height="5" fill="${b}" opacity=".6"/><rect x="5" width="5" height="16" fill="${b}" opacity=".6"/>
          <rect y="13" width="16" height="1" fill="#f6e7b0" opacity=".7"/><rect x="13" width="1" height="16" fill="#f6e7b0" opacity=".7"/></pattern>`;
      default:
        return `<pattern id="${id}" width="10" height="10" patternUnits="userSpaceOnUse"><rect width="10" height="10" fill="${a}"/></pattern>`;
    }
  }

  function metalGrad(id, acabado) {
    const m = METALES[acabado] || METALES.plateado;
    return `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="${m[0]}"/><stop offset=".45" stop-color="${m[1]}"/>
      <stop offset=".7" stop-color="${m[2]}"/><stop offset="1" stop-color="${m[3]}"/></linearGradient>`;
  }

  function chapitaForma(forma, fill, stroke) {
    const s = `fill="${fill}" stroke="${stroke}" stroke-width=".8"`;
    switch (forma) {
      case "hueso":
        return {
          shape: `<g ${s}><path d="M-22 9a7 7 0 1 1 6-7h32a7 7 0 1 1 6 7a7 7 0 1 1-6 7h-32a7 7 0 1 1-6-7z" transform="translate(0 10)"/></g>`,
          cy: 19, w: 32,
        };
      case "corazon":
        return {
          shape: `<path ${s} d="M0 50C-34 30-30 4-14 4C-6 4 0 10 0 15C0 10 6 4 14 4C30 4 34 30 0 50Z"/>`,
          cy: 24, w: 30,
        };
      case "circulo":
        return { shape: `<circle ${s} cx="0" cy="26" r="22"/>`, cy: 26, w: 34 };
      case "huella":
        return {
          shape: `<g ${s}><ellipse cx="0" cy="34" rx="17" ry="14"/><ellipse cx="-17" cy="15" rx="6" ry="7.5"/><ellipse cx="-6" cy="7" rx="6" ry="7.5"/><ellipse cx="6" cy="7" rx="6" ry="7.5"/><ellipse cx="17" cy="15" rx="6" ry="7.5"/></g>`,
          cy: 35, w: 26,
        };
      default:
        return null;
    }
  }

  function dijeSvg(d) {
    const c = d.color;
    switch (d.forma) {
      case "estrella":
        return `<path fill="${c}" stroke="${oscurecer(c, 0.7)}" stroke-width=".8" d="M0 4l3.2 6.6 7.2 1-5.2 5 1.3 7.2L0 20.4l-6.5 3.4 1.3-7.2-5.2-5 7.2-1z"/>`;
      case "cascabel":
        return `<g><circle cx="0" cy="13" r="9" fill="${c}" stroke="#8a6a10" stroke-width=".8"/>
          <path d="M-7 15h14" stroke="#6b520c" stroke-width="1.4"/><circle cx="0" cy="18" r="1.6" fill="#4a3808"/>
          <ellipse cx="-3" cy="9" rx="2.5" ry="1.5" fill="#fff" opacity=".6"/></g>`;
      case "flor":
        return `<g fill="${c}" stroke="${oscurecer(c, 0.75)}" stroke-width=".6">
          ${[0, 72, 144, 216, 288].map((r) => `<ellipse cx="0" cy="7" rx="4.2" ry="6" transform="rotate(${r} 0 13)"/>`).join("")}
          <circle cx="0" cy="13" r="3.4" fill="#f6c945" stroke="none"/></g>`;
      default:
        return "";
    }
  }

  window.dibujarCollar = function (cfg, uid = "c", opts = {}) {
    const talle = byId(D.talles, cfg.talle);
    const correa = byId(D.correas, cfg.correa);
    const hebilla = byId(D.hebillas, cfg.hebilla);
    const chapita = byId(D.chapitas, cfg.chapita);
    const dije = byId(D.dijes, cfg.dije);

    const W = 360;
    const cy = 64;
    const h = talle.alto;
    const top = cy - h / 2;
    const bot = cy + h / 2;
    const x0 = 34;
    const x1 = 334;
    const ringX = 180;

    const pat = `${uid}-pat`;
    const shade = `${uid}-shade`;
    const metalH = `${uid}-mh`;
    const metalT = `${uid}-mt`;

    let defs = patron(correa, pat);
    defs += `<linearGradient id="${shade}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/>
      <stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".3"/></linearGradient>`;
    defs += metalGrad(metalH, hebilla.acabado);
    defs += metalGrad(metalT, chapita.acabado || "plateado");
    defs += metalGrad(`${uid}-ring`, hebilla.tipo === "plastica" ? "plateado" : hebilla.acabado);

    let g = "";

    // Sombra
    g += `<ellipse cx="${W / 2}" cy="${bot + 74}" rx="130" ry="5" fill="#2b2118" opacity=".07"/>`;

    // D-ring (parte trasera, detrás de la correa)
    const ringR = 11 + h * 0.12;
    g += `<path d="M${ringX - ringR} ${bot - 4} A${ringR} ${ringR} 0 0 0 ${ringX + ringR} ${bot - 4}" fill="none" stroke="url(#${uid}-ring)" stroke-width="4.5" stroke-linecap="round"/>`;

    // Correa
    const tip = h / 2;
    const strapPath = `M${x0} ${top} H${x1 - tip} A${tip} ${tip} 0 0 1 ${x1 - tip} ${bot} H${x0} Z`;
    g += `<path d="${strapPath}" fill="url(#${pat})"/>`;
    g += `<path d="${strapPath}" fill="url(#${shade})"/>`;

    // Textura según material
    const borde = oscurecer(correa.color, 0.72);
    if (correa.material === "cuero") {
      const st = luminancia(correa.color) > 0.45 ? "rgba(60,30,10,.55)" : "rgba(255,235,200,.7)";
      g += `<path d="M${x0 + 4} ${top + 3.5} H${x1 - tip - 2} M${x0 + 4} ${bot - 3.5} H${x1 - tip - 2}" stroke="${st}" stroke-width="1.1" stroke-dasharray="4 3" fill="none"/>`;
    } else if (correa.material === "nylon") {
      g += `<path d="M${x0} ${top + 2} H${x1 - tip} M${x0} ${bot - 2} H${x1 - tip}" stroke="rgba(0,0,0,.18)" stroke-width="1" fill="none"/>`;
    } else {
      g += `<rect x="${x0 + 6}" y="${top + 3}" width="${x1 - x0 - tip - 14}" height="${h * 0.18}" rx="${h * 0.09}" fill="#fff" opacity=".35"/>`;
    }
    g += `<path d="${strapPath}" fill="none" stroke="${borde}" stroke-width="1"/>`;

    // Agujeros
    if (hebilla.tipo === "metal") {
      for (let i = 0; i < 5; i++) {
        const hx = x1 - tip - 8 - i * 11;
        g += `<ellipse cx="${hx}" cy="${cy}" rx="2.2" ry="${2 + h * 0.03}" fill="rgba(0,0,0,.55)" stroke="${METALES[hebilla.acabado][1]}" stroke-width="1"/>`;
      }
    }

    // Bordado
    if (cfg.bordado && cfg.textoBordado) {
      const col = (D.bordado.colores.find((c) => c.id === cfg.colorBordado) || D.bordado.colores[0]).hex;
      const fs = Math.min(h * 0.58, 220 / Math.max(cfg.textoBordado.length, 1) / 0.62);
      g += `<text x="${ringX - 52}" y="${cy + fs * 0.35}" text-anchor="middle" font-family="Nunito, sans-serif" font-weight="800" font-size="${fs.toFixed(1)}" letter-spacing="1.5" fill="${col}" stroke="${oscurecer(correa.color, 0.6)}" stroke-width=".4" paint-order="stroke" style="text-transform:uppercase">${esc(cfg.textoBordado.toUpperCase())}</text>`;
    }

    // Hebilla
    if (hebilla.tipo === "plastica") {
      const bw = 44;
      const bx = 6;
      g += `<rect x="${bx}" y="${top - 5}" width="${bw}" height="${h + 10}" rx="7" fill="#1e1e1e"/>`;
      g += `<rect x="${bx + 3}" y="${top - 2}" width="${bw - 6}" height="${h + 4}" rx="5" fill="#2e2e2e"/>`;
      g += `<path d="M${bx + 18} ${top} V${bot} M${bx + 23} ${top} V${bot}" stroke="#111" stroke-width="1.5"/>`;
      g += `<path d="M${bx + 30} ${cy - 5} l6 5 -6 5" fill="none" stroke="#555" stroke-width="2" stroke-linecap="round"/>`;
      g += `<rect x="${bx + 4}" y="${top}" width="10" height="3" rx="1.5" fill="#fff" opacity=".12"/>`;
    } else {
      const bx = 14;
      g += `<rect x="${bx}" y="${top - 6}" width="26" height="${h + 12}" rx="6" fill="none" stroke="url(#${metalH})" stroke-width="5"/>`;
      g += `<path d="M${bx + 13} ${cy} H${x0 + 46}" stroke="url(#${metalH})" stroke-width="3.2" stroke-linecap="round"/>`;
      // pasador de correa
      g += `<rect x="${x0 + 26}" y="${top - 2.5}" width="11" height="${h + 5}" rx="2" fill="url(#${pat})" stroke="${borde}" stroke-width="1"/>`;
      g += `<rect x="${x0 + 26}" y="${top - 2.5}" width="11" height="${h + 5}" rx="2" fill="url(#${shade})"/>`;
    }

    // Moñito (va sobre la correa)
    if (dije.forma === "mono") {
      const mx = ringX + 62;
      const s = 0.7 + h / 60;
      g += `<g transform="translate(${mx} ${cy}) scale(${s.toFixed(2)})">
        <path d="M0 0L-20-13Q-25 0-20 13Z M0 0L20-13Q25 0 20 13Z" fill="${dije.color}" stroke="#000" stroke-width=".6"/>
        <path d="M-17-8Q-12 0-17 8M17-8Q12 0 17 8" stroke="#555" stroke-width=".8" fill="none"/>
        <rect x="-4.5" y="-6" width="9" height="12" rx="3" fill="${oscurecer(dije.color === "#2b2b2b" ? "#555555" : dije.color, 0.8)}"/></g>`;
    }

    // Argolla partida que cuelga del D-ring
    const hangY = bot - 4 + ringR;
    let colgantes = "";
    const tieneChapita = chapita.forma !== "ninguna";
    const tieneDijeColgante = dije.forma !== "ninguno" && dije.forma !== "mono";

    if (tieneChapita || tieneDijeColgante) {
      g += `<circle cx="${ringX}" cy="${hangY + 3}" r="4.5" fill="none" stroke="url(#${uid}-ring)" stroke-width="1.8"/>`;
    }

    if (tieneChapita) {
      const fill = `url(#${metalT})`;
      const stroke = METALES[chapita.acabado][3];
      const f = chapitaForma(chapita.forma, fill, stroke);
      const real = (cfg.nombre || "").trim();
      const nombre = real || (opts.placeholder ? "Nombre" : "");
      const fs = nombre ? Math.min(13, (f.w * 1.8) / Math.max(nombre.length, 1)) : 0;
      const grabadoCol = chapita.acabado === "dorado" ? "#5c430a" : chapita.acabado === "rosado" ? "#6d3424" : "#3b4350";
      colgantes += `<g class="swing" style="transform-origin:${ringX}px ${hangY + 6}px">
        <g transform="translate(${ringX} ${hangY + 6})">
          ${f.shape}
          <ellipse cx="-6" cy="${f.cy - 8}" rx="7" ry="3" fill="#fff" opacity=".35" transform="rotate(-20 -6 ${f.cy - 8})"/>
          ${nombre ? `<text x="0" y="${f.cy + fs * 0.36}" text-anchor="middle" font-family="Fraunces, Georgia, serif" font-weight="800" font-size="${fs.toFixed(1)}" fill="${grabadoCol}" opacity="${real ? ".9" : ".35"}">${esc(nombre)}</text>` : ""}
        </g></g>`;
    }

    if (tieneDijeColgante) {
      const dx = tieneChapita ? 40 : 0;
      colgantes += `<g class="swing swing-b" style="transform-origin:${ringX}px ${hangY + 6}px">
        <path d="M${ringX} ${hangY + 6} L${ringX + dx} ${hangY + 10}" stroke="url(#${uid}-ring)" stroke-width="1.4"/>
        <g transform="translate(${ringX + dx} ${hangY + 6})">${dijeSvg(dije)}</g></g>`;
    }

    g += colgantes;

    const H = bot + 82;
    return `<svg viewBox="0 0 ${W} ${H}" xmlns="http://www.w3.org/2000/svg" preserveAspectRatio="xMidYMid meet"><defs>${defs}</defs>${g}</svg>`;
  };
})();
