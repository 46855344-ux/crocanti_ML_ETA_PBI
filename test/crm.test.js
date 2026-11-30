'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { crearApp } = require('../app');

async function conServidor(app, fn) {
    const servidor = app.listen(0);
    await new Promise((resolve) => servidor.once('listening', resolve));
    const { port } = servidor.address();
    try {
        return await fn(`http://127.0.0.1:${port}`);
    } finally {
        await new Promise((resolve) => servidor.close(resolve));
    }
}

test('GET /crm/ sirve el CRM y / redirige al CRM', async () => {
    const pool = { query: async () => ({ rows: [], rowCount: 0 }) };
    const app = crearApp(pool);

    await conServidor(app, async (base) => {
        const pagina = await fetch(`${base}/crm/`);
        assert.equal(pagina.status, 200);
        const html = await pagina.text();
        assert.match(html, /Crocanti CRM/);
        assert.match(html, /app\.js/);

        const estilos = await fetch(`${base}/crm/styles.css`);
        assert.equal(estilos.status, 200);
        assert.match(estilos.headers.get('content-type') || '', /text\/css/);

        const script = await fetch(`${base}/crm/app.js`);
        assert.equal(script.status, 200);
        assert.match(script.headers.get('content-type') || '', /javascript/);

        const raiz = await fetch(`${base}/`, { redirect: 'manual' });
        assert.equal(raiz.status, 302);
        assert.equal(raiz.headers.get('location'), '/crm/');
    });
});
