// Testes locais de GET /.netlify/functions/config (sem rede real).
// Uso: node --test tests/config.test.js
// Contrato: GET com env -> 200 { supabaseUrl, supabaseAnonKey };
// sem alguma env -> 503 generico; metodo errado -> 405.

const test = require('node:test');
const assert = require('node:assert/strict');

const { handler } = require('../netlify/functions/config.js');

test.beforeEach(() => {
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_ANON_KEY;
});

async function get(method = 'GET') {
  const res = await handler({ httpMethod: method, headers: {} });
  return { status: res.statusCode, json: JSON.parse(res.body) };
}

test('GET com SUPABASE_URL e SUPABASE_ANON_KEY retorna 200 com os dois campos', async () => {
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-de-teste-local';
  const r = await get();
  assert.equal(r.status, 200);
  assert.deepEqual(r.json, {
    supabaseUrl: 'https://exemplo.supabase.co',
    supabaseAnonKey: 'anon-de-teste-local',
  });
});

test('sem alguma variavel retorna 503 generico, sem os valores', async () => {
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
  const r1 = await get();
  assert.equal(r1.status, 503);
  assert.equal(r1.json.supabaseUrl, undefined);
  assert.equal(r1.json.supabaseAnonKey, undefined);

  delete process.env.SUPABASE_URL;
  process.env.SUPABASE_ANON_KEY = 'anon-de-teste-local';
  const r2 = await get();
  assert.equal(r2.status, 503);
  assert.equal(r2.json.supabaseUrl, undefined);
  assert.equal(r2.json.supabaseAnonKey, undefined);
});

test('metodo errado retorna 405 e nao expoe valores', async () => {
  process.env.SUPABASE_URL = 'https://exemplo.supabase.co';
  process.env.SUPABASE_ANON_KEY = 'anon-de-teste-local';
  const r = await get('POST');
  assert.equal(r.status, 405);
  assert.equal(r.json.supabaseUrl, undefined);
  assert.equal(r.json.supabaseAnonKey, undefined);
});
