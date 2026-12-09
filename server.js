// Flick bypass — servidor local. Uso:  DISCORD_TOKEN=seu_token node server.js   (Node 18+)
// O token fica só aqui no ambiente; o navegador nunca o vê.
const http = require('http');
const fs = require('fs');
const path = require('path');

// opcional: lê um arquivo .env ao lado (linhas CHAVE=valor); variáveis já definidas no ambiente têm prioridade
try {
  fs.readFileSync(path.join(__dirname, '.env'), 'utf8').split(/\r?\n/).forEach(function (line) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(["'])(.*)\1$/, '$2');
  });
} catch (e) {}

const TOKEN = process.env.DISCORD_TOKEN || '';
const CHANNEL = process.env.DISCORD_CHANNEL_ID || '1580278374629376141';
const PORT = Number(process.env.PORT) || 3000;
const API = process.env.DISCORD_API || 'https://discord.com/api/v10';
const PAGE = path.join(__dirname, 'flick_bypass.html');

function send(res, status, body, type) {
  res.writeHead(status, { 'Content-Type': type || 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(body);
}

function read_content(req) {
  return new Promise(function (ok, fail) {
    let size = 0;
    const chunks = [];
    req.on('data', function (c) {
      size += c.length;
      if (size > 10000) { fail(new Error('corpo grande demais')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', function () {
      try {
        const content = String(JSON.parse(Buffer.concat(chunks).toString('utf8')).content || '').slice(0, 2000);
        ok({ content: content, allowed_mentions: { parse: [] } });
      } catch (e) { fail(e); }
    });
    req.on('error', fail);
  });
}

async function discord(method, route, body) {
  const res = await fetch(API + route, {
    method: method,
    headers: { 'Authorization': 'Bot ' + TOKEN, 'Content-Type': 'application/json', 'User-Agent': 'DiscordBot (flick-bypass, 1.0)' },
    body: body ? JSON.stringify(body) : undefined
  });
  return { status: res.status, text: await res.text() };
}

http.createServer(async function (req, res) {
  try {
    const p = new URL(req.url, 'http://localhost').pathname;
    if (req.method === 'GET' && (p === '/' || p === '/index.html')) return send(res, 200, fs.readFileSync(PAGE), 'text/html; charset=utf-8');
    if (!p.startsWith('/discord/')) return send(res, 404, '{"error":"not_found"}');
    if (!TOKEN) return send(res, 503, '{"error":"no_token"}');

    // só estas rotas, e só no canal configurado
    const id = p.match(/^\/discord\/messages\/(\d{1,25})$/);
    let out;
    if (req.method === 'GET' && p === '/discord/me') out = await discord('GET', '/users/@me');
    else if (req.method === 'GET' && p === '/discord/messages') out = await discord('GET', '/channels/' + CHANNEL + '/messages?limit=50');
    else if (req.method === 'POST' && p === '/discord/messages') out = await discord('POST', '/channels/' + CHANNEL + '/messages', await read_content(req));
    else if (req.method === 'PATCH' && id) out = await discord('PATCH', '/channels/' + CHANNEL + '/messages/' + id[1], await read_content(req));
    else return send(res, 404, '{"error":"not_found"}');
    send(res, out.status, out.text || '{}');
  } catch (e) {
    send(res, 500, JSON.stringify({ error: String(e.message || e) }));
  }
}).listen(PORT, '127.0.0.1', function () {
  console.log('Flick bypass: http://localhost:' + PORT);
  if (!TOKEN) console.log('Aviso: DISCORD_TOKEN não definido, o menu abre mas não sincroniza.');
});
