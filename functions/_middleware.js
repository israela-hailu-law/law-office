// משלב את התוכן מאזור הניהול בתוך עמודי האתר, לפני שהם נשלחים לגולש.
// אם מאגר התוכן לא זמין: התוכן האחרון שנשמר, ואם אין כזה, התוכן הקבוע שבקבצים.
import { applyContent } from '../js/cms-render.js';
import { CMS_URL, CMS_KEY } from '../js/cms-config.js';
const FRESH = 30, KEEP = 60 * 60 * 24 * 7;

async function content(ctx, url, key) {
  const cache = globalThis.caches?.default, k = new Request('https://cms.internal/items-v1');
  let old = null;
  try { const hit = await cache?.match(k); if (hit) old = await hit.json(); } catch {}
  if (old && Date.now() - old.at < FRESH * 1000) return old.items;
  try {
    const r = await fetch(`${url}/rest/v1/items?select=kind,sort,live&status=eq.published&order=sort`, { headers: { apikey: key }, signal: AbortSignal.timeout(4000) });
    if (!r.ok) throw new Error('cms ' + r.status);
    const items = await r.json();
    if (cache) ctx.waitUntil(cache.put(k, new Response(JSON.stringify({ at: Date.now(), items }), { headers: { 'cache-control': `public, max-age=${KEEP}` } })));
    return items;
  } catch (e) { console.error(e.message); return old?.items ?? null; }
}
export async function onRequest(ctx) {
  const url = ctx.env.CMS_URL || CMS_URL, key = ctx.env.CMS_KEY || CMS_KEY;
  if (ctx.request.method !== 'GET' || !url) return ctx.next();
  const req = new Request(ctx.request); req.headers.delete('if-none-match'); req.headers.delete('if-modified-since');
  const [res, items] = await Promise.all([ctx.next(req), content(ctx, url, key)]);
  if (!items || res.status !== 200 || !(res.headers.get('content-type') || '').includes('text/html')) return res;
  const h = new Headers(res.headers); h.delete('etag'); h.delete('content-length'); h.set('cache-control', 'no-cache');
  return new Response(applyContent(await res.text(), items), { status: 200, headers: h });
}
