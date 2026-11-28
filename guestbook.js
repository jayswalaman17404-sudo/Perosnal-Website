// The village notice board: visitors pin short notes, stored in Upstash Redis.
// Connect a store in Vercel: Project → Storage → Upstash for Redis.
// Optional: set GUESTBOOK_ADMIN_KEY to delete a note with
//   curl -X DELETE "https://<your-site>/api/guestbook?id=<note id>" -H "x-admin-key: <key>"
const crypto = require('crypto');

function env(names) {
  for (const n of names) if (process.env[n]) return process.env[n];
  for (const [k, v] of Object.entries(process.env)) if (v && names.some((n) => n.startsWith('_') && k.endsWith(n))) return v;
  return '';
}
const REDIS_URL = env(['KV_REST_API_URL', 'UPSTASH_REDIS_REST_URL', '_KV_REST_API_URL', '_REDIS_REST_URL']);
const REDIS_TOKEN = env(['KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_TOKEN', '_KV_REST_API_TOKEN', '_REDIS_REST_TOKEN']);

async function redis(...commands) {
  const r = await fetch(REDIS_URL.replace(/\/$/, '') + '/pipeline', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + REDIS_TOKEN, 'Content-Type': 'application/json' },
    body: JSON.stringify(commands),
  });
  if (!r.ok) throw new Error('redis ' + r.status);
  return (await r.json()).map((x) => { if (x.error) throw new Error(x.error); return x.result; });
}

function visitor(req) {
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  return crypto.createHash('sha256').update((process.env.LIKE_SALT || 'kachorwa') + '|' + ip).digest('hex').slice(0, 24);
}

const LIST = 'kad:notes';
const KEEP = 300; // notes kept
const SHOW = 60;  // notes shown on the board
const LINK = /(https?:\/\/|www\.|<\s*a\b|\b[a-z0-9-]+\.(com|net|org|io|ru|xyz|info|biz|link|top|click)\b)/i;
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f\u007f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!REDIS_URL || !REDIS_TOKEN) return res.status(503).json({ error: 'The guestbook is not connected yet.' });
  try {
    if (req.method === 'GET') {
      const [rows] = await redis(['LRANGE', LIST, '0', String(SHOW - 1)]);
      const notes = (rows || []).map((r) => { try { return JSON.parse(r); } catch (e) { return null; } }).filter(Boolean);
      return res.status(200).json({ notes });
    }
    if (req.method === 'POST') {
      let b = req.body || {};
      if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = {}; } }
      if (b.website) return res.status(200).json({ ok: true, note: null }); // honeypot field: quietly drop bots
      const text = clean(b.text, 240);
      const name = clean(b.name, 40);
      const c = Math.max(0, Math.min(4, parseInt(b.c, 10) || 0));
      if (text.length < 2) return res.status(400).json({ error: 'Write a little more.' });
      if (LINK.test(text) || LINK.test(name)) return res.status(400).json({ error: 'Notes can’t include links.' });
      const rl = 'kad:rl:note:' + visitor(req);
      const [used] = await redis(['INCR', rl], ['EXPIRE', rl, '3600']);
      if (used > 3) return res.status(429).json({ error: 'Too many notes from here. Try again later.' });
      const note = { id: Date.now().toString(36) + crypto.randomBytes(3).toString('hex'), name, text, c, t: Date.now() };
      await redis(['LPUSH', LIST, JSON.stringify(note)], ['LTRIM', LIST, '0', String(KEEP - 1)]);
      return res.status(201).json({ ok: true, note });
    }
    if (req.method === 'DELETE') {
      const key = process.env.GUESTBOOK_ADMIN_KEY;
      if (!key || req.headers['x-admin-key'] !== key) return res.status(401).json({ error: 'Not allowed' });
      const id = String((req.query && req.query.id) || '');
      const [rows] = await redis(['LRANGE', LIST, '0', '-1']);
      const hit = (rows || []).find((r) => { try { return JSON.parse(r).id === id; } catch (e) { return false; } });
      if (!hit) return res.status(404).json({ error: 'No note with that id' });
      await redis(['LREM', LIST, '1', hit]);
      return res.status(200).json({ ok: true });
    }
    res.setHeader('Allow', 'GET, POST, DELETE');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'Storage error' });
  }
};
