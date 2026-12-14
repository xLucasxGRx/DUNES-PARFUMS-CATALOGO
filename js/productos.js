/**
 * Dunes Parfums - módulo de carga y consulta de productos
 * Carga dinámicamente los datos desde data/productos.json.
 */

let cacheProductos = [];
let promesaCargaEnProgreso = null;

/**
 * Obtiene la lista completa de productos desde el servicio centralizado (Google Sheets con fallback a JSON)
 * Guarantees single-flight request sharing and in-memory caching per page lifecycle.
 * @returns {Promise<Array>} - Promesa con la lista de productos
 */
async function obtenerProductos() {
    if (cacheProductos.length > 0) {
        return cacheProductos;
    }

    if (promesaCargaEnProgreso) {
        return promesaCargaEnProgreso;
    }

    promesaCargaEnProgreso = (async () => {
        try {
            const resultado = await ProductosService.cargarProductos();
            cacheProductos = resultado ? (resultado.productos || []) : [];
            return cacheProductos;
        } catch (error) {
            console.error('Error al cargar el catálogo de productos:', error);
            return [];
        } finally {
            promesaCargaEnProgreso = null;
        }
    })();

    return promesaCargaEnProgreso;
}

/**
 * Filtra los productos por una categoría específica
 * @param {string} categoria - Nombre de la categoría (árabes, diseñador, nicho, decants)
 * @returns {Promise<Array>}
 */
async function obtenerProductosPorCategoria(categoria) {
    const todos = await obtenerProductos();
    return todos.filter(p => p.categoria.toLowerCase() === categoria.toLowerCase());
}

/**
 * Obtiene los productos marcados como destacados o en oferta
 * @returns {Promise<Array>}
 */
async function obtenerProductosDestacados() {
    const todos = await obtenerProductos();
    return todos
        .filter(p => p.visible === true && p.destacado === true)
        .sort((a, b) => {
            if (a.disponible !== b.disponible) {
                return Number(b.disponible) - Number(a.disponible);
            }
            const ordenA = a.orden !== null && a.orden !== undefined ? Number(a.orden) : 9999;
            const ordenB = b.orden !== null && b.orden !== undefined ? Number(b.orden) : 9999;
            return ordenA - ordenB;
        })
        .slice(0, 8);
}

/**
 * Extrae el componente numérico únicamente para identificadores legados del tipo "p12" o "12".
 * Evita colisiones con prefijos distintos como "d1" (decants) o "prev-1" (preventa).
 * @param {string|number} id
 * @returns {string|null}
 */
function extraerNumeroIdLegacy(id) {
    const limpio = String(id ?? '').trim().toLowerCase();
    const match = limpio.match(/^p?(\d+)$/);
    return match ? match[1] : null;
}

/**
 * Obtiene los identificadores alias explícitos expuestos por el producto (si existen).
 * @param {Object} producto
 * @returns {Array<string>}
 */
function obtenerAliasesProducto(producto) {
    if (!producto || typeof producto !== 'object') return [];
    const candidatos = [
        producto.legacy_id,
        producto.legacyId,
        producto.catalogo_id,
        producto.codigo_catalogo,
        producto.id_legacy
    ];
    if (Array.isArray(producto.aliases)) {
        candidatos.push(...producto.aliases);
    }
    return candidatos
        .filter(v => v !== undefined && v !== null && String(v).trim() !== '')
        .map(v => String(v).trim().toLowerCase());
}

/**
 * Determina si un producto coincide con un ID solicitado preservando compatibilidad
 * con identificadores legados (p1 <-> 1) y aliases explícitos sin migración destructiva.
 * @param {Object} producto
 * @param {string|number} idBuscado
 * @returns {boolean}
 */
function coincideIdProducto(producto, idBuscado) {
    if (!producto || idBuscado === undefined || idBuscado === null) return false;
    const target = String(idBuscado).trim().toLowerCase();
    if (!target) return false;

    const prodId = String(producto.id ?? '').trim().toLowerCase();
    if (prodId && prodId === target) return true;

    const aliases = obtenerAliasesProducto(producto);
    if (aliases.includes(target)) return true;

    const numTarget = extraerNumeroIdLegacy(target);
    const numProd = extraerNumeroIdLegacy(prodId);
    if (numTarget !== null && numProd !== null && numTarget === numProd) {
        return true;
    }

    return false;
}

/**
 * Busca un producto dentro de una lista por ID con prioridad estricta:
 * 1) Coincidencia exacta de id
 * 2) Coincidencia por campo legado/alias explícito (ej. legacy_id)
 * 3) Coincidencia compatible numérica p<N> <-> <N>
 * @param {Array} productos
 * @param {string|number} id
 * @returns {Object|null}
 */
function buscarProductoPorId(productos, id) {
    if (!Array.isArray(productos) || id === undefined || id === null) return null;
    const target = String(id).trim().toLowerCase();
    if (!target) return null;

    // Prioridad 1: coincidencia exacta de id
    const exacto = productos.find(p => p && String(p.id ?? '').trim().toLowerCase() === target);
    if (exacto) return exacto;

    // Prioridad 2: alias o legacy_id explícito
    const porAlias = productos.find(p => p && obtenerAliasesProducto(p).includes(target));
    if (porAlias) return porAlias;

    // Prioridad 3: compatibilidad segura p<N> <-> <N>
    const numTarget = extraerNumeroIdLegacy(target);
    if (numTarget !== null) {
        const porNumeroLegacy = productos.find(p => {
            if (!p) return false;
            const numProd = extraerNumeroIdLegacy(p.id);
            return numProd !== null && numProd === numTarget;
        });
        if (porNumeroLegacy) return porNumeroLegacy;
    }

    return null;
}

/**
 * Busca un producto por su identificador único (compatible con IDs legados)
 * @param {string|number} id - ID del producto
 * @returns {Promise<Object|null>}
 */
async function obtenerProductoPorId(id) {
    const todos = await obtenerProductos();
    return buscarProductoPorId(todos, id);
}

/**
 * Obtiene el producto activo para la Oferta Especial (visible = true && oferta = true)
 * Rota automáticamente entre los productos con oferta activa, evitando repetir
 * inmediatamente el último producto mostrado almacenado en 'dunes_ultima_oferta_inicio'.
 * @returns {Promise<Object|null>}
 */
async function obtenerProductoOferta() {
    const todos = await obtenerProductos();
    const candidatos = (todos || []).filter(p => {
        if (!p || p.visible !== true || p.oferta !== true) return false;
        if (!p.id || !p.nombre || !p.imagen) return false;
        const precioNum = Number(p.precio);
        if (isNaN(precioNum) || precioNum <= 0) return false;
        const esDecant = p.categoria === 'decants';
        const poVal = p.precio_oferta ?? p.precioOferta;
        const tienePrecioOferta = poVal !== undefined && poVal !== null && !isNaN(Number(poVal)) && Number(poVal) > 0;
        if (!tienePrecioOferta && !esDecant) return false;
        return true;
    });

    if (candidatos.length === 0) {
        return null;
    }

    const LAST_KEY = 'dunes_ultima_oferta_inicio';

    if (candidatos.length === 1) {
        try {
            if (typeof localStorage !== 'undefined') {
                localStorage.setItem(LAST_KEY, String(candidatos[0].id).trim());
            }
        } catch (e) {}
        return candidatos[0];
    }

    let ultimoId = '';
    try {
        if (typeof localStorage !== 'undefined') {
            ultimoId = String(localStorage.getItem(LAST_KEY) || '').trim();
        }
    } catch (e) {}

    let disponibles = candidatos.filter(p => !coincideIdProducto(p, ultimoId));
    if (disponibles.length === 0) {
        disponibles = candidatos;
    }

    const randomIndex = Math.floor(Math.random() * disponibles.length);
    const seleccionado = disponibles[randomIndex];

    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(LAST_KEY, String(seleccionado.id).trim());
        }
    } catch (e) {}

    return seleccionado;
}

// Hacer las funciones disponibles globalmente
const moduloExportado = {
    obtenerProductos,
    obtenerProductosPorCategoria,
    obtenerProductosDestacados,
    obtenerProductoPorId,
    obtenerProductoOferta,
    buscarProductoPorId,
    coincideIdProducto,
    extraerNumeroIdLegacy
};

if (typeof window !== 'undefined') {
    window.productosModulo = moduloExportado;
}
if (typeof global !== 'undefined') {
    global.productosModulo = moduloExportado;
}
