/**
 * Dunes Parfums - Pruebas de Integración API DUNES CONTROL,
 * Compatibilidad de Identificadores Legados y Reglas de Inventario/Decants.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

class LocalStorageMock {
    constructor() {
        this.store = {};
    }
    getItem(key) {
        return Object.prototype.hasOwnProperty.call(this.store, key) ? this.store[key] : null;
    }
    setItem(key, value) {
        this.store[key] = String(value);
    }
    removeItem(key) {
        delete this.store[key];
    }
    clear() {
        this.store = {};
    }
}

function createSandbox(apiBaseUrl = 'https://control.dunesparfums.com/api/v1/catalog/') {
    const localStorage = new LocalStorageMock();
    const sandbox = {
        console,
        URL,
        URLSearchParams,
        AbortController,
        setTimeout,
        clearTimeout,
        Date,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        JSON,
        Promise,
        Error,
        localStorage,
        CustomEvent: class {
            constructor(type, opts) {
                this.type = type;
                this.detail = opts ? opts.detail : null;
            }
        },
        document: {
            body: { appendChild: () => {} },
            getElementById: () => null,
            querySelector: () => null,
            querySelectorAll: () => [],
            addEventListener: () => {},
            createElement: () => ({
                id: '',
                className: '',
                style: {},
                hidden: false,
                innerHTML: '',
                classList: { add: () => {}, remove: () => {} },
                setAttribute: () => {},
                addEventListener: () => {},
                querySelector: () => null,
                querySelectorAll: () => [],
                appendChild: () => {},
                remove: () => {}
            })
        },
        fetch: async () => {
            throw new Error('fetch mock no configurado');
        }
    };
    sandbox.window = sandbox;
    sandbox.global = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.window.addEventListener = () => {};
    sandbox.window.dispatchEvent = () => {};
    sandbox.window.DUNES_CATALOG_API_BASE_URL = apiBaseUrl;

    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync('js/config.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/productos-service.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/productos.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/preventa-service.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/cupones-service.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/cupones.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/anuncios-service.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/favoritos-service.js', 'utf8'), sandbox);
    vm.runInContext(fs.readFileSync('js/carrito.js', 'utf8'), sandbox);
    return sandbox;
}

test('API Productos - Prioridad DUNES CONTROL, precios oferta, visibilidad, stock y decants sin ml ficticios', async () => {
    const sb = createSandbox('https://control.dunesparfums.com/api/v1/catalog///');
    let requestedUrl = '';

    sb.fetch = async (url) => {
        requestedUrl = url;
        return {
            ok: true,
            status: 200,
            json: async () => ({
                data: [
                    {
                        id: 1,
                        legacy_id: 'p1',
                        nombre: 'Khamrah',
                        marca: 'Lattafa',
                        categoria: 'Árabe',
                        formato: 'Sellado',
                        presentacion: '100 ml',
                        genero: 'Unisex',
                        precio: 180,
                        oferta: true,
                        precio_oferta: 155,
                        stock: 4,
                        disponible: true,
                        visible: true,
                        imagen: 'https://cdn.dunes.com/khamrah.webp',
                        imagen_notas: 'https://cdn.dunes.com/khamrah-notas.webp',
                        orden: 2
                    },
                    {
                        id: 2,
                        nombre: 'Producto Oculto Nuevo',
                        marca: 'Lattafa',
                        categoria: 'arabe',
                        formato: 'sellado',
                        presentacion: '100 ml',
                        precio: 150,
                        stock: 10,
                        disponible: true,
                        visible: false,
                        imagen: 'img/productos/oculto.webp',
                        orden: 1
                    },
                    {
                        id: 3,
                        nombre: 'Sin Stock Real',
                        marca: 'Armaf',
                        categoria: 'Diseñador',
                        formato: 'sellado',
                        presentacion: '100 ml',
                        precio: 210,
                        stock: 0,
                        disponible: true, // aunque venga true, stock=0 debe marcar disponible=false
                        visible: true,
                        imagen: 'img/productos/armaf.webp',
                        orden: 1
                    },
                    {
                        id: 'd1',
                        nombre: 'Decant Sin Saldo ML',
                        marca: 'Xerjoff',
                        categoria: 'decants',
                        formato: 'decant',
                        precio: 35,
                        stock: 5, // NO debe convertirse en mililitros disponibles
                        disponible: true,
                        visible: true,
                        imagen: 'img/productos/naxos.webp',
                        orden: 3
                    }
                ]
            })
        };
    };

    const res = await sb.ProductosService.cargarProductos();
    assert.equal(requestedUrl, 'https://control.dunesparfums.com/api/v1/catalog/products');
    assert.equal(res.origen, 'dunes-control-api');
    assert.equal(res.productos.length, 3, 'El producto con visible=false debe ser excluido');

    // Ordenado por campo orden (1, 2, 3)
    assert.equal(res.productos[0].id, '3');
    assert.equal(res.productos[0].categoria, 'disenador');
    assert.equal(res.productos[0].disponible, false, 'Sellado con stock 0 debe quedar no disponible');

    assert.equal(res.productos[1].id, '1');
    assert.equal(res.productos[1].categoria, 'arabe');
    assert.equal(res.productos[1].precio, 180);
    assert.equal(res.productos[1].oferta, true);
    assert.equal(res.productos[1].precio_oferta, 155);
    assert.equal(res.productos[1].precioOferta, 155);
    assert.equal(res.productos[1].disponible, true);

    // Fase 5: Decant sin mililitros explícitos ni presentaciones no debe mostrar disponibilidad ficticia
    assert.equal(res.productos[2].id, 'd1');
    assert.equal(res.productos[2].formato, 'decant');
    assert.equal(res.productos[2].mililitrosDisponibles, 0);
    assert.equal(res.productos[2].disponible, false);
});

test('API Productos - Respeta lista vacía 200 sin caer a Google Sheets, pero cae a respaldo si API falla', async () => {
    const sb = createSandbox('https://control.dunesparfums.com/api/v1/catalog');
    let calledUrls = [];

    sb.fetch = async (url) => {
        calledUrls.push(url);
        return {
            ok: true,
            status: 200,
            json: async () => ({ data: [] })
        };
    };

    const resVacio = await sb.ProductosService.cargarProductos();
    assert.equal(resVacio.origen, 'dunes-control-api');
    assert.deepEqual(Array.from(resVacio.productos), []);
    assert.equal(calledUrls.length, 1, 'No debe llamar a Google Sheets si la API respondió 200 con []');

    // Ahora simular caída de API -> debe intentar Google Sheets CSV
    sb.ProductosService.limpiarCacheMemoria();
    calledUrls = [];
    sb.fetch = async (url) => {
        calledUrls.push(url);
        if (url.includes('/api/v1/catalog/products')) {
            return { ok: false, status: 503 };
        }
        return {
            ok: true,
            status: 200,
            text: async () => [
                'id,nombre,marca,categoria,formato,genero,disponible,visible,imagen,precio,stock,presentacion',
                'p1,Khamrah Sheets,Lattafa,arabe,sellado,unisex,true,true,img/p1.webp,180,2,100 ml'
            ].join('\n')
        };
    };

    const resFallback = await sb.ProductosService.cargarProductos();
    assert.equal(resFallback.origen, 'google-sheets');
    assert.equal(resFallback.productos.length, 1);
    assert.equal(calledUrls.length, 2);
});

test('API Preventas - Consume /preorders y /preorder-config respetando campos reales y fallback', async () => {
    const sb = createSandbox('https://control.dunesparfums.com/api/v1/catalog');
    const urls = [];

    sb.fetch = async (url) => {
        urls.push(url);
        if (url.endsWith('/preorders')) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    data: [{
                        id: 'prev-10',
                        nombre: 'Xerjoff Naxos',
                        marca: 'Xerjoff',
                        categoria: 'Nicho',
                        genero: 'Unisex',
                        formato_presentacion: '100 ml',
                        precio_regular: 1299,
                        precio_preventa: 999,
                        stock: 2,
                        disponible: true,
                        visible: true,
                        imagen: 'img/productos/naxos.webp',
                        ocasion: 'Noche,Formal'
                    }]
                })
            };
        }
        if (url.endsWith('/preorder-config')) {
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    data: {
                        fecha_llegada: '15 de mayo',
                        mensaje: 'Llega pronto',
                        activo: true
                    }
                })
            };
        }
        throw new Error(`URL inesperada: ${url}`);
    };

    const prods = await sb.PreventaService.cargarProductos(true);
    assert.equal(sb.PreventaService.obtenerOrigen(), 'dunes-control-api');
    assert.equal(prods.length, 1);
    assert.equal(prods[0].precio_preventa, 999);
    assert.equal(prods[0].stock, 2);

    const cfg = await sb.PreventaService.cargarConfiguracionPreventa({ forzarRecarga: true });
    assert.equal(cfg.activo, true);
    assert.equal(cfg.fecha_llegada, '15 de mayo');
    assert.equal(cfg.mensaje, 'Llega pronto');
    assert.deepEqual(urls, [
        'https://control.dunesparfums.com/api/v1/catalog/preorders',
        'https://control.dunesparfums.com/api/v1/catalog/preorder-config'
    ]);
});

test('API Cupones y Anuncios - Soporta arrays JSON, orden, filtrado y recarga tras limpiarCache()', async () => {
    const sb = createSandbox('https://control.dunesparfums.com/api/v1/catalog');
    let couponCalls = 0;
    let announcementCalls = 0;

    sb.fetch = async (url) => {
        if (url.endsWith('/coupons')) {
            couponCalls++;
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    data: [
                        {
                            codigo: 'VIP10',
                            tipo: 'porcentaje',
                            valor: 10,
                            monto_minimo: 100,
                            descuento_maximo: 50,
                            activo: true,
                            alcance: 'productos',
                            productos_permitidos: ['p1', 'p2'], // JSON array!
                            orden: 2
                        },
                        {
                            codigo: 'INVALIDO',
                            tipo: 'porcentaje',
                            valor: 150, // >100% debe descartarse
                            activo: true,
                            alcance: 'todos',
                            orden: 1
                        }
                    ]
                })
            };
        }
        if (url.endsWith('/announcements')) {
            announcementCalls++;
            return {
                ok: true,
                status: 200,
                json: async () => ({
                    data: [
                        { activo: false, texto: 'Oculto', orden: 1 },
                        { activo: true, texto: 'Envío gratis', orden: 2 },
                        { activo: true, texto: 'Nuevo stock', orden: 1 }
                    ]
                })
            };
        }
        throw new Error(`URL inesperada: ${url}`);
    };

    const cupones = await sb.cuponesService.cargarCupones();
    assert.equal(cupones.length, 1);
    assert.equal(cupones[0].codigo, 'VIP10');
    assert.deepEqual(Array.from(cupones[0].productosPermitidos), ['p1', 'p2']);

    // Verificar que promesaCarga se limpió correctamente al recargar
    sb.cuponesService.limpiarCache();
    await sb.cuponesService.cargarCupones();
    assert.equal(couponCalls, 2);

    const anuncios = await sb.AnunciosService.cargarAnuncios();
    assert.equal(anuncios.length, 2);
    assert.equal(anuncios[0].texto, 'Nuevo stock');
    assert.equal(anuncios[1].texto, 'Envío gratis');

    sb.AnunciosService.limpiarCache();
    await sb.AnunciosService.cargarAnuncios();
    assert.equal(announcementCalls, 2);
});

test('Compatibilidad IDs Legados - Carrito, Favoritos, Cupones y Enlaces preservan p1 <-> 1 y legacy_id', async () => {
    const sb = createSandbox('https://control.dunesparfums.com/api/v1/catalog');

    sb.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({
            data: [
                {
                    id: '42',
                    legacy_id: 'p1',
                    nombre: 'Khamrah',
                    marca: 'Lattafa',
                    categoria: 'arabe',
                    formato: 'sellado',
                    presentacion: '100 ml',
                    precio: 180,
                    stock: 3,
                    disponible: true,
                    visible: true,
                    imagen: 'img/productos/khamrah.webp'
                },
                {
                    id: '2',
                    nombre: 'Honor and Glory',
                    marca: 'Lattafa',
                    categoria: 'arabe',
                    formato: 'sellado',
                    presentacion: '100 ml',
                    precio: 145,
                    stock: 2,
                    disponible: true,
                    visible: true,
                    imagen: 'img/productos/honor.webp'
                }
            ]
        })
    });

    // 1. Enlaces individuales y búsqueda por ID legado (legacy_id y p<N> <-> <N>)
    const prodPorLegacy = await sb.productosModulo.obtenerProductoPorId('p1');
    assert.ok(prodPorLegacy);
    assert.equal(prodPorLegacy.id, '42');

    const prodPorNumero = await sb.productosModulo.obtenerProductoPorId('p2');
    assert.ok(prodPorNumero);
    assert.equal(prodPorNumero.id, '2');

    // No debe colisionar prefijo decant 'd2' con sellado '2'
    const noColisionDecant = await sb.productosModulo.obtenerProductoPorId('d2');
    assert.equal(noColisionDecant, null);

    // 2. Favoritos guardados con p2 se reconocen cuando el catálogo usa id "2"
    sb.FavoritosService.agregarFavorito('p2');
    assert.equal(sb.FavoritosService.esFavorito('2'), true);
    assert.equal(sb.FavoritosService.esFavorito('p2'), true);
    assert.equal(sb.FavoritosService.esFavorito('d2'), false);

    // 3. Carrito existente en localStorage con ID legado "p1" se actualiza correctamente y no se duplica
    sb.localStorage.setItem('dunes_cart', JSON.stringify([{
        id: 'p1',
        idProducto: 'p1',
        nombre: 'Khamrah',
        marca: 'Lattafa',
        imagen: 'img/productos/khamrah.webp',
        tipo: 'ARABE',
        categoria: 'arabe',
        presentacion: 'Sellado / 100 ml',
        tamanoMl: null,
        precioUnitario: 180,
        cantidad: 1,
        subtotal: 180
    }]));

    await sb.carritoModulo.actualizarCantidadItem('p1', 2);
    let cart = sb.carritoModulo.obtenerCarrito();
    assert.equal(cart.length, 1);
    assert.equal(cart[0].cantidad, 2);

    // Agregar el mismo producto usando el nuevo ID '42' debe sumar sobre el ítem existente en vez de duplicarlo
    await sb.carritoModulo.agregarAlCarrito('42', 1, null);
    cart = sb.carritoModulo.obtenerCarrito();
    assert.equal(cart.length, 1);
    assert.equal(cart[0].cantidad, 3);

    // 4. Cupones con productosPermitidos = ['p2'] aplican a ítems del carrito con idProducto = '2'
    const resCupon = sb.cuponesModulo.validarCupon({
        codigo: 'ESPECIAL',
        tipo: 'monto_fijo',
        valor: 20,
        activo: true,
        alcance: 'productos',
        productosPermitidos: ['p2'],
        montoMinimo: 0
    }, {
        items: [{ id: '2', idProducto: '2', precioUnitario: 145, cantidad: 1 }]
    });
    assert.equal(resCupon.valido, true);
    assert.equal(resCupon.descuento, 20);
});
