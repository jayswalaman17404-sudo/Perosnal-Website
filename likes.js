// Shared like counter ("lanterns") for the site, stored in Upstash Redis.
// Connect a store in Vercel: Project → Storage → Upstash for Redis. No other setup needed.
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

// A one-way hash of the visitor's IP, only used for rate limiting.
function visitor(req) {
  const ip = String(req.headers['x-forwarded-for'] || (req.socket && req.socket.remoteAddress) || '').split(',')[0].trim();
  return crypto.createHash('sha256').update((process.env.LIKE_SALT || 'kachorwa') + '|' + ip).digest('hex').slice(0, 24);
}

const KEY = 'kad:likes';

module.exports = async (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  if (!REDIS_URL || !REDIS_TOKEN) return res.status(503).json({ error: 'Likes are not connected yet.' });
  try {
    if (req.method === 'GET') {
      const [n] = await redis(['GET', KEY]);
      return res.status(200).json({ count: Number(n) || 0 });
    }
    if (req.method === 'POST') {
      // Up to 5 likes a day from one network (so a shared campus Wi-Fi still counts), no more.
      const rl = 'kad:rl:like:' + visitor(req);
      const [used] = await redis(['INCR', rl], ['EXPIRE', rl, '86400']);
      if (used > 5) {
        const [n] = await redis(['GET', KEY]);
        return res.status(200).json({ count: Number(n) || 0, counted: false });
      }
      const [n] = await redis(['INCR', KEY]);
      return res.status(200).json({ count: n, counted: true });
    }
    res.setHeader('Allow', 'GET, POST');
    return res.status(405).json({ error: 'Method not allowed' });
  } catch (e) {
    return res.status(502).json({ error: 'Storage error' });
  }
};
