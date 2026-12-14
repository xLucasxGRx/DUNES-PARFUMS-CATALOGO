# Integración del catálogo web con DUNES CONTROL

## Estado de esta rama

Esta rama incorpora adaptadores de lectura para que el catálogo web pueda consumir la API pública de DUNES CONTROL. No cambia Google Sheets en producción ni activa el cambio de fuente por sí sola.

## Configuración al desplegar

Antes de cargar `js/config.js`, definir el endpoint base completo:

```html
<script>
  window.DUNES_CATALOG_API_BASE_URL = "https://TU-DOMINIO-DE-CONTROL/api/v1/catalog";
</script>
<script src="js/config.js" defer></script>
```

El valor debe apuntar al prefijo `/api/v1/catalog`, no solamente al dominio.

## Endpoints consumidos

- `GET /products`: productos sellados publicados.
- `GET /preorders`: productos con unidades elegibles en tránsito.
- `GET /coupons`: cupones activos.
- `GET /announcements`: mensajes activos de la barra superior.
- `GET /preorder-config`: configuración de preventa.

Los servicios mantienen compatibilidad de lectura con las hojas CSV anteriores como fallback temporal si la API no responde. Si la API responde correctamente con una lista vacía, se respeta esa lista vacía y no se muestran datos antiguos de Sheets.

## Antes de activar en producción

1. Configurar `DUNES_CATALOG_ALLOWED_ORIGINS` en DUNES CONTROL con los orígenes reales de la tienda (por ejemplo, `https://dunesparfums.com,https://www.dunesparfums.com`).
2. Desplegar DUNES CONTROL con la migración y la API.
3. Completar las categorías y publicaciones desde el panel `Catálogo web`.
4. Configurar y probar productos, precios, cupones, anuncios y preventa en staging.
5. Validar carrito, filtros, favoritos, enlaces WhatsApp y páginas móviles.
6. No retirar Google Sheets hasta cerrar la conciliación de todos los registros e identificadores heredados.

## Inventario de decants

La API de DUNES CONTROL no debe inventar mililitros disponibles. El esquema actual registra aperturas y ventas, pero no tiene un saldo de ml completo por botella abierta. La integración pública de decants y sus presentaciones queda pendiente hasta implementar el submayor de mililitros, con reservas, ventas, devoluciones, mermas y cancelaciones atómicas. No activar una disponibilidad positiva de decants hasta completar ese trabajo.

## Identificadores y compatibilidad heredada

El catálogo histórico utiliza identificadores con prefijo `p` (`p1`, `p2`, `p3`, ...), mientras que Google Sheets y DUNES CONTROL pueden exponer IDs numéricos (`1`, `2`, `3`, ...) o identificadores propios. Para preservar carrito (`dunes_cart`), favoritos (`dunes_favoritos`), enlaces individuales (`producto.html?id=p1`), rotación de ofertas (`dunes_ultima_oferta_inicio`) y cupones por producto sin migraciones destructivas en `localStorage`:

1. Prioridad 1: coincidencia exacta por `producto.id`.
2. Prioridad 2: coincidencia por campo legado/alias explícito si la API lo expone (`legacy_id`, `legacyId`, `catalogo_id`, `codigo_catalogo`, `id_legacy`, `aliases`).
3. Prioridad 3: equivalencia numérica estricta `p<N>` <-> `<N>` (sin colisionar con prefijos distintos como `d1` o `prev-1`).

> **Importante para DUNES CONTROL**: Si los IDs autoincrementales de base de datos en DUNES CONTROL no coinciden con la numeración histórica `p1`, `p2`, `p3`, el backend debe exponer `legacy_id` con el identificador anterior del catálogo para garantizar correspondencia exacta 1 a 1.

## Publicación por defecto

Los productos nuevos sincronizados desde DUNES CONTROL deben permanecer ocultos (`visible: false`) hasta recibir autorización explícita en el panel administrativo. El servicio del catálogo (`js/productos-service.js`) descarta estrictamente cualquier registro cuyo campo `visible` no sea `true`.

## Condiciones para retirar definitivamente Google Sheets

Google Sheets se mantiene temporalmente como respaldo automático únicamente cuando la API de DUNES CONTROL no está configurada o falla por error de red/HTTP/timeout. **No retirar Google Sheets hasta cumplir todas estas condiciones:**

1. API pública de DUNES CONTROL desplegada y estable en producción con `DUNES_CATALOG_ALLOWED_ORIGINS` configurado.
2. Conciliación al 100% de productos publicados, precios normales/oferta, imágenes y `legacy_id` entre Google Sheets y DUNES CONTROL.
3. Submayor de mililitros para decants implementado y verificado en DUNES CONTROL (si el catálogo público ofrece decants).
4. Validación completa en producción de productos, preventas (`/preorders` y `/preorder-config`), cupones (`/coupons`) y anuncios (`/announcements`).
5. Ventana de monitoreo sin incidentes ni caídas al respaldo CSV en logs del navegador.

## Seguridad

La API es de solo lectura y no recibe órdenes, pagos ni datos personales de clientes. La confirmación de compra sigue realizándose por el flujo de WhatsApp de la tienda.
