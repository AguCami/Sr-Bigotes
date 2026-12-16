/*
 * ===========================================================
 *  STOCK DE LA TIENDA — Sr. Bigotes
 * ===========================================================
 *  Este es el único archivo que hay que tocar para actualizar
 *  precios, colores y cantidades disponibles.
 *
 *  - stock: unidades disponibles. Con 0 la opción aparece
 *    "Agotada" y no se puede elegir. Con 3 o menos avisa
 *    "¡Quedan N!".
 *  - precio: en pesos, sin puntos (ej: 8500).
 *  - Los colores (#rrggbb) se usan para pintar el modelo 3D:
 *    si agregás un color nuevo, el 3D sale de ese color solo.
 *  - modelo (opcional, en dijes): ruta a un archivo .glb si
 *    algún día escanean o modelan un dije real. Ej:
 *    modelo: "assets/modelos/estrella.glb"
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

  // radio y ancho son medidas del modelo 3D (no tocar salvo para ajustar el dibujo)
  talles: [
    { id: "XS", nombre: "XS", cuello: "20–26 cm", ancho: "1,5 cm", extra: 0, para: "Gatos y cachorros", radio: 0.96, ancho3d: 0.17 },
    { id: "S", nombre: "S", cuello: "26–34 cm", ancho: "1,5 cm", extra: 0, para: "Perros chicos", radio: 1.0, ancho3d: 0.19 },
    { id: "M", nombre: "M", cuello: "32–42 cm", ancho: "2 cm", extra: 1500, para: "Perros medianos", radio: 1.05, ancho3d: 0.22 },
    { id: "L", nombre: "L", cuello: "40–52 cm", ancho: "2,5 cm", extra: 3000, para: "Perros grandes", radio: 1.1, ancho3d: 0.26 },
    { id: "XL", nombre: "XL", cuello: "50–62 cm", ancho: "3 cm", extra: 4500, para: "Perros gigantes", radio: 1.15, ancho3d: 0.3 },
  ],

  // forma: "cordon" (redondo trenzado) o "plano" (correa)
  materiales: [
    { id: "cordon", nombre: "Cordón", forma: "cordon", detalle: "Paracord trenzado, súper resistente" },
    { id: "nylon", nombre: "Nylon", forma: "plano", detalle: "Liviano y lavable" },
    { id: "cuero", nombre: "Cuero", forma: "plano", detalle: "Cosido a mano" },
    { id: "biothane", nombre: "Biothane", forma: "plano", detalle: "Impermeable, no guarda olor" },
  ],

  // Cordones: color = hebras principales, color2 = hebra de contraste.
  // Correas: patron = liso | rayas | lunares | huellitas | escoces
  correas: [
    { id: "co-coral", nombre: "Coral & crema", material: "cordon", color: "#ff6f61", color2: "#f6ead8", precio: 8500,
      stock: { XS: 5, S: 6, M: 4, L: 3, XL: 1 } },
    { id: "co-marino", nombre: "Marino & mostaza", material: "cordon", color: "#203a6b", color2: "#f2b632", precio: 8500,
      stock: { XS: 3, S: 4, M: 6, L: 4, XL: 2 } },
    { id: "co-bosque", nombre: "Bosque", material: "cordon", color: "#2f5d46", color2: "#9cc5a1", precio: 8500,
      stock: { XS: 2, S: 2, M: 3, L: 0, XL: 0 } },
    { id: "co-lila", nombre: "Lila & menta", material: "cordon", color: "#a58bd8", color2: "#bff0de", precio: 8500,
      stock: { XS: 4, S: 3, M: 2, L: 1, XL: 0 } },
    { id: "co-negro", nombre: "Negro total", material: "cordon", color: "#232323", color2: "#55555a", precio: 8500,
      stock: { XS: 2, S: 5, M: 5, L: 4, XL: 3 } },

    { id: "ny-rojo", nombre: "Rojo pasión", material: "nylon", color: "#d63a35", patron: "liso", precio: 9000,
      stock: { XS: 4, S: 6, M: 5, L: 3, XL: 1 } },
    { id: "ny-azul", nombre: "Azul marino", material: "nylon", color: "#1f3a68", patron: "liso", precio: 9000,
      stock: { XS: 2, S: 5, M: 8, L: 4, XL: 2 } },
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

  // para: a qué forma de collar le va. tipo: hebilla | clip | traba
  // acabado: plateado | dorado | rosado | negro
  hebillas: [
    { id: "traba-plateada", nombre: "Traba plateada", para: "cordon", tipo: "traba", acabado: "plateado", precio: 0, stock: 30 },
    { id: "traba-dorada", nombre: "Traba dorada", para: "cordon", tipo: "traba", acabado: "dorado", precio: 1500, stock: 10 },
    { id: "traba-rosada", nombre: "Traba oro rosa", para: "cordon", tipo: "traba", acabado: "rosado", precio: 1800, stock: 2 },
    { id: "clip-negro", nombre: "Clip negro", para: "plano", tipo: "clip", acabado: "negro", precio: 0, stock: 40 },
    { id: "hebilla-plateada", nombre: "Hebilla plateada", para: "plano", tipo: "hebilla", acabado: "plateado", precio: 2000, stock: 25 },
    { id: "hebilla-dorada", nombre: "Hebilla dorada", para: "plano", tipo: "hebilla", acabado: "dorado", precio: 2800, stock: 12 },
    { id: "hebilla-rosada", nombre: "Hebilla oro rosa", para: "plano", tipo: "hebilla", acabado: "rosado", precio: 3200, stock: 0 },
  ],

  // Letras que se enhebran en el collar.
  // stock: cantidad por letra. "_resto" vale para las letras que no se nombran.
  letras: {
    max: 8,
    estilos: [
      { id: "cubo-blanco", nombre: "Cubitos blancos", tipo: "cubo", base: "#f7f3ec", letra: "#2b2118", precioLetra: 500,
        stock: { _resto: 12, Ñ: 2, Q: 1, W: 1, X: 0, K: 3 } },
      { id: "cubo-pastel", nombre: "Cubitos pastel", tipo: "cubo", base: ["#f8c8d4", "#bfe3f0", "#fde7a6", "#c9e9c0", "#dccdf5"], letra: "#ffffff", precioLetra: 600,
        stock: { _resto: 8, Ñ: 0, Q: 0, W: 2, X: 1, Y: 2, Z: 2 } },
      { id: "metal-dorado", nombre: "Letras doradas", tipo: "metal", acabado: "dorado", precioLetra: 900,
        stock: { _resto: 6, Ñ: 1, Q: 0, W: 0, X: 0, K: 1, Z: 1 } },
      { id: "metal-plateado", nombre: "Letras plateadas", tipo: "metal", acabado: "plateado", precioLetra: 800,
        stock: { _resto: 9, Ñ: 2, Q: 1, W: 1, X: 1 } },
    ],
  },

  // Dijes: se pueden elegir varios (hasta maxDijes).
  // forma: estrella | corazon | huesito | luna | flor | cascabel | rayo
  // Si tiene "acabado" es de metal; si tiene "color" es esmaltado.
  maxDijes: 3,
  dijes: [
    { id: "estrella", nombre: "Estrella", forma: "estrella", acabado: "dorado", precio: 1800, stock: 15 },
    { id: "corazon", nombre: "Corazón", forma: "corazon", color: "#e63950", precio: 1900, stock: 9 },
    { id: "huesito", nombre: "Huesito", forma: "huesito", acabado: "plateado", precio: 1600, stock: 12 },
    { id: "luna", nombre: "Luna", forma: "luna", acabado: "plateado", precio: 1800, stock: 3 },
    { id: "flor", nombre: "Florcita", forma: "flor", color: "#f28fb1", precio: 2000, stock: 7 },
    { id: "cascabel", nombre: "Cascabel", forma: "cascabel", acabado: "dorado", precio: 1500, stock: 22 },
    { id: "rayo", nombre: "Rayo", forma: "rayo", color: "#ffcf3f", precio: 1900, stock: 0 },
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

  grabado: { maxNombre: 10, maxTelefono: 14 },

  // Combinaciones sugeridas de la sección "Inspiración"
  sugeridos: [
    { titulo: "Coral playero", config: { talle: "S", correa: "co-coral", hebilla: "traba-dorada", letras: "LOLA", estiloLetras: "cubo-pastel", dijes: ["estrella", "flor"], chapita: "ninguna" } },
    { titulo: "El Marinero", config: { talle: "M", correa: "ny-rayas", hebilla: "hebilla-plateada", letras: "", estiloLetras: "metal-plateado", dijes: ["luna"], chapita: "circulo-plata", nombre: "Toto" } },
    { titulo: "El Caballero", config: { talle: "L", correa: "cu-suela", hebilla: "hebilla-dorada", letras: "BRUNO", estiloLetras: "metal-dorado", dijes: [], chapita: "hueso-oro", nombre: "Bruno" } },
  ],
};
