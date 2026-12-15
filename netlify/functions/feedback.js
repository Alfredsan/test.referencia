// Adapter Netlify: POST /api/feedback -> /.netlify/functions/feedback
// (redirect no netlify.toml). Toda a logica vive em lib/feedback-core.js,
// compartilhada com o adapter da Vercel (api/feedback.js), para migrar
// de provedor sem reescrever as regras.
//
// Segredos (TELEGRAM_BOT_TOKEN, TELEGRAM_CHAT_ID): somente no painel do
// Netlify (Site settings > Environment variables). Nunca em arquivo do repo.

const { processFeedback, clientIp, __resetRateLimit } = require('../../lib/feedback-core.js');

const handler = async (event) => {
  const headers = (event && event.headers) || {};
  let body = event ? event.body : null;
  if (body && event.isBase64Encoded) {
    body = Buffer.from(body, 'base64').toString('utf8');
  }

  const { statusCode, json } = await processFeedback({
    method: event ? event.httpMethod : undefined,
    body,
    ip: clientIp(headers),
  });

  return {
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(json),
  };
};

module.exports = { handler, __resetRateLimit };
