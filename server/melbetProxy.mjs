/**
 * Couche réseau unique pour Melbet.
 * Centralise : hôte upstream, chemins, en-têtes, timeout, cache court.
 */

const FALLBACK_HOSTS = [
  'https://melbet.com',
  'https://melbet.org',
  'https://melbet-10.com',
];

// MELBET_HOSTS="https://melbet.com,https://melbet.org"
export const MELBET_HOSTS = (() => {
  const raw = (process.env.MELBET_HOSTS ?? '').trim();
  const list = raw ? raw.split(',') : FALLBACK_HOSTS;
  return list.map((h) => h.trim().replace(/\/+$/, '')).filter((h) => /^https?:\/\//.test(h));
})();

export const MELBET_PATHS = {
  live: '/LiveFeed/Get1x2_VZip',
  line: '/LineFeed/Get1x2_VZip',
  liveSports: '/LiveFeed/GetSportsShortZip',
  lineSports: '/LineFeed/GetSportsShortZip',
};

export const MELBET_DEFAULT_PARAMS = {
  lng: process.env.MELBET_LANG || 'fr',
  country: process.env.MELBET_COUNTRY || '1',
  partner: process.env.MELBET_PARTNER || '151',
  mode: '4',
  getEmpty: 'true',
  gr: '70',
};

const ALLOWED_KEYS = new Set([
  'sport', 'sports', 'count', 'skip', 'lng', 'country', 'partner', 'gr',
  'mode', 'getEmpty', 'virtualSports', 'live', 'tf', 'tz', 'champs',
  'games', 'id', 'antiCache', 'kind',
]);

const HEADERS = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'fr-FR,fr;q=0.9,en;q=0.8',
  Referer: 'https://melbet.com/',
};

const CACHE_TTL = Number(process.env.MELBET_CACHE_TTL ?? 5000);
const cache = new Map();

function cleanQuery(query) {
  const out = new URLSearchParams();
  for (const [k, v] of Object.entries(query)) {
    if (k === 'kind') continue; // sélecteur interne, pas un paramètre upstream
    if (!ALLOWED_KEYS.has(k) || v === undefined || v === null || v === '') continue;
    out.set(k, String(v));
  }
  for (const [k, v] of Object.entries(MELBET_DEFAULT_PARAMS)) {
    if (!out.has(k)) out.set(k, v);
  }
  return out;
}

export function resolveKind(kind) {
  const path = MELBET_PATHS[kind];
  if (!path) {
    throw Object.assign(new Error(`kind inconnu: ${kind}`), { status: 400 });
  }
  return path;
}

/**
 * @returns {Promise<{status:number, data:any, host:string}>}
 */
export async function fetchMelbet(kind, query = {}, { timeout = 9000 } = {}) {
  const path = resolveKind(kind);
  const search = cleanQuery(query).toString();
  const cacheKey = `${path}?${search}`;

  const hit = cache.get(cacheKey);
  if (hit && Date.now() - hit.at < CACHE_TTL) {
    return { status: 200, data: hit.data, host: hit.host, cached: true };
  }

  const errors = [];
  for (const host of MELBET_HOSTS) {
    const url = `${host}${path}?${search}`;
    const ac = new AbortController();
    const timer = setTimeout(() => ac.abort(), timeout);
    try {
      const res = await fetch(url, {
        headers: { ...HEADERS, Origin: host },
        signal: ac.signal,
        redirect: 'follow',
      });
      const text = await res.text();
      if (!res.ok) throw new Error(`HTTP ${res.status} sur ${host}`);
      let data;
      try { data = JSON.parse(text); } catch { throw new Error(`réponse non JSON sur ${host} (${res.headers.get('content-type') || '?'})`); }
      if (data?.Success === false) throw new Error(`Upstream refuse sur ${host}`);

      cache.set(cacheKey, { at: Date.now(), data, host });
      return { status: 200, data, host };
    } catch (err) {
      errors.push(String(err?.message || err));
    } finally {
      clearTimeout(timer);
    }
  }

  throw Object.assign(new Error(errors.join(' | ') || 'Aucun hôte disponible'), { status: 502 });
}
