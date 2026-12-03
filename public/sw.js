/* מעבדת גיבורי-העל – service worker (installable app + offline screen).
 * Careful by design:
 *  - pages: always the network first, so a new deploy shows up right away; offline → a friendly Hebrew screen;
 *  - /assets/* (hashed build files, never change) and /icons/*: from the cache, filled on first use;
 *  - everything else (the AI server /api, sign-in, Supabase, Google, fonts) is never touched.
 */
const CACHE = 'lab-static-v1';
const MAX_ENTRIES = 80;

const OFFLINE_PAGE = `<!doctype html>
<html lang="he" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>מעבדת גיבורי-העל</title>
<style>body{margin:0;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;
background:#0b1026;color:#fff;font-family:Rubik,Arial,sans-serif;text-align:center;padding:24px;box-sizing:border-box}
h1{font-size:28px;margin:0}p{font-size:20px;margin:0;color:#a5f3fc}
button{font:inherit;font-size:22px;font-weight:800;min-height:56px;padding:0 28px;border:0;border-radius:20px;background:#22d3ee;color:#0b1026;cursor:pointer}</style>
</head><body><div style="font-size:72px" aria-hidden="true">📡🦸</div><h1>אין אינטרנט כרגע</h1>
<p>המעבדה צריכה אינטרנט כדי לצייר גיבורים.</p><button onclick="location.reload()">🔄 לנסות שוב</button></body></html>`;

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      for (const key of await caches.keys()) if (key !== CACHE) await caches.delete(key);
      await self.clients.claim();
    })(),
  );
});

async function trim(cache) {
  const keys = await cache.keys();
  for (const key of keys.slice(0, Math.max(0, keys.length - MAX_ENTRIES))) await cache.delete(key);
}

async function fromCache(request) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(request);
  if (hit) return hit;
  const res = await fetch(request);
  if (res.ok && res.type === 'basic') {
    await cache.put(request, res.clone());
    await trim(cache);
  }
  return res;
}

async function page(request) {
  try {
    return await fetch(request);
  } catch {
    return new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
  }
}

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (request.mode === 'navigate') event.respondWith(page(request));
  else if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/icons/')) event.respondWith(fromCache(request));
});
