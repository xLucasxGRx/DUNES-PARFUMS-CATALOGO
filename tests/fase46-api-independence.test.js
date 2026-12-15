/**
 * FASE 4.6 — Pruebas de Independización Definitiva del Storefront respecto a Google Sheets y productos.json.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

function runApiEnv(hostname) {
    const ctx = {
        window: { location: { hostname } }
    };
    ctx.globalThis = ctx;
    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('js/api-env.js', 'utf8'), ctx);
    return ctx.window.DUNES_CATALOG_API_BASE_URL;
}

test('FASE 4.6 - api-env.js resuelve localhost -> 127.0.0.1:8000 y producción -> HTTPS Oracle Cloud', () => {
    assert.equal(runApiEnv('127.0.0.1'), 'http://127.0.0.1:8000/api/v1/catalog');
    assert.equal(runApiEnv('localhost'), 'http://127.0.0.1:8000/api/v1/catalog');
    assert.equal(runApiEnv('dunesparfums.com'), 'https://dunesparfums.duckdns.org/api/v1/catalog');
    assert.equal(runApiEnv('www.dunesparfums.com'), 'https://dunesparfums.duckdns.org/api/v1/catalog');
    assert.ok(!runApiEnv('dunesparfums.com').includes('localhost'));
    assert.ok(runApiEnv('dunesparfums.com').startsWith('https://'));
});

test('FASE 4.6 - config.js no contiene URLs de Google Sheets ni rutas comerciales a productos.json', () => {
    const configCode = fs.readFileSync('js/config.js', 'utf8');
    assert.ok(!configCode.includes('docs.google.com/spreadsheets'), 'config.js no debe referenciar Google Sheets');
    assert.ok(!configCode.includes('data/productos.json'), 'config.js no debe referenciar data/productos.json');
    assert.ok(!configCode.includes('data/preventa.json'), 'config.js no debe referenciar data/preventa.json');
    assert.ok(configCode.includes('https://dunesparfums.duckdns.org/api/v1/catalog'));
});

test('FASE 4.6 - Todos los servicios comerciales consumen exclusivamente DUNES CONTROL API sin fallback', async () => {
    const calledUrls = [];
    const ctx = {
        console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
        Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, Error,
        fetch: async (url) => {
            calledUrls.push(String(url));
            return { ok: false, status: 503 };
        }
    };
    ctx.window = ctx;
    ctx.global = ctx;
    ctx.globalThis = ctx;
    ctx.window.DUNES_CATALOG_API_BASE_URL = 'https://dunesparfums.duckdns.org/api/v1/catalog';

    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('js/config.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/productos-service.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/preventa-service.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/cupones-service.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/anuncios-service.js', 'utf8'), ctx);

    await assert.rejects(() => ctx.ProductosService.cargarProductos(), /HTTP 503/);
    await assert.rejects(() => ctx.PreventaService.cargarProductos(true), /HTTP 503/);
    assert.deepEqual(Array.from(await ctx.cuponesService.cargarCupones()), []);
    assert.deepEqual(Array.from(await ctx.AnunciosService.cargarAnuncios()), []);
    const preCfg = await ctx.PreventaService.cargarConfiguracionPreventa({ forzarRecarga: true });
    assert.equal(preCfg.activo, false);

    assert.equal(calledUrls.length, 5);
    assert.ok(calledUrls.every(u => u.startsWith('https://dunesparfums.duckdns.org/api/v1/catalog/')));
    assert.ok(calledUrls.every(u => !u.includes('google.com') && !u.includes('productos.json')));
});

test('FASE 4.6 - Identificadores DUNES (p16..p29, d1..d3), orden global 1-1000/1001-2000 y bloqueo de IDs sin correspondencia', async () => {
    const ctx = {
        console, URL, URLSearchParams, AbortController, setTimeout, clearTimeout,
        Date, Math, Number, String, Boolean, Array, Object, Set, Map, JSON, Promise, Error,
        fetch: async () => ({
            ok: true,
            status: 200,
            json: async () => ({
                data: [
                    { id: 'd2', legacy_id: 'd2', nombre: 'Mandarin Sky', marca: 'Armaf', categoria: 'arabe', formato: 'decant', presentacion: 'Decants', precio: 15, mililitros_disponibles: 10, disponible: true, visible: true, orden: 1001, imagen: 'https://cdn.dunes.com/d2.webp', presentaciones: [{ ml: 3, nombre: 'Decant 3 ml', precio: 15, disponible: true }, { ml: 5, nombre: 'Decant 5 ml', precio: 20, disponible: true }] },
                    { id: 'p16', legacy_id: 'p16', nombre: 'Mandarin Sky', marca: 'Armaf', categoria: 'arabe', formato: 'sellado', presentacion: '100 ml', precio: 149, precio_referencia: 189, stock: 2, disponible: true, visible: true, orden: 1, imagen: 'https://cdn.dunes.com/p16.webp' },
                    { id: 'p29', legacy_id: 'p29', nombre: 'His Confession', marca: 'Lattafa', categoria: 'arabe', formato: 'sellado', presentacion: '100 ml', precio: 189, stock: 0, disponible: false, visible: true, mostrar_sin_stock: true, orden: 2, imagen: 'https://cdn.dunes.com/p29.webp' }
                ]
            })
        })
    };
    ctx.window = ctx;
    ctx.global = ctx;
    ctx.globalThis = ctx;
    ctx.window.DUNES_CATALOG_API_BASE_URL = 'https://dunesparfums.duckdns.org/api/v1/catalog';

    vm.createContext(ctx);
    vm.runInContext(fs.readFileSync('js/config.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/productos-service.js', 'utf8'), ctx);
    vm.runInContext(fs.readFileSync('js/productos.js', 'utf8'), ctx);

    const res = await ctx.ProductosService.cargarProductos();
    assert.equal(res.origen, 'dunes-control-api');
    assert.deepEqual(
        Array.from(res.productos, p => p.id),
        ['p16', 'p29', 'd2']
    );
    assert.equal(res.productos[0].precio, 149);
    assert.equal(res.productos[0].precio_referencia, 189);
    assert.equal(res.productos[1].disponible, false);
    assert.equal(res.productos[2].formato, 'decant');

    // ID antiguo sin correspondencia (ej. '501' o '25') NO debe asociarse por nombre ni precio
    assert.equal(ctx.productosModulo.buscarProductoPorId(res.productos, '25'), null);
    assert.equal(ctx.productosModulo.buscarProductoPorId(res.productos, '501'), null);
    assert.equal(ctx.productosModulo.buscarProductoPorId(res.productos, 'p16').id, 'p16');
    assert.equal(ctx.productosModulo.buscarProductoPorId(res.productos, 'd2').id, 'd2');
});

