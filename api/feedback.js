// Adapter Vercel (migracao futura): POST /api/feedback.
// Adapter fino: toda a logica vive em lib/feedback-core.js, a mesma usada
// pelo Netlify (netlify/functions/feedback.js). Segredos somente nas
// variaveis de ambiente do provedor. Nunca em arquivo do repo.

const { processFeedback, clientIp } = require('../lib/feedback-core.js');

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

async function handler(req, res) {
  let body = req.body;
  if (body === undefined || body === null) {
    body = await readRawBody(req).catch(() => null);
  }

  const { statusCode, json } = await processFeedback({
    method: req.method,
    body,
    ip: clientIp(req.headers || {}),
  });

  return send(res, statusCode, json);
}

module.exports = handler;
