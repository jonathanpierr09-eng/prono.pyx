import { fetchMelbet } from '../server/melbetProxy.mjs';

export default async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', process.env.CORS_ORIGIN || '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  if (req.method === 'OPTIONS') return res.status(204).end();
  if (req.method !== 'GET') return res.status(405).json({ Success: false, Error: 'GET only' });

  const kind = String(req.query.kind || 'live');

  try {
    const { status, data, host } = await fetchMelbet(kind, req.query);
    res.setHeader('Cache-Control', 'public, s-maxage=5, stale-while-revalidate=25');
    res.setHeader('X-Upstream-Host', host);
    return res.status(status).json(data);
  } catch (err) {
    return res
      .status(err.status || 502)
      .json({ Success: false, Error: String(err.message || err) });
  }
}
