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

## Seguridad

La API es de solo lectura y no recibe órdenes, pagos ni datos personales de clientes. La confirmación de compra sigue realizándose por el flujo de WhatsApp de la tienda.
