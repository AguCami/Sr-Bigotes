# Sr. Bigotes · Collares personalizados

Tienda web mobile first donde cada cliente arma su collar con lo que hay en stock y lo ve en vivo.

## Qué tiene

- **Armador con vista previa en vivo**: talle, material y color, hebilla, chapita con grabado, dije y bordado en la correa. El dibujo del collar cambia con cada opción.
- **Stock real**: las opciones sin stock salen como "Agotado", y las que tienen 3 o menos muestran "¡Quedan N!". Lo que ya está en el carrito se descuenta del stock disponible.
- **Carrito** (queda guardado en el navegador) con edición y cantidades.
- **Pedido por WhatsApp**: arma el mensaje con el detalle de cada collar y el total.
- Inspiración (combinaciones sugeridas), guía de talles y cómo funciona.

## Cómo actualizar stock y precios

Todo está en **`js/stock.js`**:

- `tienda.whatsapp`: número que recibe los pedidos (ej. `5491123456789`).
- `correas`: cada color tiene `precio` y `stock` por talle (`{ XS: 4, S: 6, ... }`).
- `hebillas`, `chapitas`, `dijes`: `precio` y `stock`.
- `talles`: medidas y recargo (`extra`) por talle.
- `sugeridos`: las combinaciones de la sección Inspiración.

## Verla en tu compu

Es un sitio estático (HTML, CSS y JS, sin dependencias). Abrí `index.html` o levantá un servidor:

```bash
python3 -m http.server 8000
```

Para publicarla gratis sirve GitHub Pages, Netlify o Vercel.
