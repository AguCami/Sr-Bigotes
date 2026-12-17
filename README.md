# Sr. Bigotes · Collares de cuentas personalizados en 3D

Tienda web mobile first donde cada cliente arma su collar de cuentas con el nombre de su mascota y lo ve **en 3D, girando y con física**, con lo que hay en stock.

## Qué tiene

- **Visor 3D (Three.js)**: cordón de paracord trenzado o hilo encerado con nudos corredizos, letras burbuja (Fredoka), mostacillas pony, bolitas, perlas nacaradas, cuentas especiales (corazones, margaritas, caritas, estrellas, pelotitas, moñitos) y dijes esmaltados con borde de metal. Todo se genera a partir de `js/stock.js`: si agregás un color, el 3D sale de ese color solo.
- **Animaciones**: las cuentas caen y se enhebran en cascada, las letras aparecen mientras escribís, el dije cuelga con física de péndulo, la cámara se acerca a la parte que estás eligiendo y el collar festeja al agregarlo al carrito.
- **Armador por pasos**: talle → cordón → nombre (color de letras) → cuentas → detalles (de a par) → dije.
- **Stock real**: por cordón y talle, por letra y color, por combinación de cuentas, por par de detalles y por dije. Lo que ya está en el carrito se descuenta.
- **Carrito** con foto 3D de cada collar y **pedido por WhatsApp**.

## Cómo actualizar stock y precios

Todo está en **`js/stock.js`** (no hace falta compilar nada):

- `tienda.whatsapp` / `tienda.instagram`.
- `cordones`: tipo (paracord / encerado), color, precio y stock por talle.
- `letras.estilos`: colores (se alternan letra por letra), precio por letra y stock por letra (`_resto` = las no nombradas).
- `paletas`: combinaciones de cuentas de los costados (tipos: pony, redonda, perla; `nacar: true` = tornasolado).
- `detalles`: cuentas especiales, precio y stock por par.
- `dijes`: forma (huella, corazon, hueso, estrella), color, borde (dorado / plateado), precio y stock.
- `sugeridos`: los collares de la sección Inspiración.

## Desarrollo

El motor 3D está en `src/visor3d.js` y se compila a `js/visor3d.bundle.js` (ya compilado en el repo):

```bash
npm install
npm run build
npm run serve
```

`npm run fuente` regenera la tipografía 3D (Fredoka Bold, licencia OFL) en `assets/fonts/`.

## Modelos 3D (Blender)

Las letras, cuentas, dijes, el nudo corredizo y el trenzado de los cordones
se modelan con Blender desde código, en `tools/blender/`:

- `modelos.py` arma todo y exporta:
  - `assets/modelos/letras.glb`: letras burbuja A–Z, Ñ y 0–9 (`L_<código>`).
  - `assets/modelos/piezas.glb`: cuentas (`pony`, `corazon` + `corazon_c2`, `tenis`…), dijes
    (`dije_<forma>_metal|c1|c2|c3|argolla`) y el `nudo`.
  - `assets/texturas/{paracord,encerado}-{normal,ao}.png`: el trenzado horneado con Cycles.
- Las piezas van sin material: la web las pinta con los colores de `js/stock.js`
  (`color`, `color2`, `color3`, `borde`). Si un modelo no carga, el visor usa formas de respaldo.

Para regenerarlos hace falta Blender 4.2 o más nuevo (o el módulo `bpy` de pip), `pillow` y `scipy` en su Python, y la fuente Fredoka Bold (.ttf):

```bash
blender -b -P tools/blender/modelos.py -- --fuente Fredoka-Bold.ttf
```

```bash
npx gltf-transform meshopt assets/modelos/piezas.glb assets/modelos/piezas.glb --level medium
```

```bash
npx gltf-transform meshopt assets/modelos/letras.glb assets/modelos/letras.glb --level medium
```

Para hostings que no sirven `.glb`: `python3 tools/blender/glb_a_json.py assets/modelos/*.glb` genera los `.gltf.json` que el visor usa de respaldo.

Opciones: `--solo letras|piezas|cordones` y `--prueba render.png` (render de control).
Si cambiás el largo del trenzado en `modelos.py`, actualizá `TILE_CORDON` en `src/visor3d.js`.
