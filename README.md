# Sr. Bigotes · Collares personalizados en 3D

Tienda web mobile first donde cada cliente diseña su collar y lo ve **en 3D, girando y con física**, armado con lo que hay en stock.

## Qué tiene

- **Visor 3D (Three.js)**: el cordón trenzado, las correas (nylon con estampado, cuero cosido, biothane), las hebillas, las letras, los dijes y las chapitas son modelos 3D que se generan a partir de `js/stock.js`. Si agregás un color nuevo, el 3D sale de ese color solo.
- **Animaciones**: los dijes y la chapita cuelgan con física de péndulo (se balancean al girar), las letras caen una por una mientras escribís, la cámara se acerca a la parte que estás eligiendo y el collar gira cuando lo agregás al carrito.
- **Armador por pasos**: talle → material → cierre → letras → dijes → chapita con nombre (frente) y teléfono (dorso).
- **Stock real**: por correa y talle, por hebilla, por dije, por chapita y **por letra** (si no queda la Ñ en un estilo, avisa). Lo que ya está en el carrito se descuenta.
- **Carrito** con foto 3D de cada collar y **pedido por WhatsApp**.

## Cómo actualizar stock y precios

Todo está en **`js/stock.js`** (no hace falta compilar nada):

- `tienda.whatsapp`: número que recibe los pedidos.
- `correas`: color(es), precio y stock por talle.
- `hebillas`, `dijes`, `chapitas`: precio y stock.
- `letras.estilos`: precio por letra y stock por letra (`_resto` = las letras no nombradas).
- `dijes[].modelo` (opcional): ruta a un `.glb` si algún día escanean o modelan un dije real; reemplaza al generado.

## Desarrollo

El motor 3D está en `src/visor3d.js` y se compila a `js/visor3d.bundle.js` (ya compilado en el repo):

```bash
npm install
npm run build
npm run serve
```

`npm run fuente` regenera la tipografía 3D (Nunito Black, licencia OFL) en `assets/fonts/`.
