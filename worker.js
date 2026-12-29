/**
 * MarketMaster market data and symbol-search proxy for Alpaca.
 * Keep APCA_API_KEY_ID and APCA_API_SECRET_KEY in Worker secrets only.
 */
const catalogCache = new Map();
const cors = (request, env) => {
  const origin = request.headers.get('Origin') || '';
  const configured = (env.ALLOWED_ORIGIN || '').trim();
  const local = ['http://localhost:8000','http://127.0.0.1:8000','http://localhost:8765','http://127.0.0.1:8765'];
  const allowed = configured ? origin === configured : local.includes(origin) || origin.endsWith('.github.io') || origin === '';
  return {
    'Access-Control-Allow-Origin': allowed ? (origin || '*') : 'null',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Vary': 'Origin',
  };
};
const json = (body, status, headers) => new Response(JSON.stringify(body), {
  status,
  headers: { ...headers, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
});
const timeframes = {
  '1m': { value: '1Min', days: 1 }, '5m': { value: '5Min', days: 5 },
  '15m': { value: '15Min', days: 15 }, '1h': { value: '1Hour', days: 45 },
  '4h': { value: '4Hour', days: 120 }, '1D': { value: '1Day', days: 540 },
  '1W': { value: '1Week', days: 1825 },
};
const authHeaders = env => ({
  'APCA-API-KEY-ID': env.APCA_API_KEY_ID,
  'APCA-API-SECRET-KEY': env.APCA_API_SECRET_KEY,
  'Accept': 'application/json',
});
async function getAssetCatalog(assetClass, env) {
  const cached = catalogCache.get(assetClass);
  if (cached && cached.expires > Date.now()) return cached.assets;
  const url = new URL('https://paper-api.alpaca.markets/v2/assets');
  url.searchParams.set('status', 'active');
  url.searchParams.set('asset_class', assetClass);
  const response = await fetch(url, { headers: authHeaders(env) });
  const payload = await response.json();
  if (!response.ok || !Array.isArray(payload)) throw new Error(payload.message || 'Could not load the symbol directory.');
  const assets = payload.filter(a => a.status === 'active').map(a => ({
    symbol: a.symbol, name: a.name || a.symbol, type: assetClass === 'crypto' ? 'crypto' : 'stock',
    exchange: a.exchange || '', tradable: Boolean(a.tradable),
  }));
  catalogCache.set(assetClass, { assets, expires: Date.now() + 300000 });
  return assets;
}
export default {
  async fetch(request, env) {
    const headers = cors(request, env);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'GET') return json({ error: 'Use GET for market data.' }, 405, headers);
    if (!env.APCA_API_KEY_ID || !env.APCA_API_SECRET_KEY) return json({ error: 'Market data is not configured on the Worker.' }, 503, headers);
    const url = new URL(request.url);
    if (!['/api/search', '/api/quote', '/api/bars'].includes(url.pathname)) return json({ error: 'Route not found.' }, 404, headers);
    if (url.pathname === '/api/search') {
      const query = (url.searchParams.get('query') || '').trim().toLowerCase();
      const type = url.searchParams.get('type') || 'all';
      if (query.length < 1) return json({ results: [] }, 200, headers);
      if (!['all', 'stock', 'crypto'].includes(type)) return json({ error: 'Choose stocks, crypto, or all markets.' }, 400, headers);
      try {
        const classes = type === 'all' ? ['us_equity', 'crypto'] : [type === 'crypto' ? 'crypto' : 'us_equity'];
        const catalogs = await Promise.all(classes.map(c => getAssetCatalog(c, env)));
        const results = catalogs.flat().map(a => ({ ...a, rank: a.symbol.toLowerCase() === query ? 0 : a.symbol.toLowerCase().startsWith(query) ? 1 : a.name.toLowerCase().startsWith(query) ? 2 : 3 }))
          .filter(a => a.rank < 3 || a.symbol.toLowerCase().includes(query) || a.name.toLowerCase().includes(query))
          .sort((a, b) => a.rank - b.rank || a.symbol.localeCompare(b.symbol)).slice(0, 24)
          .map(({ rank, ...a }) => a);
        return json({ results }, 200, headers);
      } catch (error) { return json({ error: error.message || 'Symbol search failed.' }, 502, headers); }
    }
    const symbol = (url.searchParams.get('symbol') || '').toUpperCase();
    const isCrypto = symbol.includes('/');
    const valid = isCrypto ? /^[A-Z0-9]{2,15}\/[A-Z0-9]{2,15}$/.test(symbol) : /^[A-Z][A-Z0-9.]{0,9}$/.test(symbol);
    if (!valid) return json({ error: 'Enter a valid stock ticker or crypto pair such as BTC/USD.' }, 400, headers);
    const isBars = url.pathname === '/api/bars';
    let alpacaUrl;
    if (isCrypto) {
      alpacaUrl = new URL(`https://data.alpaca.markets/v1beta3/crypto/us/${isBars ? 'bars' : 'latest/quotes'}`);
      alpacaUrl.searchParams.set('symbols', symbol);
      if (isBars) {
        const frame = timeframes[url.searchParams.get('timeframe')] || timeframes['1D'];
        alpacaUrl.searchParams.set('timeframe', frame.value);
        alpacaUrl.searchParams.set('start', new Date(Date.now() - frame.days * 86400000).toISOString());
        alpacaUrl.searchParams.set('end', new Date().toISOString());
        alpacaUrl.searchParams.set('limit', '500');
        alpacaUrl.searchParams.set('sort', 'asc');
      }
    } else {
      alpacaUrl = new URL(`https://data.alpaca.markets/v2/stocks/${encodeURIComponent(symbol)}/${isBars ? 'bars' : 'quotes/latest'}`);
      alpacaUrl.searchParams.set('feed', 'iex');
      if (isBars) {
        const frame = timeframes[url.searchParams.get('timeframe')] || timeframes['1D'];
        alpacaUrl.searchParams.set('timeframe', frame.value);
        alpacaUrl.searchParams.set('start', new Date(Date.now() - frame.days * 86400000).toISOString());
        alpacaUrl.searchParams.set('end', new Date().toISOString());
        alpacaUrl.searchParams.set('limit', '500');
        alpacaUrl.searchParams.set('sort', 'asc');
        alpacaUrl.searchParams.set('adjustment', 'split');
      }
    }
    try {
      const upstream = await fetch(alpacaUrl, { headers: authHeaders(env) });
      const payload = await upstream.json();
      if (!upstream.ok) return json({ error: payload.message || payload.error || `Market data provider returned ${upstream.status}.` }, upstream.status, headers);
      if (!isBars) {
        const rawQuote = isCrypto ? payload.quotes?.[symbol] : payload.quote;
        const q = Array.isArray(rawQuote) ? rawQuote[0] : rawQuote;
        if (!q) return json({ error: `No current quote was returned for ${symbol}.` }, 404, headers);
        const bid = Number(q.bp), ask = Number(q.ap);
        return json({ symbol, assetClass: isCrypto ? 'crypto' : 'stock', price: bid > 0 && ask > 0 ? (bid + ask) / 2 : ask || bid, bid, ask, timestamp: q.t, feed: isCrypto ? 'Alpaca Crypto' : 'IEX real-time' }, 200, headers);
      }
      const sourceBars = isCrypto ? (payload.bars?.[symbol] || []) : (payload.bars || []);
      const bars = sourceBars.map(b => ({ time: Math.floor(new Date(b.t).getTime() / 1000), open: Number(b.o), high: Number(b.h), low: Number(b.l), close: Number(b.c), volume: Number(b.v) }));
      return json({ symbol, assetClass: isCrypto ? 'crypto' : 'stock', timeframe: url.searchParams.get('timeframe') || '1D', bars, feed: isCrypto ? 'Alpaca Crypto' : 'IEX real-time' }, 200, headers);
    } catch {
      return json({ error: 'Could not reach the market data provider.' }, 502, headers);
    }
  },
};
