// Nucleo agnostico do POST /api/feedback (sem Vercel, sem Netlify).
// Contrato (Guardiao da Interface):
//   entrada : { categoria, texto, anonimo }
//   categorias aceitas: ids do modal atual (FB_CATEGORIAS no index.html)
//   texto   : obrigatorio apos trim, maximo 1000 caracteres
//   anonimo : boolean (padrao false)
//   saida   : { ok: true } ou HTTP 4xx/5xx com { ok: false, erro }
//
// Segredos: TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID vem SOMENTE das variaveis
// de ambiente do provedor (Netlify hoje; Vercel na migracao futura).
// Nunca escrever valores neste arquivo nem no repo.
// Sem TELEGRAM_CHAT_ID configurado, responde 503 e NAO chama o Telegram.
//
// Limite por IP: 5 envios validos por IP a cada 60 segundos (janela fixa,
// em memoria da instancia; best effort em serverless, sem banco nem KV).

const CATEGORIAS = {
  elogio: 'Elogio',
  sugestao: 'Sugestao',
  reclamacao: 'Reclamacao',
};
const TEXTO_MAX = 1000;
const LIMITE_POR_IP = 5;
const JANELA_MS = 60_000;

const hits = new Map(); // ip -> { count, resetAt }

function clientIp(headers) {
  const h = headers || {};
  const get = (name) =>
    h[name] || h[name.split('-').map((p, i) => (i ? p[0].toUpperCase() + p.slice(1) : p)).join('-')] || '';
  const fwd = String(get('x-forwarded-for'));
  if (fwd.trim()) return fwd.split(',')[0].trim();
  const real = String(get('x-real-ip'));
  if (real.trim()) return real.trim();
  return 'desconhecido';
}

function rateLimited(ip, now) {
  let entry = hits.get(ip);
  if (!entry || now >= entry.resetAt) {
    entry = { count: 0, resetAt: now + JANELA_MS };
    hits.set(ip, entry);
  }
  entry.count += 1;
  return entry.count > LIMITE_POR_IP;
}

function parseBody(body) {
  if (body === undefined || body === null) return null;
  if (typeof body === 'string') {
    if (!body.trim()) return null;
    try { return JSON.parse(body); } catch { return null; }
  }
  return body;
}

// processFeedback({ method, body, ip, env, fetchImpl })
//   -> Promise<{ statusCode, json }>
// body pode ser objeto ja parseado ou string JSON crua.
async function processFeedback({ method, body, ip, env = process.env, fetchImpl } = {}) {
  const doFetch = fetchImpl || ((...args) => globalThis.fetch(...args));
  const reply = (statusCode, json) => ({ statusCode, json });

  if (method !== 'POST') {
    return reply(405, { ok: false, erro: 'metodo nao permitido' });
  }

  const parsed = parseBody(body);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return reply(400, { ok: false, erro: 'corpo JSON invalido' });
  }

  const { categoria, texto, anonimo } = parsed;
  if (typeof categoria !== 'string' || !Object.prototype.hasOwnProperty.call(CATEGORIAS, categoria)) {
    return reply(400, { ok: false, erro: 'categoria invalida' });
  }
  if (typeof texto !== 'string' || texto.trim().length === 0 || texto.trim().length > TEXTO_MAX) {
    return reply(400, { ok: false, erro: 'texto invalido' });
  }
  if (anonimo !== undefined && typeof anonimo !== 'boolean') {
    return reply(400, { ok: false, erro: 'anonimo invalido' });
  }

  if (rateLimited(ip || 'desconhecido', Date.now())) {
    return reply(429, { ok: false, erro: 'muitas tentativas, aguarde um minuto' });
  }

  const token = env.TELEGRAM_BOT_TOKEN;
  const chatId = env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return reply(503, { ok: false, erro: 'feedback nao configurado' });
  }

  const mensagem = [
    `Feedback (${CATEGORIAS[categoria]})`,
    `Anonimo: ${anonimo ? 'sim' : 'nao'}`,
    '',
    texto.trim(),
  ].join('\n');

  try {
    const resp = await doFetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: mensagem }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || data.ok !== true) {
      return reply(502, { ok: false, erro: 'falha ao enviar ao Telegram' });
    }
  } catch {
    return reply(502, { ok: false, erro: 'falha ao enviar ao Telegram' });
  }

  return reply(200, { ok: true });
}

module.exports = {
  processFeedback,
  clientIp,
  CATEGORIAS,
  TEXTO_MAX,
  LIMITE_POR_IP,
  JANELA_MS,
  __resetRateLimit: () => hits.clear(),
};
