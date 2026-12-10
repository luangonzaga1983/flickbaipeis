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

// Header da mensagem de config (igual ao HEADER do index.html)
const HEADER = '**Flick bypass — config**';
let BOT_ID = null; // cache do id do bot entre execuções quentes

function text(res, code, body) {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(code).send(body);
}

// GET /raw -> texto puro com a config atual (lido direto da mensagem do Discord)
async function raw(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return text(res, 405, 'method not allowed\n');
  if (!TOKEN) return text(res, 503, 'no token\n');
  if (!BOT_ID) {
    const me = await discord('GET', '/users/@me');
    if (me.status !== 200) return text(res, me.status, 'discord error ' + me.status + '\n');
    BOT_ID = JSON.parse(me.text).id;
  }
  const list = await discord('GET', '/channels/' + CHANNEL + '/messages?limit=50');
  if (list.status !== 200) return text(res, list.status, 'discord error ' + list.status + '\n');
  const msg = JSON.parse(list.text).find(function (m) {
    return m.author && m.author.id === BOT_ID && String(m.content || '').indexOf(HEADER) === 0;
  });
  if (!msg) return text(res, 404, 'no config yet\n');
  // Remove o negrito do Discord (**...**) para ficar igual ao que aparece na mensagem
  const body = msg.content.replace(/\r/g, '').replace(/\*\*(.+?)\*\*/g, '$1');
  return text(res, 200, body + '\n');
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (req.query.route === 'raw') {
    try { return await raw(req, res); }
    catch (e) { return text(res, 500, 'error: ' + String(e.message || e) + '\n'); }
  }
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
