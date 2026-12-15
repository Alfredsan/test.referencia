// GET /.netlify/functions/config
// Devolve apenas { supabaseUrl, supabaseAnonKey }, lidos das variaveis de
// ambiente SUPABASE_URL e SUPABASE_ANON_KEY do painel do Netlify.
// Segredos/valores nunca ficam neste arquivo nem no repositorio.
// Se faltar alguma variavel, responde 503 com mensagem generica
// (sem dizer qual faltou). Nunca retorna service_role, chave secreta
// ou qualquer outro dado de producao.

const handler = async (event) => {
  const reply = (statusCode, json) => ({
    statusCode,
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify(json),
  });

  if (!event || event.httpMethod !== 'GET') {
    return reply(405, { ok: false, erro: 'metodo nao permitido' });
  }

  const supabaseUrl = process.env.SUPABASE_URL;
  const supabaseAnonKey = process.env.SUPABASE_ANON_KEY;
  if (!supabaseUrl || !supabaseAnonKey) {
    return reply(503, { ok: false, erro: 'configuracao nao disponivel' });
  }

  return reply(200, { supabaseUrl, supabaseAnonKey });
};

module.exports = { handler };
