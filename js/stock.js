/*
 * ===========================================================
 *  STOCK DE LA TIENDA — Sr. Bigotes
 * ===========================================================
 *  Este es el único archivo que hay que tocar para actualizar
 *  precios, colores y cantidades disponibles.
 *
 *  - stock: unidades disponibles. Con 0 la opción aparece
 *    "Agotada". Con 3 o menos avisa "¡Quedan N!".
 *  - precio: en pesos, sin puntos (ej: 8500).
 *  - Los colores (#rrggbb) pintan el modelo 3D: si agregás un
 *    color nuevo, el 3D sale de ese color solo.
 *  - Tipos de cuenta que sabe dibujar el 3D:
 *      pony (tubito), redonda, perla, corazon, flor, carita,
 *      estrella, pelota, mono
 *    "nacar: true" le da brillo tornasolado.
 * ===========================================================
 */
window.SR_BIGOTES = {
  tienda: {
    nombre: "Sr. Bigotes",
    // WhatsApp que recibe los pedidos (código país + área + número, sin "+" ni espacios)
    whatsapp: "5491100000000",
    instagram: "srbigotes",
    moneda: "ARS",
  },

  // radio: tamaño del aro en el 3D (no tocar salvo para ajustar el dibujo)
  talles: [
    { id: "XS", nombre: "XS", cuello: "18–26 cm", extra: 0, para: "Gatos y cachorros", radio: 0.92 },
    { id: "S", nombre: "S", cuello: "24–32 cm", extra: 0, para: "Perros chicos", radio: 0.98 },
    { id: "M", nombre: "M", cuello: "30–40 cm", extra: 1500, para: "Perros medianos", radio: 1.04 },
    { id: "L", nombre: "L", cuello: "38–50 cm", extra: 3000, para: "Perros grandes", radio: 1.1 },
    { id: "XL", nombre: "XL", cuello: "48–60 cm", extra: 4500, para: "Perros gigantes", radio: 1.16 },
  ],

  // Todos se ajustan con nudo corredizo
  tiposCordon: [
    { id: "paracord", nombre: "Paracord", detalle: "Trenzado, grueso y súper resistente", grosor: 0.032 },
    { id: "encerado", nombre: "Hilo encerado", detalle: "Finito y liviano, ideal para gatos", grosor: 0.017 },
  ],

  cordones: [
    { id: "pc-rosa", nombre: "Rosa chicle", tipo: "paracord", color: "#f58ab6", precio: 6000, stock: { XS: 6, S: 8, M: 6, L: 4, XL: 2 } },
    { id: "pc-lila", nombre: "Lila", tipo: "paracord", color: "#a88be0", precio: 6000, stock: { XS: 5, S: 6, M: 5, L: 3, XL: 1 } },
    { id: "pc-celeste", nombre: "Celeste", tipo: "paracord", color: "#6fbfec", precio: 6000, stock: { XS: 3, S: 4, M: 4, L: 2, XL: 0 } },
    { id: "pc-naranja", nombre: "Naranja", tipo: "paracord", color: "#ff8a3d", precio: 6000, stock: { XS: 2, S: 3, M: 2, L: 2, XL: 1 } },
    { id: "pc-negro", nombre: "Negro", tipo: "paracord", color: "#2a2a2e", precio: 6000, stock: { XS: 4, S: 5, M: 6, L: 5, XL: 3 } },
    { id: "pc-blanco", nombre: "Blanco", tipo: "paracord", color: "#f3efe8", precio: 6000, stock: { XS: 2, S: 2, M: 1, L: 0, XL: 0 } },
    { id: "he-crudo", nombre: "Crudo", tipo: "encerado", color: "#eadcc4", precio: 4500, stock: { XS: 8, S: 6, M: 4, L: 2, XL: 1 } },
    { id: "he-lila", nombre: "Lavanda", tipo: "encerado", color: "#c3aef0", precio: 4500, stock: { XS: 5, S: 4, M: 3, L: 1, XL: 0 } },
    { id: "he-rosa", nombre: "Rosa", tipo: "encerado", color: "#f7b5cc", precio: 4500, stock: { XS: 4, S: 4, M: 2, L: 1, XL: 0 } },
  ],

  // Letras burbuja. "colores" se van alternando letra por letra.
  // stock por letra; "_resto" vale para las letras que no se nombran.
  letras: {
    max: 8,
    estilos: [
      { id: "fucsia", nombre: "Fucsia", colores: ["#ec3a8c"], precioLetra: 700, stock: { _resto: 10, Ñ: 1, Q: 1, W: 0, X: 1, K: 2 } },
      { id: "arcoiris", nombre: "Arcoíris", colores: ["#2fa3ee", "#f7d62e", "#7ed957", "#ef3b36", "#ff8c2a", "#a66de6"], precioLetra: 800, stock: { _resto: 8, Ñ: 0, Q: 1, W: 1, X: 0 } },
      { id: "pastel", nombre: "Pastel", colores: ["#b49cef", "#f6f2ea", "#ff8a3d"], precioLetra: 800, stock: { _resto: 7, Ñ: 1, Q: 0, W: 0, X: 0, Z: 2 } },
      { id: "lila", nombre: "Lila", colores: ["#a98be8"], precioLetra: 700, stock: { _resto: 9, Ñ: 2, Q: 1, W: 1, X: 1 } },
      { id: "blanco", nombre: "Blanco perla", colores: ["#f7f3ec"], precioLetra: 700, stock: { _resto: 12, Ñ: 2, Q: 2, W: 2, X: 1 } },
    ],
  },

  // Combinaciones de cuentas para los costados.
  // "espaciador" es la cuentita que va entre letra y letra.
  paletas: [
    { id: "chicle", nombre: "Chicle", precio: 2500, stock: 12,
      espaciador: { tipo: "pony", color: "#f7a8c8", nacar: true },
      cuentas: [
        { tipo: "pony", color: "#f7a8c8", nacar: true }, { tipo: "pony", color: "#fbe4ee", nacar: true },
        { tipo: "redonda", color: "#ff7b8e" }, { tipo: "pony", color: "#d7b9f2", nacar: true },
      ] },
    { id: "lavanda", nombre: "Lavanda", precio: 2500, stock: 9,
      espaciador: { tipo: "redonda", color: "#f4f0ea" },
      cuentas: [
        { tipo: "redonda", color: "#b49cef" }, { tipo: "pony", color: "#ff8a3d" },
        { tipo: "perla", color: "#f5efe6" }, { tipo: "redonda", color: "#9c7fe0" },
      ] },
    { id: "fiesta", nombre: "Fiesta", precio: 2500, stock: 7,
      espaciador: { tipo: "redonda", color: "#f4f0ea" },
      cuentas: [
        { tipo: "pony", color: "#ff8a3d" }, { tipo: "pony", color: "#1f1f22" },
        { tipo: "pony", color: "#ffb08a" }, { tipo: "redonda", color: "#f4f0ea" },
      ] },
    { id: "perlitas", nombre: "Perlitas", precio: 3200, stock: 3,
      espaciador: { tipo: "perla", color: "#f5efe6" },
      cuentas: [
        { tipo: "perla", color: "#f5efe6" }, { tipo: "pony", color: "#fde0ea", nacar: true },
        { tipo: "perla", color: "#f5efe6" }, { tipo: "redonda", color: "#f7c3d6" },
      ] },
    { id: "menta", nombre: "Menta", precio: 2500, stock: 0,
      espaciador: { tipo: "redonda", color: "#ffffff" },
      cuentas: [
        { tipo: "pony", color: "#a6e3c8", nacar: true }, { tipo: "redonda", color: "#ffffff" },
        { tipo: "pony", color: "#ffd1b3", nacar: true }, { tipo: "perla", color: "#f5efe6" },
      ] },
  ],

  // Cuentas especiales: cada una que elegís va de a par (una de cada lado).
  // precio y stock son por PAR.
  maxDetalles: 3,
  detalles: [
    { id: "corazon", nombre: "Corazones", tipo: "corazon", color: "#fbe1ea", color2: "#f0609b", precio: 1200, stock: 10 },
    { id: "margarita", nombre: "Margaritas", tipo: "flor", color: "#ffffff", color2: "#9b6ddf", precio: 1200, stock: 8 },
    { id: "carita", nombre: "Caritas felices", tipo: "carita", color: "#ffffff", color2: "#e0457b", precio: 1000, stock: 6 },
    { id: "estrella", nombre: "Estrellitas", tipo: "estrella", color: "#ffd23f", precio: 1000, stock: 9 },
    { id: "pelota", nombre: "Pelotitas", tipo: "pelota", color: "#ffffff", color2: "#e53935", precio: 1000, stock: 5 },
    { id: "mono", nombre: "Moñitos", tipo: "mono", color: "#ff7aa8", precio: 1200, stock: 2 },
    { id: "flor-lila", nombre: "Flores lila", tipo: "flor", color: "#b49cef", color2: "#b49cef", precio: 1200, stock: 0 },
  ],

  // Dijes que cuelgan al medio (esmaltados con borde de metal)
  // forma: huella | corazon | hueso | estrella
  maxDijes: 2,
  dijes: [
    { id: "huella-celeste", nombre: "Huellita celeste", forma: "huella", color: "#7cc8f0", borde: "dorado", precio: 2500, stock: 8 },
    { id: "huella-rosa", nombre: "Huellita rosa", forma: "huella", color: "#f7a1c4", borde: "dorado", precio: 2500, stock: 5 },
    { id: "corazon-rojo", nombre: "Corazón", forma: "corazon", color: "#ef3b5a", borde: "dorado", precio: 2500, stock: 6 },
    { id: "hueso-blanco", nombre: "Huesito", forma: "hueso", color: "#ffffff", borde: "plateado", precio: 2200, stock: 3 },
    { id: "estrella-amarilla", nombre: "Estrella", forma: "estrella", color: "#ffd23f", borde: "dorado", precio: 2200, stock: 0 },
  ],

  // Combinaciones sugeridas de la sección "Inspiración"
  sugeridos: [
    { titulo: "Lola chicle", config: { talle: "S", cordon: "pc-rosa", letras: "LOLA", estiloLetras: "fucsia", paleta: "chicle", detalles: ["corazon", "mono"], dijes: [] } },
    { titulo: "Timo fiesta", config: { talle: "M", cordon: "he-crudo", letras: "TIMO", estiloLetras: "arcoiris", paleta: "fiesta", detalles: ["pelota"], dijes: ["huella-celeste"] } },
    { titulo: "Lola lavanda", config: { talle: "S", cordon: "pc-lila", letras: "LOLA", estiloLetras: "pastel", paleta: "lavanda", detalles: ["margarita", "carita"], dijes: [] } },
  ],
};
