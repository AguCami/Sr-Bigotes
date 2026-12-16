/*
 * ===========================================================
 *  STOCK DE LA TIENDA — Sr. Bigotes
 * ===========================================================
 *  Este es el único archivo que hay que tocar para actualizar
 *  precios, colores y cantidades disponibles.
 *
 *  - stock: cantidad de unidades disponibles. Si llega a 0, la
 *    opción aparece como "Agotado" y no se puede elegir.
 *  - precio: en pesos, sin puntos ni signos (ej: 8500).
 *  - Las correas tienen stock POR TALLE.
 * ===========================================================
 */
window.SR_BIGOTES = {
  tienda: {
    nombre: "Sr. Bigotes",
    // Número de WhatsApp para recibir pedidos (código país + área + número, sin "+" ni espacios)
    whatsapp: "5491100000000",
    instagram: "srbigotes",
    moneda: "ARS",
  },

  talles: [
    { id: "XS", nombre: "XS", cuello: "20–26 cm", ancho: "1,5 cm", extra: 0, alto: 22, para: "Gatos y cachorros" },
    { id: "S", nombre: "S", cuello: "26–34 cm", ancho: "1,5 cm", extra: 0, alto: 24, para: "Perros chicos" },
    { id: "M", nombre: "M", cuello: "32–42 cm", ancho: "2 cm", extra: 1500, alto: 28, para: "Perros medianos" },
    { id: "L", nombre: "L", cuello: "40–52 cm", ancho: "2,5 cm", extra: 3000, alto: 33, para: "Perros grandes" },
    { id: "XL", nombre: "XL", cuello: "50–62 cm", ancho: "3 cm", extra: 4500, alto: 38, para: "Perros gigantes" },
  ],

  materiales: [
    { id: "nylon", nombre: "Nylon", detalle: "Liviano y lavable" },
    { id: "cuero", nombre: "Cuero", detalle: "Cosido a mano" },
    { id: "biothane", nombre: "Biothane", detalle: "Impermeable, no guarda olor" },
  ],

  // patron: liso | rayas | lunares | huellitas | escoces
  correas: [
    { id: "ny-rojo", nombre: "Rojo pasión", material: "nylon", color: "#d63a35", patron: "liso", precio: 9000,
      stock: { XS: 4, S: 6, M: 5, L: 3, XL: 1 } },
    { id: "ny-azul", nombre: "Azul marino", material: "nylon", color: "#1f3a68", patron: "liso", precio: 9000,
      stock: { XS: 2, S: 5, M: 8, L: 4, XL: 2 } },
    { id: "ny-verde", nombre: "Verde menta", material: "nylon", color: "#7fcfb4", patron: "liso", precio: 9000,
      stock: { XS: 5, S: 3, M: 0, L: 2, XL: 0 } },
    { id: "ny-rayas", nombre: "Marinero", material: "nylon", color: "#f4f1ea", color2: "#1f3a68", patron: "rayas", precio: 10500,
      stock: { XS: 1, S: 4, M: 3, L: 2, XL: 1 } },
    { id: "ny-lunares", nombre: "Lunares rosa", material: "nylon", color: "#f2a7b8", color2: "#ffffff", patron: "lunares", precio: 10500,
      stock: { XS: 6, S: 4, M: 2, L: 0, XL: 0 } },
    { id: "ny-huellas", nombre: "Huellitas", material: "nylon", color: "#f6c945", color2: "#3b2a1a", patron: "huellitas", precio: 11000,
      stock: { XS: 3, S: 3, M: 4, L: 2, XL: 1 } },
    { id: "ny-escoces", nombre: "Escocés", material: "nylon", color: "#a3262a", color2: "#1d3b2a", patron: "escoces", precio: 11000,
      stock: { XS: 0, S: 2, M: 3, L: 3, XL: 2 } },
    { id: "cu-suela", nombre: "Suela natural", material: "cuero", color: "#b5713a", patron: "liso", precio: 16000,
      stock: { XS: 2, S: 3, M: 4, L: 3, XL: 2 } },
    { id: "cu-negro", nombre: "Negro clásico", material: "cuero", color: "#2a2422", patron: "liso", precio: 16000,
      stock: { XS: 1, S: 2, M: 3, L: 4, XL: 3 } },
    { id: "cu-chocolate", nombre: "Chocolate", material: "cuero", color: "#5b3a29", patron: "liso", precio: 16000,
      stock: { XS: 0, S: 0, M: 2, L: 2, XL: 1 } },
    { id: "bt-naranja", nombre: "Naranja flúo", material: "biothane", color: "#ff7a1a", patron: "liso", precio: 13000,
      stock: { XS: 3, S: 4, M: 4, L: 3, XL: 2 } },
    { id: "bt-lila", nombre: "Lila", material: "biothane", color: "#a58bd8", patron: "liso", precio: 13000,
      stock: { XS: 2, S: 2, M: 1, L: 0, XL: 0 } },
    { id: "bt-turquesa", nombre: "Turquesa", material: "biothane", color: "#1fb5b0", patron: "liso", precio: 13000,
      stock: { XS: 4, S: 3, M: 3, L: 2, XL: 1 } },
  ],

  // tipo: metal | plastica ; acabado: plateado | dorado | rosado | negro
  hebillas: [
    { id: "plastica-negra", nombre: "Clip negro", tipo: "plastica", acabado: "negro", precio: 0, stock: 40 },
    { id: "metal-plateada", nombre: "Metal plateado", tipo: "metal", acabado: "plateado", precio: 2000, stock: 25 },
    { id: "metal-dorada", nombre: "Metal dorado", tipo: "metal", acabado: "dorado", precio: 2800, stock: 12 },
    { id: "metal-rosada", nombre: "Oro rosa", tipo: "metal", acabado: "rosado", precio: 3200, stock: 0 },
  ],

  // forma: ninguna | hueso | corazon | circulo | huella
  chapitas: [
    { id: "ninguna", nombre: "Sin chapita", forma: "ninguna", acabado: null, precio: 0, stock: 999 },
    { id: "hueso-plata", nombre: "Hueso plateado", forma: "hueso", acabado: "plateado", precio: 4500, stock: 18 },
    { id: "hueso-oro", nombre: "Hueso dorado", forma: "hueso", acabado: "dorado", precio: 5200, stock: 6 },
    { id: "corazon-rosa", nombre: "Corazón oro rosa", forma: "corazon", acabado: "rosado", precio: 5200, stock: 9 },
    { id: "circulo-plata", nombre: "Círculo plateado", forma: "circulo", acabado: "plateado", precio: 4000, stock: 20 },
    { id: "huella-oro", nombre: "Huella dorada", forma: "huella", acabado: "dorado", precio: 5800, stock: 3 },
  ],

  grabado: {
    maxNombre: 10,
    maxTelefono: 14,
  },

  // forma: ninguno | estrella | cascabel | flor | mono (moño sobre la correa)
  dijes: [
    { id: "ninguno", nombre: "Sin dije", forma: "ninguno", precio: 0, stock: 999 },
    { id: "estrella", nombre: "Estrella", forma: "estrella", color: "#f6c945", precio: 1800, stock: 15 },
    { id: "cascabel", nombre: "Cascabel", forma: "cascabel", color: "#d4af37", precio: 1500, stock: 22 },
    { id: "flor", nombre: "Florcita", forma: "flor", color: "#f28fb1", precio: 2000, stock: 7 },
    { id: "mono", nombre: "Moñito", forma: "mono", color: "#2b2b2b", precio: 3500, stock: 4 },
  ],

  bordado: {
    precio: 3000,
    maxCaracteres: 12,
    colores: [
      { id: "blanco", nombre: "Blanco", hex: "#ffffff" },
      { id: "negro", nombre: "Negro", hex: "#1b1b1b" },
      { id: "dorado", nombre: "Dorado", hex: "#e2b74a" },
      { id: "rosa", nombre: "Rosa", hex: "#ff8fb3" },
    ],
  },

  // Combinaciones sugeridas que aparecen en "Inspiración"
  sugeridos: [
    { titulo: "El Marinero", config: { talle: "M", correa: "ny-rayas", hebilla: "metal-plateada", chapita: "circulo-plata", dije: "estrella", nombre: "Toto", bordado: false } },
    { titulo: "La Señorita", config: { talle: "XS", correa: "ny-lunares", hebilla: "metal-dorada", chapita: "corazon-rosa", dije: "flor", nombre: "Mora", bordado: false } },
    { titulo: "El Caballero", config: { talle: "L", correa: "cu-suela", hebilla: "metal-dorada", chapita: "hueso-oro", dije: "mono", nombre: "Bruno", bordado: true, textoBordado: "BRUNO", colorBordado: "dorado" } },
  ],
};
