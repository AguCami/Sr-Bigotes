// Convierte la tipografía Nunito Black a formato "typeface JSON" para el texto 3D de Three.js.
// Uso: node tools/fuente.mjs <ruta-woff> assets/fonts/nunito-black.typeface.json
import fs from "node:fs";
import opentype from "opentype.js";

const [, , entrada, salida] = process.argv;
const buf = fs.readFileSync(entrada);
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const permitidos = new Set(
  " ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyzÁÉÍÓÚÜÑáéíóúüñ0123456789+-()./&♥!?¡¿'#@".split("")
);
const scale = 100000 / ((font.unitsPerEm || 2048) * 72);
const r = Math.round;
const glyphs = {};
const map = font.encoding.cmap.glyphIndexMap;
for (const code of Object.keys(map)) {
  const ch = String.fromCodePoint(+code);
  if (!permitidos.has(ch)) continue;
  const g = font.glyphs.get(map[code]);
  const t = { ha: r(g.advanceWidth * scale), x_min: r((g.xMin || 0) * scale), x_max: r((g.xMax || 0) * scale), o: "" };
  for (const c of g.path.commands) {
    const type = c.type.toLowerCase() === "c" ? "b" : c.type.toLowerCase();
    t.o += type + " ";
    if (c.x !== undefined) t.o += r(c.x * scale) + " " + r(c.y * scale) + " ";
    if (c.x1 !== undefined) t.o += r(c.x1 * scale) + " " + r(c.y1 * scale) + " ";
    if (c.x2 !== undefined) t.o += r(c.x2 * scale) + " " + r(c.y2 * scale) + " ";
  }
  glyphs[ch] = t;
}
const head = font.tables.head;
fs.writeFileSync(
  salida,
  JSON.stringify({
    glyphs,
    familyName: "Nunito Black",
    ascender: r(font.ascender * scale),
    descender: r(font.descender * scale),
    underlinePosition: font.tables.post.underlinePosition,
    underlineThickness: font.tables.post.underlineThickness,
    boundingBox: { xMin: head.xMin, xMax: head.xMax, yMin: head.yMin, yMax: head.yMax },
    resolution: 1000,
    original_font_information: { format: 0, copyright: "Nunito — SIL Open Font License 1.1" },
  })
);
console.log("glifos:", Object.keys(glyphs).length);
