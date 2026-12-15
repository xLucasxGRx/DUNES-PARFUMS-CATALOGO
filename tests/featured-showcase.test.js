/**
 * TAREA 03 — Pruebas de regresión para la Vitrina Rotativa Automática de Fragancias Destacadas
 * Verifica: 1 tarjeta a la vez, rotación continua sin flechas, bucle al primero,
 * sin temporizadores duplicados y conservación de botones/enlaces comerciales.
 */
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const vm = require('vm');

function createMockElement(tagName = 'div') {
    const classes = new Set();
    const attrs = {};
    const children = [];
    let _innerHTML = '';

    const el = {
        tagName: tagName.toUpperCase(),
        style: {},
        children,
        classList: {
            add: (...cls) => cls.forEach(c => classes.add(c)),
            remove: (...cls) => cls.forEach(c => classes.delete(c)),
            contains: (c) => classes.has(c),
            toggle: (c, force) => {
                if (force === undefined) {
                    if (classes.has(c)) classes.delete(c); else classes.add(c);
                } else if (force) {
                    classes.add(c);
                } else {
                    classes.delete(c);
                }
            }
        },
        get className() {
            return Array.from(classes).join(' ');
        },
        set className(val) {
            classes.clear();
            String(val || '').split(/\s+/).filter(Boolean).forEach(c => classes.add(c));
        },
        setAttribute: (k, v) => { attrs[k] = String(v); },
        getAttribute: (k) => attrs[k] ?? null,
        appendChild: (child) => { children.push(child); return child; },
        get innerHTML() { return _innerHTML; },
        set innerHTML(val) {
            _innerHTML = String(val);
            if (val === '') children.length = 0;
        },
        querySelector: (selector) => {
            const cls = selector.startsWith('.') ? selector.slice(1) : null;
            if (!cls) return null;
            for (const c of children) {
                if (c.classList.contains(cls)) return c;
                const nested = c.querySelector(selector);
                if (nested) return nested;
            }
            return null;
        },
        querySelectorAll: (selector) => {
            const cls = selector.startsWith('.') ? selector.slice(1) : null;
            const res = [];
            if (!cls) return res;
            for (const c of children) {
                if (c.classList.contains(cls)) res.push(c);
                res.push(...c.querySelectorAll(selector));
            }
            return res;
        }
    };
    return el;
}

function createInterfazHarness(destacadosMock) {
    const grid = createMockElement('div');
    const section = createMockElement('section');
    const intervals = new Map();
    const timeouts = new Map();
    let nextId = 1;

    const sandbox = {
        console,
        Intl,
        Math,
        Number,
        String,
        Boolean,
        Array,
        Object,
        Set,
        Map,
        Date,
        Promise,
        Error,
        URLSearchParams,
        requestAnimationFrame: (fn) => fn(),
        setInterval: (fn, ms) => {
            const id = nextId++;
            intervals.set(id, { fn, ms });
            return id;
        },
        clearInterval: (id) => {
            intervals.delete(id);
        },
        setTimeout: (fn, ms) => {
            const id = nextId++;
            timeouts.set(id, { fn, ms });
            return id;
        },
        clearTimeout: (id) => {
            timeouts.delete(id);
        },
        document: {
            hidden: false,
            body: createMockElement('body'),
            addEventListener: () => {},
            createElement: (tag) => createMockElement(tag),
            getElementById: (id) => {
                if (id === 'productos-destacados-grid') return grid;
                if (id === 'destacados') return section;
                return null;
            },
            querySelector: () => null,
            querySelectorAll: () => []
        },
        productosModulo: {
            obtenerProductosDestacados: async () => destacadosMock
        },
        FavoritosService: {
            esFavorito: () => false
        },
        carritoModulo: {
            agregarAlCarrito: () => {}
        },
        whatsappConfig: {
            consultarDisponibilidad: () => {}
        }
    };
    sandbox.window = sandbox;
    sandbox.globalThis = sandbox;
    sandbox.window.addEventListener = () => {};

    vm.createContext(sandbox);
    vm.runInContext(fs.readFileSync('js/interfaz.js', 'utf8'), sandbox);

    return { sandbox, grid, section, intervals, timeouts };
}

test('TAREA 03 - Muestra exactamente 1 tarjeta a la vez, rota en bucle, sin flechas y sin clase reveal', async () => {
    const productos = [
        { id: 'p16', nombre: 'Mandarin Sky', marca: 'Armaf', categoria: 'arabe', presentacion: '100ml', precio: 149, precio_referencia: 189, stock: 2, disponible: true, visible: true, destacado: true, imagen: 'img/p16.webp' },
        { id: 'p17', nombre: 'Mandarin Sky Elixir', marca: 'Armaf', categoria: 'arabe', presentacion: '100 ml', precio: 169, stock: 1, disponible: true, visible: true, destacado: true, imagen: 'img/p17.webp' },
        { id: 'p18', nombre: 'Khamrah Clasico', marca: 'Lattafa', categoria: 'arabe', presentacion: '100 ml', precio: 149, stock: 2, disponible: true, visible: true, destacado: true, imagen: 'img/p18.webp' }
    ];

    const { sandbox, grid, intervals, timeouts } = createInterfazHarness(productos);
    await sandbox.cargarProductosDestacadosHome();

    assert.equal(grid.classList.contains('featured-showcase'), true);
    const stage = grid.querySelector('.featured-showcase-stage');
    assert.ok(stage, 'Debe crear el contenedor .featured-showcase-stage');
    assert.equal(stage.children.length, 1, 'Solo debe renderizar 1 tarjeta a la vez');
    assert.equal(stage.children[0].classList.contains('reveal'), false, 'No debe incluir la clase reveal');
    assert.ok(stage.children[0].innerHTML.includes('Mandarin Sky'));
    assert.ok(stage.children[0].innerHTML.includes('producto.html?id=p16'));
    assert.ok(stage.children[0].innerHTML.includes('btn-add-cart'));
    assert.ok(stage.children[0].innerHTML.includes('favorite-toggle-btn'));

    // Verificar que no existen flechas ni botones de navegación manual en la vitrina
    assert.equal(grid.querySelectorAll('.carousel-prev').length, 0);
    assert.equal(grid.querySelectorAll('.carousel-next').length, 0);
    const dots = grid.querySelectorAll('.featured-showcase-dot');
    assert.equal(dots.length, 3);
    assert.equal(dots[0].classList.contains('is-active'), true);

    // Debe existir exactamente 1 temporizador de rotación de 5000ms
    assert.equal(intervals.size, 1);
    const [intervalEntry] = intervals.values();
    assert.equal(intervalEntry.ms, 5000);

    // Simular 3 ciclos completos: p16 -> p17 -> p18 -> p16
    const avanzarPaso = () => {
        intervalEntry.fn();
        assert.equal(timeouts.size, 1);
        const [timeoutId, timeoutEntry] = timeouts.entries().next().value;
        timeouts.delete(timeoutId);
        timeoutEntry.fn();
    };

    avanzarPaso();
    assert.equal(stage.children.length, 1);
    assert.ok(stage.children[0].innerHTML.includes('Mandarin Sky Elixir'));
    assert.equal(dots[1].classList.contains('is-active'), true);

    avanzarPaso();
    assert.equal(stage.children.length, 1);
    assert.ok(stage.children[0].innerHTML.includes('Khamrah Clasico'));
    assert.equal(dots[2].classList.contains('is-active'), true);

    avanzarPaso();
    assert.equal(stage.children.length, 1);
    assert.ok(stage.children[0].innerHTML.includes('Mandarin Sky'));
    assert.equal(dots[0].classList.contains('is-active'), true);
});

test('TAREA 03 - No acumula temporizadores duplicados al reinicializar ni activa rotación con 1 solo destacado', async () => {
    const dosProductos = [
        { id: 'p16', nombre: 'Mandarin Sky', marca: 'Armaf', categoria: 'arabe', presentacion: '100ml', precio: 149, stock: 2, disponible: true, visible: true, destacado: true, imagen: 'img/p16.webp' },
        { id: 'p17', nombre: 'Mandarin Sky Elixir', marca: 'Armaf', categoria: 'arabe', presentacion: '100 ml', precio: 169, stock: 1, disponible: true, visible: true, destacado: true, imagen: 'img/p17.webp' }
    ];

    const h1 = createInterfazHarness(dosProductos);
    await h1.sandbox.cargarProductosDestacadosHome();
    await h1.sandbox.cargarProductosDestacadosHome();
    assert.equal(h1.intervals.size, 1, 'Reinicializar no debe duplicar temporizadores');

    const unProducto = [dosProductos[0]];
    const h2 = createInterfazHarness(unProducto);
    await h2.sandbox.cargarProductosDestacadosHome();
    assert.equal(h2.intervals.size, 0, 'Con 1 solo destacado no debe iniciar rotación');
    assert.equal(h2.grid.querySelectorAll('.featured-showcase-dot').length, 0);
});
