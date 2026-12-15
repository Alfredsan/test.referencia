// Testes locais da rota POST /api/feedback (sem rede real).
// Uso: node --test tests/feedback.test.js
// O fetch global e substituido por um dublê que apenas registra a chamada;
// nenhuma mensagem e enviada ao Telegram de verdade.

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');

const handler = require('../api/feedback.js');

let server;
let base;
let fetchCalls = [];
let fetchBehavior = async () => ({ ok: true, json: async () => ({ ok: true }) });

const realFetch = global.fetch;

async function post(body, { ip = '192.0.2.1', method = 'POST', raw = false } = {}) {
  const res = await realFetch(`${base}/api/feedback`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'x-forwarded-for': ip,
    },
    body: method === 'GET' ? undefined : raw ? body : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

test.before(async () => {
  server = http.createServer(handler);
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  global.fetch = async (url, opts) => {
    fetchCalls.push({ url: String(url), opts });
    return fetchBehavior(url, opts);
  };
});

test.after(async () => {
  global.fetch = realFetch;
  server.close();
});

test.beforeEach(() => {
  fetchCalls = [];
  fetchBehavior = async () => ({ ok: true, json: async () => ({ ok: true }) });
  handler.__resetRateLimit();
  delete process.env.TELEGRAM_BOT_TOKEN;
  delete process.env.TELEGRAM_CHAT_ID;
});

test('GET retorna 405', async () => {
  const r = await post(null, { method: 'GET' });
  assert.equal(r.status, 405);
  assert.equal(r.json.ok, false);
});

test('categoria invalida retorna 400 e nao chama o Telegram', async () => {
  const r = await post({ categoria: 'outra', texto: 'ola', anonimo: true }, { ip: '192.0.2.10' });
  assert.equal(r.status, 400);
  assert.equal(fetchCalls.length, 0);
});

test('texto vazio ou acima de 1000 retorna 400', async () => {
  assert.equal((await post({ categoria: 'elogio', texto: '   ', anonimo: false }, { ip: '192.0.2.11' })).status, 400);
  assert.equal((await post({ categoria: 'elogio', texto: 'a'.repeat(1001), anonimo: false }, { ip: '192.0.2.12' })).status, 400);
  assert.equal(fetchCalls.length, 0);
});

test('anonimo nao boolean retorna 400', async () => {
  const r = await post({ categoria: 'sugestao', texto: 'texto ok', anonimo: 'sim' }, { ip: '192.0.2.13' });
  assert.equal(r.status, 400);
});

test('JSON invalido retorna 400', async () => {
  const r = await post('{quebrado', { ip: '192.0.2.14', raw: true });
  assert.equal(r.status, 400);
});

test('sem TELEGRAM_CHAT_ID retorna 503 e nao chama o Telegram', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'token-de-teste-local';
  const r = await post({ categoria: 'reclamacao', texto: 'demorou demais', anonimo: true }, { ip: '192.0.2.15' });
  assert.equal(r.status, 503);
  assert.equal(fetchCalls.length, 0);
});

test('com env de teste e fetch duble retorna 200 { ok: true }', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'token-de-teste-local';
  process.env.TELEGRAM_CHAT_ID = 'chat-de-teste-local';
  const r = await post({ categoria: 'elogio', texto: 'Pizza otima!', anonimo: true }, { ip: '192.0.2.16' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, { ok: true });
  assert.equal(fetchCalls.length, 1);
  assert.match(fetchCalls[0].url, /\/sendMessage$/);
  const payload = JSON.parse(fetchCalls[0].opts.body);
  assert.equal(payload.chat_id, 'chat-de-teste-local');
  assert.match(payload.text, /Elogio/);
  assert.match(payload.text, /Pizza otima!/);
  assert.doesNotMatch(payload.text, /192\.0\.2\.16/);
});

test('falha do Telegram retorna 502', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'token-de-teste-local';
  process.env.TELEGRAM_CHAT_ID = 'chat-de-teste-local';
  fetchBehavior = async () => ({ ok: false, status: 400, json: async () => ({ ok: false }) });
  const r = await post({ categoria: 'sugestao', texto: 'precisa melhorar', anonimo: false }, { ip: '192.0.2.17' });
  assert.equal(r.status, 502);
});

test('limite de 5 por IP por minuto: o 6o envio retorna 429', async () => {
  process.env.TELEGRAM_BOT_TOKEN = 'token-de-teste-local';
  process.env.TELEGRAM_CHAT_ID = 'chat-de-teste-local';
  const ip = '192.0.2.99';
  for (let i = 0; i < 5; i++) {
    const r = await post({ categoria: 'sugestao', texto: `mensagem ${i}`, anonimo: false }, { ip });
    assert.equal(r.status, 200);
  }
  const sixth = await post({ categoria: 'sugestao', texto: 'mais uma', anonimo: false }, { ip });
  assert.equal(sixth.status, 429);
});
