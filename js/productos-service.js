/**
 * Dunes Parfums - Servicio de Carga de Productos
 * Centraliza la carga y normalización de productos desde Google Sheets (CSV)
 * con fallback automático al archivo JSON local en caso de error.
 */

const ProductosService = (function() {
    // Parser CSV robusto que soporta comillas, comas internas, saltos de línea y comillas escapadas
    function parseCSV(csvText) {
        const rows = [];
        let currentRow = [];
        let currentCell = '';
        let insideQuote = false;

        for (let i = 0; i < csvText.length; i++) {
            const char = csvText[i];
            const nextChar = csvText[i + 1];

            if (insideQuote) {
                if (char === '"') {
                    if (nextChar === '"') {
                        currentCell += '"';
                        i++; // Saltar la siguiente comilla
                    } else {
                        insideQuote = false;
                    }
                } else {
                    currentCell += char;
                }
            } else {
                if (char === '"') {
                    insideQuote = true;
                } else if (char === ',') {
                    currentRow.push(currentCell.trim());
                    currentCell = '';
                } else if (char === '\r' || char === '\n') {
                    if (char === '\r' && nextChar === '\n') {
                        i++; // Saltar LF si es CRLF
                    }
                    currentRow.push(currentCell.trim());
                    rows.push(currentRow);
                    currentRow = [];
                    currentCell = '';
                } else {
                    currentCell += char;
                }
            }
        }
        if (currentCell || currentRow.length > 0) {
            currentRow.push(currentCell.trim());
            rows.push(currentRow);
        }
        return rows;
    }

    function limpiarValorImportado(valor) {
        return String(valor ?? "")
            .replace(/^\uFEFF/, "")
            .trim()
            .replace(/^['’]+/, "")
            .trim();
    }

    function normalizarCabecera(cabecera) {
        return limpiarValorImportado(cabecera)
            .toLowerCase()
            .replace(/[\r\n]+/g, "")
            .replace(/\s+/g, "_");
    }

    function normalizarNumero(valor, respaldo = null) {
        if (valor === undefined || valor === null) return respaldo;
        let str = limpiarValorImportado(valor);
        if (str === '') return respaldo;

        // Limpiar texto no numérico o símbolos de moneda al inicio/final
        str = str.replace(/^[^\d\.\,\-]+/, '').replace(/[^\d\.\,\-]+$/, '').trim();
        if (str === '') return respaldo;

        // Soporte de separadores de miles y decimales
        if (str.includes(',') && str.includes('.')) {
            const posComa = str.indexOf(',');
            const posPunto = str.indexOf('.');
            if (posComa < posPunto) {
                // "1,050.00" -> Formato estándar US (quitar comas de miles)
                str = str.replace(/,/g, '');
            } else {
                // "1.050,00" -> Formato ES/EU (quitar puntos de miles y sustituir coma por punto)
                str = str.replace(/\./g, '').replace(',', '.');
            }
        } else if (str.includes(',')) {
            const partes = str.split(',');
            if (partes.length > 2) {
                // "1,000,000" -> Múltiples comas
                str = str.replace(/,/g, '');
            } else if (partes[1] && partes[1].length === 3 && partes[0].length <= 3) {
                // "1,050" -> Coma separadora de miles
                str = str.replace(/,/g, '');
            } else {
                // "1050,50" -> Coma decimal
                str = str.replace(',', '.');
            }
        }

        const numero = Number(str);
        return Number.isFinite(numero) ? numero : respaldo;
    }

    function parseNumber(val) {
        return normalizarNumero(val, null);
    }

    function normalizarBooleano(valor) {
        if (valor === true) return true;
        if (valor === false) return false;
        const limpio = limpiarValorImportado(valor).toLowerCase();
        if (["true", "1", "si", "sí", "yes", "verdadero"].includes(limpio)) return true;
        if (["false", "0", "no", "falso"].includes(limpio)) return false;
        return false;
    }

    function parseBoolean(val) {
        return normalizarBooleano(val);
    }

    function normalizarGenero(valor) {
        if (valor === undefined || valor === null) return 'sin_clasificar';
        const str = limpiarValorImportado(valor)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        if (['hombre', 'masculino', 'varon', 'man', 'men'].includes(str)) return 'hombre';
        if (['mujer', 'femenino', 'dama', 'woman', 'women'].includes(str)) return 'mujer';
        if (['unisex', 'ambos', 'universal'].includes(str)) return 'unisex';
        return 'sin_clasificar';
    }

    function getTipoFromCategoria(cat) {
        const c = limpiarValorImportado(cat).toLowerCase();
        if (c === 'arabe') return 'ARABE';
        if (c === 'disenador') return 'DISENADOR';
        if (c === 'nicho') return 'NICHO';
        return 'ARABE'; // Default fallback
    }

    const PLACEHOLDER_IMAGEN_DEFECTO = 'img/logo/logohorizontaldunesparfums.png';

    function resolverImagen(rutaOUrl, fallback = PLACEHOLDER_IMAGEN_DEFECTO) {
        if (!rutaOUrl || typeof rutaOUrl !== 'string') {
            return fallback;
        }
        const limpio = rutaOUrl.trim();
        if (!limpio) {
            return fallback;
        }
        if (/^(javascript|vbscript|data):/i.test(limpio)) {
            return fallback;
        }
        if (/^https?:\/\//i.test(limpio)) {
            return limpio;
        }
        return limpio;
    }

    function normalizarImagenNotas(valor) {
        if (valor === undefined || valor === null) return '';
        const limpio = limpiarValorImportado(valor);
        if (!limpio) return '';
        if (/^(javascript|vbscript|data):/i.test(limpio)) return '';
        if (/^https?:\/\//i.test(limpio)) return limpio;
        return limpio;
    }

    async function cargarDesdeRespaldo(errorGoogleSheets = null) {
        const fallbackUrl = (typeof CONFIG !== 'undefined' && CONFIG.PRODUCTOS_RESPALDO_URL)
            ? CONFIG.PRODUCTOS_RESPALDO_URL
            : "data/productos.json";
        
        try {
            let data;
            if (typeof window === 'undefined' && typeof process !== 'undefined' && process.versions && process.versions.node) {
                const fs = require('fs');
                const path = require('path');
                const filePath = path.resolve(process.cwd(), fallbackUrl);
                const content = fs.readFileSync(filePath, 'utf8');
                data = JSON.parse(content);
            } else {
                const response = await fetch(fallbackUrl);
                if (!response.ok) {
                    throw new Error(`Error HTTP al cargar el respaldo! status: ${response.status}`);
                }
                data = await response.json();
            }

            // Normalizar categorías, booleanos y género del respaldo
            const dataNormalizada = data.map(p => {
                if (p.categoria === 'sellados' || p.categoria !== 'decants') {
                    let cat = 'arabe';
                    if (p.tipo) {
                        const t = String(p.tipo).trim().toLowerCase();
                        if (t === 'arabe') cat = 'arabe';
                        else if (t === 'disenador' || t === 'diseñador') cat = 'disenador';
                        else if (t === 'nicho') cat = 'nicho';
                    }
                    p.categoria = cat;
                }
                p.visible = parseBoolean(p.visible);
                p.disponible = parseBoolean(p.disponible);
                p.destacado = parseBoolean(p.destacado);
                p.oferta = parseBoolean(p.oferta);
                const precioOfertaVal = parseNumber(p.precio_oferta ?? p.precioOferta);
                p.precio_oferta = precioOfertaVal;
                p.precioOferta = precioOfertaVal;
                p.genero = normalizarGenero(p.genero);
                p.imagen_notas = normalizarImagenNotas(p.imagen_notas ?? p.imagenNotas);
                p.ocasion = p.ocasion ? limpiarValorImportado(p.ocasion) : '';
                return p;
            });

            if (errorGoogleSheets) {
                console.warn(`[ProductosService] Falló Google Sheets (${errorGoogleSheets.message}). Usando respaldo local: ${fallbackUrl}`);
            } else {
                console.log(`[ProductosService] Productos cargados desde respaldo local: ${fallbackUrl}`);
            }

            return {
                productos: dataNormalizada,
                origen: "json-respaldo"
            };
        } catch (errorFallback) {
            console.error("[ProductosService] Error al cargar desde Google Sheets:", errorGoogleSheets ? errorGoogleSheets.message : 'N/A');
            console.error("[ProductosService] Error crítico: Falló también el respaldo local:", errorFallback.message);
            throw new Error(`Error fatal en ProductosService: GS (${errorGoogleSheets ? errorGoogleSheets.message : 'N/A'}), JSON (${errorFallback.message})`);
        }
    }

    let _cacheRespuestaProductos = null;
    let _promesaCargaProductosEnProgreso = null;
    let _lastLoadedCacheKey = null;

    function limpiarCacheMemoria() {
        _cacheRespuestaProductos = null;
        _promesaCargaProductosEnProgreso = null;
        _lastLoadedCacheKey = null;
    }

    function obtenerApiBaseUrl() {
        const rawFromConfig = (typeof CONFIG !== 'undefined' && CONFIG.DUNES_CATALOG_API_BASE_URL)
            ? String(CONFIG.DUNES_CATALOG_API_BASE_URL)
            : '';
        const rawFromWindow = (!rawFromConfig && typeof window !== 'undefined' && window.DUNES_CATALOG_API_BASE_URL)
            ? String(window.DUNES_CATALOG_API_BASE_URL)
            : '';
        return (rawFromConfig || rawFromWindow).trim().replace(/\/+$/, '');
    }

    function normalizarCategoriaApi(rawCategoria, rawTipo) {
        const catStr = limpiarValorImportado(rawCategoria)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");

        if (catStr.includes('arabe')) return 'arabe';
        if (catStr.includes('disenador') || catStr.includes('dise')) return 'disenador';
        if (catStr.includes('nicho')) return 'nicho';
        if (catStr.includes('decant')) return 'decants';

        if (rawTipo) {
            const tipoStr = limpiarValorImportado(rawTipo)
                .toLowerCase()
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "");
            if (tipoStr.includes('arabe')) return 'arabe';
            if (tipoStr.includes('disenador') || tipoStr.includes('dise')) return 'disenador';
            if (tipoStr.includes('nicho')) return 'nicho';
        }

        return 'arabe';
    }

    function normalizarProductoApi(p) {
        if (!p || typeof p !== 'object') return null;

        const idStr = p.id !== undefined && p.id !== null ? String(p.id).trim() : '';
        const nombre = p.nombre ? limpiarValorImportado(p.nombre) : '';
        const marca = p.marca ? limpiarValorImportado(p.marca) : '';
        const imagen = resolverImagen(p.imagen, '');
        const visible = parseBoolean(p.visible);

        // Regla estricta de publicación: productos ocultos o no publicados nunca se muestran
        if (!idStr || !nombre || !marca || !imagen || visible !== true) {
            return null;
        }

        const formatoRaw = limpiarValorImportado(p.formato)
            .toLowerCase()
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "");
        const categoriaDetectada = normalizarCategoriaApi(p.categoria, p.tipo);
        const esDecant = formatoRaw.includes('decant') || categoriaDetectada === 'decants';
        const categoriaNormalizada = categoriaDetectada === 'decants' ? 'arabe' : categoriaDetectada;

        const precio = normalizarNumero(p.precio, null);
        if (precio === null || precio <= 0) {
            return null;
        }

        const precioOfertaRaw = normalizarNumero(p.precio_oferta ?? p.precioOferta, null);
        const precioOfertaVal = (precioOfertaRaw !== null && precioOfertaRaw > 0) ? precioOfertaRaw : null;
        const ofertaFlag = parseBoolean(p.oferta);
        const ofertaValida = esDecant
            ? ofertaFlag
            : (ofertaFlag && precioOfertaVal !== null && precioOfertaVal < precio);

        const precioReferenciaRaw = normalizarNumero(p.precio_referencia ?? p.precioReferencia, null);
        const precioReferenciaVal = (!esDecant && precioReferenciaRaw !== null && precioReferenciaRaw > precio)
            ? precioReferenciaRaw
            : null;

        const baseProd = {
            ...p,
            id: idStr,
            nombre: nombre,
            marca: marca,
            tipo: getTipoFromCategoria(categoriaNormalizada),
            categoria: categoriaNormalizada,
            formato: esDecant ? 'decant' : 'sellado',
            genero: normalizarGenero(p.genero),
            visible: true,
            imagen: imagen,
            imagen_notas: normalizarImagenNotas(p.imagen_notas ?? p.imagenNotas),
            descripcion: p.descripcion ? limpiarValorImportado(p.descripcion) : '',
            destacado: parseBoolean(p.destacado),
            oferta: ofertaValida,
            precio: precio,
            precio_referencia: precioReferenciaVal,
            precioReferencia: precioReferenciaVal,
            precio_oferta: precioOfertaVal,
            precioOferta: precioOfertaVal,
            ocasion: p.ocasion ? limpiarValorImportado(p.ocasion) : '',
            orden: normalizarNumero(p.orden, null)
        };

        if (esDecant) {
            // Fase 5: Nunca calcular ni asumir mililitros disponibles por suposición.
            // Solo usar saldo explícito enviado por la API; si falta o es < 3ml, marcar no disponible.
            const mlRaw = p.mililitrosDisponibles ?? p.mililitros_disponibles;
            const mlVal = normalizarNumero(mlRaw, null);
            const mlDisponibles = (mlVal !== null && mlVal >= 0) ? mlVal : 0;

            let presentaciones = [];
            if (Array.isArray(p.presentaciones)) {
                presentaciones = p.presentaciones
                    .filter(pr => pr && normalizarNumero(pr.ml, 0) > 0 && normalizarNumero(pr.precio, 0) > 0)
                    .map(pr => ({
                        ml: normalizarNumero(pr.ml, 0),
                        nombre: pr.nombre ? limpiarValorImportado(pr.nombre) : `Decant ${normalizarNumero(pr.ml, 0)} ml`,
                        precio: normalizarNumero(pr.precio, 0),
                        disponible: parseBoolean(pr.disponible ?? true) && mlDisponibles >= normalizarNumero(pr.ml, 0)
                    }));
            } else {
                const p3 = normalizarNumero(p.precio_3ml ?? p.precio3ml, null);
                const p5 = normalizarNumero(p.precio_5ml ?? p.precio5ml, null);
                const p10 = normalizarNumero(p.precio_10ml ?? p.precio10ml, null);
                if (p3 !== null && p3 > 0) presentaciones.push({ ml: 3, nombre: "Decant 3 ml", precio: p3, disponible: mlDisponibles >= 3 });
                if (p5 !== null && p5 > 0) presentaciones.push({ ml: 5, nombre: "Decant 5 ml", precio: p5, disponible: mlDisponibles >= 5 });
                if (p10 !== null && p10 > 0) presentaciones.push({ ml: 10, nombre: "Decant 10 ml", precio: p10, disponible: mlDisponibles >= 10 });
            }

            baseProd.mililitrosDisponibles = mlDisponibles;
            baseProd.mililitros_disponibles = mlDisponibles;
            baseProd.presentaciones = presentaciones;
            baseProd.presentacion = p.presentacion ? limpiarValorImportado(p.presentacion) : "Decants";
            baseProd.disponible = parseBoolean(p.disponible) && mlDisponibles >= 3 && presentaciones.length > 0;
        } else {
            const stock = Math.max(0, Math.floor(normalizarNumero(p.stock, 0)));
            baseProd.stock = stock;
            baseProd.presentacion = p.presentacion ? limpiarValorImportado(p.presentacion) : '';
            baseProd.disponible = parseBoolean(p.disponible) && stock > 0;
        }

        return baseProd;
    }

    async function _ejecutarCargaProductosInterna() {
        if (typeof CONFIG === 'undefined') {
            return await cargarDesdeRespaldo(new Error("CONFIG no está configurado"));
        }

        try {
            const apiBase = obtenerApiBaseUrl();
            if (apiBase) {
                const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
                const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;
                try {
                    const apiResponse = await fetch(`${apiBase}/products`, {
                        cache: "no-store",
                        headers: { "Accept": "application/json" },
                        signal: controller ? controller.signal : undefined
                    });
                    if (timeoutId) clearTimeout(timeoutId);
                    if (!apiResponse.ok) {
                        throw new Error(`DUNES CONTROL API respondió HTTP ${apiResponse.status}`);
                    }
                    const apiPayload = await apiResponse.json();
                    if (!apiPayload || !Array.isArray(apiPayload.data)) {
                        throw new Error("La API de DUNES CONTROL devolvió un contrato inválido.");
                    }

                    const idsVistosApi = new Set();
                    const apiProducts = [];
                    for (const rawProd of apiPayload.data) {
                        const normalizado = normalizarProductoApi(rawProd);
                        if (!normalizado) continue;
                        if (idsVistosApi.has(normalizado.id)) continue;
                        idsVistosApi.add(normalizado.id);
                        apiProducts.push(normalizado);
                    }

                    const esDecantItem = (p) => String(p?.formato || '').toLowerCase().includes('decant')
                        || String(p?.categoria || '').toLowerCase().includes('decant');

                    apiProducts.sort((a, b) => {
                        const grupoA = esDecantItem(a) ? 1 : 0;
                        const grupoB = esDecantItem(b) ? 1 : 0;
                        if (grupoA !== grupoB) return grupoA - grupoB;
                        const ordenA = a.orden !== null && a.orden !== undefined ? a.orden : 9999;
                        const ordenB = b.orden !== null && b.orden !== undefined ? b.orden : 9999;
                        return ordenA - ordenB;
                    });

                    return {
                        productos: apiProducts,
                        origen: "dunes-control-api"
                    };
                } catch (apiError) {
                    if (timeoutId) clearTimeout(timeoutId);
                    console.warn('[ProductosService] API DUNES CONTROL no disponible; se intentará Google Sheets:', apiError.message);
                }
            }

            if (!CONFIG.GOOGLE_SHEETS_CSV_URL) {
                return await cargarDesdeRespaldo(new Error("DUNES CONTROL API no disponible y Google Sheets no está configurado"));
            }

            // Evitar caché HTTP del navegador usando timestamp en la URL del primer fetch
            const urlConTimestamp = CONFIG.GOOGLE_SHEETS_CSV_URL + (CONFIG.GOOGLE_SHEETS_CSV_URL.includes('?') ? '&' : '?') + 'v=' + Date.now();
            const response = await fetch(urlConTimestamp, { cache: "no-store" });
            
            if (!response.ok) {
                throw new Error(`Respuesta HTTP con error: ${response.status} ${response.statusText}`);
            }

            const text = await response.text();
            if (!text || text.trim() === '' || text.trim().toLowerCase().startsWith('<!doctype html') || text.trim().toLowerCase().startsWith('<html')) {
                throw new Error("Formato de respuesta inválido o vacío de Google Sheets (posiblemente HTML de error).");
            }

            const rows = parseCSV(text);
            if (rows.length < 2) {
                throw new Error("El CSV de Google Sheets no contiene datos suficientes.");
            }

            const headers = rows[0].map(normalizarCabecera);
            const requiredHeaders = ['id', 'nombre', 'marca', 'categoria', 'formato', 'imagen', 'visible'];
            const hasRequiredHeaders = requiredHeaders.every(req => headers.includes(req));
            if (!hasRequiredHeaders) {
                throw new Error(`El CSV no contiene los encabezados mínimos requeridos (${requiredHeaders.join(', ')}).`);
            }

            const listado = [];
            const idsVistos = new Set();
            const filasTotales = rows.length - 1;
            let filasDescartadas = 0;

            for (let i = 1; i < rows.length; i++) {
                const row = rows[i];
                if (row.length === 0 || (row.length === 1 && row[0] === '')) {
                    filasDescartadas++;
                    continue; // Ignorar filas vacías al final o intermedias
                }

                try {
                    const rawObj = {};
                    headers.forEach((header, index) => {
                        rawObj[header] = row[index] !== undefined ? row[index] : "";
                    });

                    // Validaciones básicas de campos mínimos
                    const idStr = rawObj.id ? String(rawObj.id).trim() : "";
                    if (!idStr) {
                        console.warn(`[ProductosService] Fila ${i + 1} descartada: ID de producto vacío.`);
                        filasDescartadas++;
                        continue;
                    }

                    if (idsVistos.has(idStr)) {
                        console.warn(`[ProductosService] Fila ${i + 1} descartada: ID duplicado (${idStr}).`);
                        filasDescartadas++;
                        continue;
                    }

                    const nombre = rawObj.nombre ? rawObj.nombre.trim() : "";
                    const marca = rawObj.marca ? rawObj.marca.trim() : "";
                    const imagen = rawObj.imagen ? rawObj.imagen.trim() : "";
                    const visible = parseBoolean(rawObj.visible);

                    if (!nombre || !marca || !imagen || visible === false) {
                        console.warn(`[ProductosService] Fila ${i + 1} descartada (ID ${idStr}): Datos requeridos vacíos o visible=false.`);
                        filasDescartadas++;
                        continue;
                    }

                    // Validar categoría y formato con normalización NFD insensibles a tildes/mayúsculas
                    const rawCatLimpio = limpiarValorImportado(rawObj.categoria)
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "");
                    const rawFormLimpio = limpiarValorImportado(rawObj.formato)
                        .toLowerCase()
                        .normalize("NFD")
                        .replace(/[\u0300-\u036f]/g, "");

                    let categoriaOriginal = 'arabe';
                    if (rawCatLimpio.includes('arabe')) categoriaOriginal = 'arabe';
                    else if (rawCatLimpio.includes('disenador') || rawCatLimpio.includes('dise')) categoriaOriginal = 'disenador';
                    else if (rawCatLimpio.includes('nicho')) categoriaOriginal = 'nicho';
                    else if (rawCatLimpio === 'decants') categoriaOriginal = 'decants';

                    const esDecant = rawFormLimpio.includes('decant') || rawCatLimpio.includes('decant');

                    // Normalización de objeto producto
                    const prod = {
                        id: idStr,
                        nombre: nombre,
                        marca: marca,
                        tipo: getTipoFromCategoria(categoriaOriginal),
                        categoria: categoriaOriginal === 'decants' ? 'arabe' : categoriaOriginal,
                        formato: esDecant ? 'decant' : 'sellado',
                        genero: normalizarGenero(rawObj.genero),
                        disponible: parseBoolean(rawObj.disponible),
                        visible: visible,
                        imagen: imagen,
                        imagen_notas: normalizarImagenNotas(rawObj.imagen_notas),
                        descripcion: rawObj.descripcion ? limpiarValorImportado(rawObj.descripcion) : '',
                        destacado: parseBoolean(rawObj.destacado),
                        oferta: parseBoolean(rawObj.oferta),
                        precio_oferta: parseNumber(rawObj.precio_oferta),
                        precioOferta: parseNumber(rawObj.precio_oferta),
                        ocasion: rawObj.ocasion ? limpiarValorImportado(rawObj.ocasion) : '',
                        orden: parseNumber(rawObj.orden)
                    };

                    if (esDecant) {
                        // Cargar presentaciones de decant (3ml, 5ml, 10ml)
                        const presentaciones = [];
                        const p3 = parseNumber(rawObj.precio_3ml ?? rawObj.precio3ml);
                        if (p3 !== null && p3 > 0) {
                            presentaciones.push({ ml: 3, nombre: "Decant 3 ml", precio: p3, disponible: true });
                        }
                        const p5 = parseNumber(rawObj.precio_5ml ?? rawObj.precio5ml);
                        if (p5 !== null && p5 > 0) {
                            presentaciones.push({ ml: 5, nombre: "Decant 5 ml", precio: p5, disponible: true });
                        }
                        const p10 = parseNumber(rawObj.precio_10ml ?? rawObj.precio10ml);
                        if (p10 !== null && p10 > 0) {
                            presentaciones.push({ ml: 10, nombre: "Decant 10 ml", precio: p10, disponible: true });
                        }

                        if (presentaciones.length === 0) {
                            console.warn(`[ProductosService] Fila ${i + 1} descartada (ID ${idStr}): Decant sin precios válidos.`);
                            filasDescartadas++;
                            continue;
                        }

                        prod.presentacion = rawObj.presentacion ? rawObj.presentacion.trim() : "Decants de 3, 5 y 10 ml";
                        prod.formato = "decant";
                        prod.presentaciones = presentaciones;
                        prod.mililitrosDisponibles = parseNumber(rawObj.mililitros_disponibles ?? rawObj.mililitrosDisponibles) ?? 0;
                        prod.precio_3ml = p3;
                        prod.precio_5ml = p5;
                        prod.precio_10ml = p10;

                        const basePrecio = parseNumber(rawObj.precio);
                        if (basePrecio !== null && basePrecio > 0) {
                            prod.precio = basePrecio;
                        } else {
                            const preciosValidos = presentaciones.map(pr => pr.precio).filter(p => typeof p === 'number' && p > 0);
                            prod.precio = preciosValidos.length > 0 ? Math.min(...preciosValidos) : 15;
                        }
                    } else {
                        // Validar sellado
                        const precio = parseNumber(rawObj.precio);
                        const stock = parseNumber(rawObj.stock);
                        const presentacion = rawObj.presentacion ? rawObj.presentacion.trim() : "";

                        if (precio === null || precio <= 0 || stock === null || stock < 0 || !presentacion) {
                            console.warn(`[ProductosService] Fila ${i + 1} descartada (ID ${idStr}): Datos inválidos de precio (${precio}), stock (${stock}) o presentación (${presentacion}).`);
                            filasDescartadas++;
                            continue;
                        }

                        prod.precio = precio;
                        prod.stock = stock;
                        prod.presentacion = presentacion;
                        prod.formato = "sellado";
                    }

                    idsVistos.add(idStr);
                    listado.push(prod);
                } catch (errFila) {
                    console.warn(`[ProductosService] Fila ${i + 1} descartada por excepción inesperada:`, errFila.message);
                    filasDescartadas++;
                }
            }

            if (listado.length === 0) {
                throw new Error("No se encontraron productos válidos en el CSV de Google Sheets.");
            }

            // Ordenar siempre sellados primero y decants después, respetando el campo "orden" dentro de cada formato
            const esDecantListado = (p) => String(p?.formato || '').toLowerCase().includes('decant')
                || String(p?.categoria || '').toLowerCase().includes('decant');
            listado.sort((a, b) => {
                const grupoA = esDecantListado(a) ? 1 : 0;
                const grupoB = esDecantListado(b) ? 1 : 0;
                if (grupoA !== grupoB) return grupoA - grupoB;
                const ordenA = a.orden !== null && a.orden !== undefined ? a.orden : 9999;
                const ordenB = b.orden !== null && b.orden !== undefined ? b.orden : 9999;
                return ordenA - ordenB;
            });

            console.log(`[ProductosService] Éxito: ${listado.length} productos válidos cargados desde Google Sheets (${filasTotales} recibidas, ${filasDescartadas} descartadas).`);
            return {
                productos: listado,
                origen: "google-sheets"
            };

        } catch (error) {
            return await cargarDesdeRespaldo(error);
        }
    }

    async function cargarProductos() {
        const apiBase = obtenerApiBaseUrl();
        const sheetsUrl = typeof CONFIG !== 'undefined' ? (CONFIG.GOOGLE_SHEETS_CSV_URL || '') : '';
        const currentCacheKey = `${apiBase}|${sheetsUrl}`;
        if (_lastLoadedCacheKey !== currentCacheKey) {
            _cacheRespuestaProductos = null;
            _promesaCargaProductosEnProgreso = null;
        }

        if (_cacheRespuestaProductos) {
            return _cacheRespuestaProductos;
        }
        if (_promesaCargaProductosEnProgreso) {
            return _promesaCargaProductosEnProgreso;
        }

        _promesaCargaProductosEnProgreso = (async () => {
            try {
                const resultado = await _ejecutarCargaProductosInterna();
                _cacheRespuestaProductos = resultado;
                _lastLoadedCacheKey = currentCacheKey;
                return resultado;
            } finally {
                _promesaCargaProductosEnProgreso = null;
            }
        })();

        return _promesaCargaProductosEnProgreso;
    }

    const serviceObj = {
        cargarProductos: cargarProductos,
        limpiarCacheMemoria: limpiarCacheMemoria,
        resolverImagen: resolverImagen,
        // Exponer parsers para facilitar pruebas unitarias/scripts
        _parseCSV: parseCSV,
        _parseNumber: parseNumber,
        _parseBoolean: parseBoolean,
        _normalizarGenero: normalizarGenero,
        _normalizarCabecera: normalizarCabecera,
        _normalizarImagenNotas: normalizarImagenNotas,
        _resolverImagen: resolverImagen
    };

    if (typeof window !== 'undefined') {
        window.ProductosService = serviceObj;
        window.resolverImagen = resolverImagen;
    }
    if (typeof global !== 'undefined') {
        global.ProductosService = serviceObj;
        global.resolverImagen = resolverImagen;
    }

    return serviceObj;
})();
