// Função serverless da Vercel — equivalente às rotas /discord/* do server.js
// Variáveis de ambiente (Vercel > Settings > Environment Variables):
//   DISCORD_TOKEN (obrigatória), DISCORD_CHANNEL_ID (opcional)
const TOKEN = process.env.DISCORD_TOKEN || '';
const CHANNEL = process.env.DISCORD_CHANNEL_ID || '1580278374629376141';
const API = process.env.DISCORD_API || 'https://discord.com/api/v10';

async function discord(method, route, body) {
  const res = await fetch(API + route, {
    method,
    headers: {
      'Authorization': 'Bot ' + TOKEN,
      'Content-Type': 'application/json',
      'User-Agent': 'DiscordBot (flick-bypass, 1.0)'
    },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, text: await res.text() };
}

function payload(req) {
  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
  const content = String((b && b.content) || '').slice(0, 2000);
  return { content, allowed_mentions: { parse: [] } };
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  try {
    if (!TOKEN) return res.status(503).send('{"error":"no_token"}');
    const { route, id } = req.query;
    let out;
    if (req.method === 'GET' && route === 'me') out = await discord('GET', '/users/@me');
    else if (req.method === 'GET' && route === 'messages' && !id) out = await discord('GET', '/channels/' + CHANNEL + '/messages?limit=50');
    else if (req.method === 'POST' && route === 'messages' && !id) out = await discord('POST', '/channels/' + CHANNEL + '/messages', payload(req));
    else if (req.method === 'PATCH' && route === 'messages' && /^\d{1,25}$/.test(id || '')) out = await discord('PATCH', '/channels/' + CHANNEL + '/messages/' + id, payload(req));
    else return res.status(404).send('{"error":"not_found"}');
    res.status(out.status).send(out.text || '{}');
  } catch (e) {
    res.status(500).send(JSON.stringify({ error: String(e.message || e) }));
  }
};
