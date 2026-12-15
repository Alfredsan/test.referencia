// POST /api/feedback (Vercel Function, mesma origem do front)
// Contrato (Guardião da Interface):
//   entrada : { categoria, texto, anonimo }
//   categorias aceitas: ids do modal atual (FB_CATEGORIAS no index.html)
//   texto   : obrigatorio apos trim, maximo 1000 caracteres
//   anonimo : boolean (padrao false)
//   saida   : { ok: true } ou HTTP 4xx/5xx com { ok: false, erro }
//
// Segredos: TELEGRAM_BOT_TOKEN e TELEGRAM_CHAT_ID vem SOMENTE das variaveis
// de ambiente da Vercel. Nunca escrever valores neste arquivo nem no repo.
// Sem TELEGRAM_CHAT_ID configurado (pendencia do usuario), a rota responde
// 503 e NAO chama o Telegram.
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

function clientIp(req) {
  const headers = req.headers || {};
  const fwd = headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.trim()) return fwd.split(',')[0].trim();
  if (typeof headers['x-real-ip'] === 'string' && headers['x-real-ip'].trim()) {
    return headers['x-real-ip'].trim();
  }
  return (req.socket && req.socket.remoteAddress) || 'desconhecido';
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

function send(res, status, body) {
  if (typeof res.status === 'function' && typeof res.json === 'function') {
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    return res.status(status).json(body);
  }
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(body));
}

function readRawBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

async function parseBody(req) {
  if (req.body !== undefined && req.body !== null) {
    if (typeof req.body === 'string') {
      try { return JSON.parse(req.body); } catch { return null; }
    }
    return req.body;
  }
  const raw = await readRawBody(req);
  if (!raw.trim()) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function handler(req, res) {
  if (req.method !== 'POST') {
    return send(res, 405, { ok: false, erro: 'metodo nao permitido' });
  }

  const body = await parseBody(req).catch(() => null);
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return send(res, 400, { ok: false, erro: 'corpo JSON invalido' });
  }

  const { categoria, texto, anonimo } = body;
  if (typeof categoria !== 'string' || !Object.prototype.hasOwnProperty.call(CATEGORIAS, categoria)) {
    return send(res, 400, { ok: false, erro: 'categoria invalida' });
  }
  if (typeof texto !== 'string' || texto.trim().length === 0 || texto.trim().length > TEXTO_MAX) {
    return send(res, 400, { ok: false, erro: 'texto invalido' });
  }
  if (anonimo !== undefined && typeof anonimo !== 'boolean') {
    return send(res, 400, { ok: false, erro: 'anonimo invalido' });
  }

  if (rateLimited(clientIp(req), Date.now())) {
    return send(res, 429, { ok: false, erro: 'muitas tentativas, aguarde um minuto' });
  }

  const token = process.env.TELEGRAM_BOT_TOKEN;
  const chatId = process.env.TELEGRAM_CHAT_ID;
  if (!token || !chatId) {
    return send(res, 503, { ok: false, erro: 'feedback nao configurado' });
  }

  const mensagem = [
    `Feedback (${CATEGORIAS[categoria]})`,
    `Anonimo: ${anonimo ? 'sim' : 'nao'}`,
    '',
    texto.trim(),
  ].join('\n');

  try {
    const resp = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ chat_id: chatId, text: mensagem }),
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok || !data || data.ok !== true) {
      return send(res, 502, { ok: false, erro: 'falha ao enviar ao Telegram' });
    }
  } catch {
    return send(res, 502, { ok: false, erro: 'falha ao enviar ao Telegram' });
  }

  return send(res, 200, { ok: true });
}

module.exports = handler;
module.exports.CATEGORIAS = CATEGORIAS;
module.exports.LIMITE_POR_IP = LIMITE_POR_IP;
module.exports.JANELA_MS = JANELA_MS;
module.exports.__resetRateLimit = () => hits.clear();
