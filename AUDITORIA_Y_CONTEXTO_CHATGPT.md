# AUDITORÍA COMPLETA Y CONTEXTO MAESTRO DEL PROYECTO: DUNES PARFUMS — CATÁLOGO WEB

> **Propósito de este documento**: Servir como **contexto maestro actualizado y auditoría técnica integral** del repositorio `DUNES-PARFUMS-CATALOGO` para trabajar con **ChatGPT** (u otros asistentes) y generar prompts precisos, seguros y alineados con la arquitectura real del proyecto para futuras mejoras, refactorizaciones y nuevas funcionalidades.
>
> **Fecha de auditoría**: 15 de diciembre de 2026  
> **Rama auditada**: `main` (commit `3e57028` — Release `v1.1.0`: lanzamiento oficial de integración exclusiva con DUNES CONTROL API v1)  
> **Estado de pruebas verificadas**: `382 / 382` pruebas automatizadas aprobadas (`0` fallos, `78` archivos de test).

---

## 1. Resumen Ejecutivo y Contexto de Negocio

| Atributo | Detalle |
| :--- | :--- |
| **Proyecto** | `DUNES-PARFUMS-CATALOGO` (Storefront / Catálogo Web Público) |
| **Marca** | **Dunes Parfums** — Alta Perfumería & Decants |
| **Rubro** | Venta boutique de perfumes sellados (Árabe, Diseñador, Nicho) y decants fraccionados (`3 ml`, `5 ml`, `10 ml`), más módulo independiente de Preventas. |
| **Ubicación física** | Jr. Independencia 434, Cacatachi, San Martín, Perú (`-6.4626252, -76.4491609`). |
| **Dominio de producción** | `https://dunesparfums.com/` (GitHub Pages + CNAME + SSL). |
| **Backend / Fuente única de verdad** | **DUNES CONTROL API v1** (Laravel REST API desplegada en Oracle Cloud: `https://dunesparfums.duckdns.org/api/v1/catalog`). |
| **Canal de cierre comercial** | **WhatsApp oficial** (`+51 986510573`). No existe pasarela de pago automática (Stripe/Culqi/Niubiz); el checkout construye un pedido estructurado (sin emojis ni caracteres corruptos) que se confirma manualmente con un asesor. |
| **Regla de oro de arquitectura** | El catálogo web es **100% de solo lectura** respecto al backend. No muta inventario, no procesa pagos, no crea órdenes en base de datos ni envía PII a analítica. |

---

## 2. Arquitectura General y Stack Tecnológico

El sistema sigue una arquitectura **JAMstack Estática Desacoplada** (cero frameworks pesados, cero bundlers, despliegue directo en GitHub Pages) conectada a una API REST de solo lectura en Laravel.

```mermaid
flowchart TD
    subgraph Client["Navegador del Cliente (GitHub Pages - dunesparfums.com)"]
        HTML["10 Vistas HTML5 Semánticas"]
        CSS["7 Hojas CSS3 Vanilla (Design System + Responsive)"]
        JS["22 Módulos JavaScript ES6+ Vanilla"]
        LS["Persistencia Local (localStorage / sessionStorage)"]
        ANA["Analítica Cero-PII (GA4 + Microsoft Clarity)"]
        HTML --> CSS
        HTML --> JS
        JS --> LS
        JS --> ANA
    end

    subgraph Backend["DUNES CONTROL API v1 (Laravel - Oracle Cloud)"]
        API1["GET /api/v1/catalog/products"]
        API2["GET /api/v1/catalog/preorders"]
        API3["GET /api/v1/catalog/preorder-config"]
        API4["GET /api/v1/catalog/coupons"]
        API5["GET /api/v1/catalog/announcements"]
    end

    subgraph LocalAssets["Activos Estáticos Locales"]
        REF["data/referencias.json (Pruebas sociales / Ayuda)"]
        IMG["img/ (WebP + logos + referencias)"]
    end

    subgraph Conversion["Cierre Comercial"]
        WA["WhatsApp API (wa.me/51986510573)"]
    end

    JS -->|"Fetch JSON (no-store, AbortController 8s)"| Backend
    JS -->|"Fetch estático"| REF
    JS -->|"Checkout, Preventa y Consultas"| WA
```

### Stack Tecnológico Completo

1. **HTML5 Semántico (10 vistas)**:
   - Etiquetado semántico, atributos ARIA, modales accesibles, `inert` en menú móvil, `data-clarity-mask="true"` en formularios con datos personales.
   - SEO completo: etiquetas `canonical` hacia `https://dunesparfums.com/`, Open Graph, Twitter Cards y JSON-LD (`LocalBusiness`, `WebSite`, `Product` dinámico en `producto.html`).
   - Indexación controlada: `index.html`, `catalogo.html` y `ayuda.html` son indexables; páginas utilitarias/transaccionales (`carrito.html`, `favoritos.html`, `comparador.html`, `preventa/`, `preventa/reserva/`, `404.html`) usan `noindex`.

2. **CSS3 Nativo sin Frameworks (7 archivos — ~17,759 líneas)**:
   - Sin Bootstrap ni Tailwind. Design system propio con tokens CSS en `:root` (`css/design-system.css`).
   - Tipografía: Google Fonts (`Montserrat` / fuentes boutique) + iconos vectoriales externos (`Lucide` vía `unpkg.com/lucide@latest`) y SVGs inline críticos.
   - Mobile-first + breakpoints detallados (`360px` hasta `1920px`).

3. **JavaScript Vanilla ES6+ (22 módulos — ~13,077 líneas)**:
   - Patrón IIFE / módulos globales (`window.*`) sin bundler (no usa Webpack, Vite ni Rollup).
   - Carga con `defer` y orden explícito de scripts en cada HTML.
   - Soporte dual navegador + Node.js (`vm` / `global`) para pruebas automatizadas sin navegador pesado.

4. **Integración API REST (v1.1.0 — Independencia total de Google Sheets)**:
   - `js/api-env.js` detecta el entorno automáticamente antes de `js/config.js`:
     - `localhost` / `127.0.0.1` -> `http://127.0.0.1:8000/api/v1/catalog`
     - Producción (`dunesparfums.com`, etc.) -> `https://dunesparfums.duckdns.org/api/v1/catalog`
   - `js/config.js` define `API_SOURCE: 'dunes-control-api'` y `ALLOW_LEGACY_FALLBACK: false`.
   - **Google Sheets y `data/productos.json` ya fueron retirados como fuentes comerciales** (verificado por `tests/fase46-api-independence.test.js`). Si la API falla (`5xx`/red/timeout), `ProductosService` y `PreventaService` propagan el error (mostrando UI de error/reintento) en lugar de mostrar inventario desactualizado.

5. **Testing y Calidad**:
   - Ejecutor nativo de Node.js (`npm test` -> `node --test tests/*.test.js`), **cero dependencias npm externas** (`package.json` sin `dependencies` ni `devDependencies`).
   - **78 archivos de pruebas** y **382 tests activos** (100% passing).

6. **Herramientas de Soporte (`tools/` y `scratch/`)**:
   - `tools/generar-seo.js`: genera y verifica `sitemap.xml` y metadatos SEO (`npm run seo:generar`, `npm run seo:verificar`).
   - `tools/convertir-productos-webp.py`: convierte imágenes de productos a `.webp` (`npm run imagenes:webp`).
   - `scratch/`: scripts auxiliares en Python para favicons, recorte de logos y optimización puntual (no se ejecutan en producción).

---

## 3. Inventario Completo del Repositorio

### 3.1 Vistas HTML (10 archivos)

| Archivo | Líneas | Rol funcional |
| :--- | ---: | :--- |
| `index.html` | 652 | Home: Hero, barra de anuncios, categorías, destacados, oferta especial rotativa, beneficios, reseñas y mapa de ubicación. |
| `catalogo.html` | 561 | Catálogo principal: filtros por formato (Sellado/Decant), tipo (Árabe/Diseñador/Nicho), género, ocasión multi-tag, búsqueda instantánea, ordenamiento estricto (sellados primero / precio / relevancia) y botón de consulta WhatsApp en agotados. |
| `producto.html` | 343 | Detalle individual (`?id=...`): galería + lightbox, selector de presentación (sellado o decant 3/5/10 ml), stock real, SEO dinámico `Product` JSON-LD, productos relacionados y barra móvil fija de compra. |
| `carrito.html` | 606 | Carrito + Checkout progresivo por pasos: validación de stock/ml, cupones en vivo, modalidades de entrega (Delivery local por zonas con tarifa, Envío por agencia, Recojo local), resumen y generación de pedido por WhatsApp. |
| `favoritos.html` | 357 | Wishlist persistente (`dunes_favoritos`), renderizado reactivo, agregar al carrito directo y sincronización entre pestañas. |
| `comparador.html` | 316 | Comparador olfativo cara a cara (modo Sellados y modo Decants), buscadores excluyentes, fichas de notas olfativas (`imagen_notas`) y compra directa. |
| `ayuda.html` | 778 | Centro de ayuda y confianza: FAQ con buscador y acordeón, carrusel de referencias (`data/referencias.json`) y galería modal/lightbox de entregas reales. |
| `preventa/index.html` | 1,296 | Landing de Preventa: productos en tránsito, bloque dinámico de próxima llegada, filtros dedicados, modal explicativo y reserva con adelanto fijo de S/ 10.00 por unidad. |
| `preventa/reserva/index.html` | 485 | Checkout exclusivo de Preventa: cálculo de adelanto total vs saldo pendiente, validación de stock y confirmación por WhatsApp. |
| `404.html` | 180 | Página de error 404 personalizada. |

### 3.2 Hojas de Estilo CSS (7 archivos — 17,759 líneas)

| Archivo | Líneas | Responsabilidad |
| :--- | ---: | :--- |
| `css/design-system.css` | 1,093 | Tokens visuales (`:root`), paleta boutique (dorado/negro/marfil), tipografía, botones, badges y componentes base. |
| `css/estilos.css` | 6,636 | Estilos principales de escritorio y componentes globales (header, hero, tarjetas, producto, carrito, modales, footer). |
| `css/responsive.css` | 5,669 | Media queries y adaptación móvil/tablet detallada desde `360px` hasta `1920px`. |
| `css/preventa.css` | 3,103 | Estilos exclusivos de la landing de preventa (`/preventa/`). |
| `css/preventa-reserva.css` | 1,181 | Estilos del checkout exclusivo de preventa (`/preventa/reserva/`). |
| `css/ayuda.css` | 883 | Estilos del centro de ayuda, FAQ y galería de referencias. |
| `css/animaciones.css` | 194 | Microinteracciones, reveal al scroll y transiciones. |

### 3.3 Módulos JavaScript (22 archivos — 13,077 líneas)

| Archivo | Líneas | Capa / Responsabilidad |
| :--- | ---: | :--- |
| `js/api-env.js` | 11 | Autodetección de entorno (`localhost` vs producción Oracle Cloud) para `window.DUNES_CATALOG_API_BASE_URL`. |
| `js/config.js` | 36 | Configuración central (`CONFIG`, `CONFIG_CUPONES`, `CONFIG_ANUNCIOS`, `CONFIG_PREVENTA`), timeout 8s, fuente exclusiva API v1. |
| `js/productos-service.js` | 496 | Cliente `GET /products`, normalización de sellados/decants, precios de oferta y referencia, visibilidad estricta (`visible === true`), caché en memoria y `resolverImagen()`. |
| `js/productos.js` | 251 | Fachada `window.productosModulo`: single-flight cache, destacados, oferta rotativa y motor de compatibilidad de IDs legados (`buscarProductoPorId`, `coincideIdProducto`, `p<N>` <-> `<N>` y `legacy_id`). |
| `js/catalogo.js` | 1,350 | Motor del catálogo: filtros combinados (formato, tipo, género, ocasión, búsqueda), ordenamiento estricto (sellados primero), paginación/renderizado y persistencia de estado/scroll en `sessionStorage` (`dunes_catalog_state`). |
| `js/carrito.js` | 660 | Lógica de `dunes_cart`: control estricto de stock (unidades para sellados, ml compartidos para decants), semáforo anti-concurrencia `_bloqueosActualizacionCantidad`, compatibilidad de IDs legados y modal de confirmación. |
| `js/interfaz.js` | 4,610 | **Monolito UI**: menú móvil drawer, sticky header, home (destacados/oferta), detalle de producto + galería + SEO dinámico + productos relacionados, checkout progresivo por pasos, tarifas de delivery por zona, integración de cupones y footer acordeón. |
| `js/favoritos-service.js` | 282 | Persistencia de `dunes_favoritos`, sincronización multi-pestaña (`storage` + `CustomEvent`), equivalencia segura `p<N>` <-> `<N>`. |
| `js/favoritos-page.js` | 379 | Renderizado de `favoritos.html`, skeletons, manejo de errores y acciones rápidas al carrito/WhatsApp. |
| `js/cupones-service.js` | 384 | Cliente `GET /coupons`, normalización de listas (array JSON y `|`), validación estructural y caché con limpieza segura de `promesaCarga`. |
| `js/cupones.js` | 324 | Motor puro de validación comercial de cupones (vigencia local, monto mínimo, porcentaje/monto fijo, tope máximo, alcance global/categorías/productos con compatibilidad de IDs legados). |
| `js/cupones-ui.js` | 280 | Interfaz interactiva de aplicación/retiro de cupones en `carrito.html` con estado "Verificando...". |
| `js/anuncios-service.js` | 219 | Cliente `GET /announcements`, filtrado de activos, ordenación y caché. |
| `js/anuncios-ui.js` | 210 | Renderizado y rotación de la barra superior de anuncios (se oculta completamente si no hay anuncios activos o falla la API). |
| `js/preventa-service.js` | 498 | Cliente `GET /preorders` y `GET /preorder-config`, normalización numérica avanzada, validación de stock y configuración de llegada. |
| `js/preventa.js` | 187 | Motor de filtros, ocasiones multi-tag y ordenamiento exclusivo de preventa. |
| `js/preventa-cart.js` | 795 | Carrito independiente de preventa (`dunes_preventa_cart`), adelanto de S/ 10.00 por unidad y badges aislados. |
| `js/preventa-reserva.js` | 643 | Checkout y mensaje WhatsApp exclusivo de `preventa/reserva/index.html`. |
| `js/comparador.js` | 758 | Comparador olfativo a 2 columnas con dropdown único garantizado y exclusión del perfume opuesto. |
| `js/ayuda.js` | 443 | Buscador/acordeón de FAQ y galería de referencias (`data/referencias.json`) con lightbox. |
| `js/whatsapp.js` | 222 | Generador centralizado de mensajes WhatsApp limpios (sin emojis, sanitizados) para pedidos, consultas de agotados y soporte. |
| `js/analytics.js` | 231 | Capa defensiva de GA4 (`G-5V8CWLLYJ4`) y Microsoft Clarity (`y3hhkes9jq`) con sanitización estricta cero-PII y eventos de embudo (`view_item`, `add_to_cart`, `add_to_wishlist`, `generate_lead`; nunca emite `purchase`). |

---

## 4. Contrato API (DUNES CONTROL v1) y Reglas de Negocio Críticas

### 4.1 Endpoints Consumidos (Solo Lectura)
- `GET /api/v1/catalog/products` — Catálogo principal (sellados y decants publicados).
- `GET /api/v1/catalog/preorders` — Productos elegibles en tránsito para preventa.
- `GET /api/v1/catalog/preorder-config` — Configuración del banner de próxima llegada (`fecha_llegada`, `mensaje`, `activo`).
- `GET /api/v1/catalog/coupons` — Cupones activos.
- `GET /api/v1/catalog/announcements` — Mensajes activos de la barra superior.

### 4.2 Reglas de Negocio que NO se deben romper en futuras mejoras
1. **Publicación explícita**: Todo producto con `visible !== true` se descarta en el cliente; los productos nuevos nacen ocultos por defecto en DUNES CONTROL.
2. **Disponibilidad diferenciada (Sellados vs Decants)**:
   - **Sellados**: `disponible = Boolean(p.disponible) && stock > 0`.
   - **Decants**: Nunca se calculan mililitros a partir del `stock` de frascos sellados. Solo se usa el saldo manual/explícito (`mililitrosDisponibles` / `mililitros_disponibles`) y presentaciones válidas (`3ml`, `5ml`, `10ml`). En carrito se descuentan los ml consumidos por otras presentaciones del mismo perfume.
3. **Ordenamiento estricto en catálogo**: Los perfumes **sellados** aparecen primero antes que los decants en el orden por defecto (implementado en commit `4bfa6f0`).
4. **Compatibilidad de Identificadores Legados**:
   - Prioridad 1: `id` exacto.
   - Prioridad 2: `legacy_id` / `legacyId` / `catalogo_id` / `aliases`.
   - Prioridad 3: equivalencia numérica estricta `p<N>` <-> `<N>` (sin colisionar con `d1` ni `prev-1`).
   - Preserva enlaces compartidos (`producto.html?id=p1`), `dunes_cart`, `dunes_favoritos`, cupones y rotación de ofertas sin migración destructiva.
5. **Aislamiento total de Preventa**: `dunes_preventa_cart` jamás se mezcla con `dunes_cart`.
6. **Analítica Cero-PII**: Nunca enviar nombre, teléfono, dirección ni texto libre de entrega a GA4 o Clarity. Nunca disparar evento `purchase` (solo `generate_lead`, porque el pago se cierra manualmente por WhatsApp).
7. **Mensajes WhatsApp sin emojis**: Prohibido inyectar emojis Unicode en `js/whatsapp.js` y `js/preventa-reserva.js` (para evitar caracteres corruptos `%EF%BF%BD` en dispositivos antiguos).

### 4.3 Almacenamiento en Navegador (`localStorage` / `sessionStorage`)
- `localStorage['dunes_cart']`: Carrito principal.
- `localStorage['dunes_favoritos']`: Lista de IDs favoritos (con lectura de respaldo de claves heredadas).
- `localStorage['dunes_coupon_v1']`: Cupón aplicado en checkout.
- `localStorage['dunes_delivery_pref']`: Preferencia temporal de entrega.
- `localStorage['dunes_ultima_oferta_inicio']`: Último ID mostrado en oferta rotativa del Home.
- `localStorage['dunes_preventa_cart']`: Reservas independientes de preventa.
- `sessionStorage['dunes_catalog_state']`: Filtros activos y `scrollY` del catálogo (expira a las 2 horas).

---

## 5. Auditoría Técnica Profunda: Hallazgos, Deuda Técnica y Riesgos

### 5.1 Fortalezas Confirmadas
- **Estabilidad probada**: `382 / 382` pruebas unitarias y de integración pasando en ~7 segundos sin dependencias externas.
- **Arquitectura API limpia y sin fuentes zombis**: `ALLOW_LEGACY_FALLBACK: false` y `tests/fase46-api-independence.test.js` garantizan que el storefront no vuelva a servir datos desfasados de Google Sheets.
- **UX de conversión muy pulida**: Checkout progresivo por pasos, control de concurrencia en `+`/`-` del carrito, comparador olfativo, persistencia de scroll en catálogo y SEO estructurado.

### 5.2 Deuda Técnica y Problemas Detectados (Priorizados)

| Prioridad | Hallazgo | Ubicación / Evidencia | Impacto y Recomendación |
| :---: | :--- | :--- | :--- |
| **ALTA** | **Monolito `js/interfaz.js` (4,610 líneas)** | `js/interfaz.js` | Mezcla navegación móvil, home, detalle de producto, SEO dinámico, checkout progresivo, delivery y footer. Alto riesgo de regresión al editar. **Recomendación**: Dividir progresivamente en módulos pequeños (`header-nav.js`, `producto-detail.js`, `checkout-ui.js`, `home-ui.js`) manteniendo intactos los exports globales y los 382 tests. |
| **ALTA** | **CSS masivo y con alta especificidad (17,759 líneas)** | `css/estilos.css` (6,636 L), `css/responsive.css` (5,669 L), `css/preventa.css` (3,103 L) | Dificulta cambios visuales rápidos y aumenta el peso de descarga inicial (sin minificación). **Recomendación**: Auditar reglas muertas/duplicadas, consolidar tokens en `design-system.css` y evaluar un script ligero de minificación para despliegue sin introducir frameworks. |
| **MEDIA** | **Duplicación del menú móvil en Preventa** | `preventa/index.html` y `preventa/reserva/index.html` | El JS del drawer móvil está copiado inline en ambos HTML en vez de reutilizar un módulo compartido. Cualquier cambio de navegación requiere editar 3 lugares. |
| **MEDIA** | **Documentación desactualizada respecto a v1.1.0** | `docs/INTEGRACION_DUNES_CONTROL.md` y carpeta `DOCUMENTACION-PARA-CHATGPT/` | Todavía describen Google Sheets como fuente activa o fallback temporal, cuando en `main` (v1.1.0) la API de DUNES CONTROL ya es la fuente exclusiva. Conviene actualizarla para evitar confusión en futuros prompts. |
| **MEDIA** | **Código y archivos legados residuales de CSV/Sheets** | `js/productos-service.js` (`parseCSV`), `data/productos.json`, `data/preventa.json`, `data/productos-google-sheets.csv` | Aunque no se usan comercialmente, el parser CSV y los JSON/CSV viejos siguen en el repo (algunos tests unitarios aún prueban helpers de parseo). Conviene decidir si se archivan o limpian tras actualizar esos tests. |
| **MEDIA** | **Dependencia de CDN externo para iconos (`unpkg.com`)** | `<head>` de vistas HTML (`unpkg.com/lucide@latest`) | Si `unpkg.com` falla o es lento, los iconos `lucide` tardan o no cargan. **Recomendación**: Fijar versión específica o servir iconos SVG locales / sprites críticos. |
| **MEDIA** | **Cupones validados solo en Frontend** | `js/cupones.js` y `js/cupones-service.js` | No permite cupones estrictos de un solo uso por cliente ni stock de redenciones en tiempo real. Mitigado hoy por validación manual en WhatsApp; ideal mover a endpoint `POST /coupons/validate` en el futuro si se requiere. |
| **BAJA** | **Resiliencia ante caída de API (UX offline/error)** | `catalogo.html`, `index.html`, `producto.html`, `favoritos.html` | Al haberse desactivado el fallback local (`ALLOW_LEGACY_FALLBACK: false`), si Oracle Cloud tiene un microcorte, es clave garantizar estados de error elegantes con botón "Reintentar" y enlace directo a WhatsApp en todas las páginas (no solo en catálogo y favoritos). |
| **BAJA** | **Imágenes pesadas en `img/logo/`** | `logodunesparfumssinfondotextoblanco.png` (~1 MB) y `tiodunesfondotransparente.png` (~1.2 MB) | Dos PNGs de >1 MB en `img/logo/`. Si se renderizan en web, conviene generar versiones optimizadas `.webp` para mejorar LCP y consumo móvil. |

---

## 6. Hoja de Ruta Sugerida de Mejoras (Backlog Priorizado)

### Fase A — Estabilidad, Limpieza y Performance (Quick Wins)
1. **Optimización de assets pesados**: Convertir/comprimir los logos PNG >1 MB a WebP y auditar Core Web Vitals (LCP, CLS, INP) en móvil.
2. **Estados de error uniformes ante caída de API**: Asegurar UI amigable de reintento + CTA a WhatsApp en Home, Detalle de Producto, Comparador y Preventa cuando la API devuelva error/timeout.
3. **Extraer el menú móvil compartido**: Eliminar el script inline duplicado en `preventa/index.html` y `preventa/reserva/index.html` creando un módulo `js/nav-drawer.js`.
4. **Limpieza documental**: Sincronizar `docs/INTEGRACION_DUNES_CONTROL.md` con la realidad de v1.1.0 (sin Google Sheets).

### Fase B — Mantenibilidad y Arquitectura Frontend
5. **Modularización segura de `js/interfaz.js`**: Separar por dominios (`producto-detail.js`, `checkout.js`, `home.js`) conservando compatibilidad de funciones globales y 100% de tests verdes.
6. **Auditoría y poda de CSS**: Reducir redundancia entre `estilos.css` y `responsive.css` usando tokens de `design-system.css`.
7. **Self-hosting de iconos críticos**: Reemplazar dependencia sin versión fija de `unpkg.com/lucide@latest` por versión fijada o SVGs locales.

### Fase C — Crecimiento Comercial y UX de Conversión
8. **Mejora de conversión en Ficha de Producto**: Notas olfativas interactivas, selector rápido sellado vs decant (cuando existan ambos), indicador de urgencia real por stock bajo (`<= 2 unid.`) y prueba social contextual.
9. **Búsqueda inteligente en Catálogo**: Tolerancia a errores tipográficos leves, sugerencias instantáneas por marca/acorde y filtros rápidos ("Más vendidos", "Ofertas", "Menos de S/ 150").
10. **Caché inteligente con revalidación (`stale-while-revalidate` en `sessionStorage` corta, ej. 2–5 min)**: Navegación instantánea entre `index.html`, `catalogo.html` y `producto.html` sin esperar un nuevo roundtrip a Oracle Cloud en cada clic, manteniendo frescura de stock en `carrito.html`.
11. **Evolución con DUNES CONTROL**:
    - Submayor real de mililitros para decants en backend.
    - `legacy_id` explícito en API para migración 100% determinista.
    - Endpoint de validación/tracking de cupones si el volumen de pedidos crece.

---

## 7. Guía para ChatGPT: Cómo Generar Prompts Efectivos para Este Proyecto

Cuando uses este documento con **ChatGPT** para diseñar prompts destinados a un agente de código (como Antigravity / Cursor / Claude Code / Codex), indícale siempre seguir estas **reglas de oro**:

1. **Respetar el stack**: HTML5 + CSS3 Vanilla + JS Vanilla ES6+. **NO proponer React, Vue, Tailwind, Bootstrap, Vite ni instalar paquetes npm innecesarios.**
2. **Respetar la fuente única**: Todo dato comercial proviene exclusivamente de **DUNES CONTROL API v1** (`js/api-env.js` + `js/config.js`). **NO reintroducir Google Sheets ni `data/productos.json` como fallback comercial.**
3. **Proteger invariantes**:
   - No romper la suite de **382 tests** (`npm test` debe terminar en `0` fallos).
   - No introducir emojis en mensajes de WhatsApp (`js/whatsapp.js`, `js/preventa-reserva.js`).
   - No enviar PII a GA4/Clarity ni emitir evento `purchase`.
   - No mezclar `dunes_cart` con `dunes_preventa_cart`.
   - No inventar mililitros de decants ni mostrar productos con `visible !== true`.
   - No tocar nada del repositorio backend `DUNES_PARFUMS_CONTROL` salvo que se pida explícitamente.
4. **Flujo de trabajo seguro**: Trabajar siempre en rama independiente (nunca directo sobre `main`), hacer cambios pequeños y verificables, correr `node --check` y `npm test` antes de dar una tarea por terminada.

### Plantilla Base que Puedes Pedirle a ChatGPT que Rellene

> *"Actúa como ingeniero senior de frontend Vanilla JS y arquitectura web. Usando el contexto del archivo `AUDITORIA_Y_CONTEXTO_CHATGPT.md`, redáctame un prompt técnico paso a paso para implementar **[DESCRIBE AQUÍ LA MEJORA]**. El prompt debe incluir: objetivo exacto, archivos a inspeccionar y modificar, restricciones de arquitectura (sin frameworks, API-only, cero-PII, sin emojis en WhatsApp, compatibilidad de IDs legados), criterios de aceptación verificables y pruebas automatizadas que deben agregarse y ejecutarse con `npm test`."*
