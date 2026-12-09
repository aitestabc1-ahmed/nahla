const V = 'nahla-v16';
/* Pictures and voice clips live in their own cache so an ordinary app update
   does not throw away a library the child already downloaded.
   Bump MEDIA only when the pictures or the audio files themselves change. */
const MEDIA = 'nahla-media-2';
const SHELL = [
    './',
    './index.html',
    './bundle.js',
    './style.css',
    './tokens.css',
    './manifest.webmanifest',
    './icon-192.png',
    './icon-512.png',
    './icon-maskable-512.png',
];

self.addEventListener('install', (e) => {
    e.waitUntil(
        caches
            .open(V)
            .then((c) => c.addAll(SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches
            .keys()
            .then((keys) =>
                Promise.all(
                    keys
                        .filter((k) => k !== V && k !== MEDIA)
                        .filter((k) => k.indexOf('nahla-v') === 0 || k.indexOf('nahla-media-') === 0)
                        .map((k) => caches.delete(k))
                )
            )
            .then(() => self.clients.claim())
    );
});

self.addEventListener('fetch', (e) => {
    const req = e.request;
    if (req.method !== 'GET') return;
    const url = new URL(req.url);
    if (url.origin !== self.location.origin) return;

    /* a launch from the home-screen icon is a navigation: it must never end on
       a blank page or an error, so it falls back to the cached shell */
    if (req.mode === 'navigate') {
        e.respondWith(
            (async () => {
                const c = await caches.open(V);
                try {
                    const ctrl = new AbortController();
                    const timer = setTimeout(() => ctrl.abort(), 4000);
                    const r = await fetch(req, { signal: ctrl.signal });
                    clearTimeout(timer);
                    if (r && r.ok) {
                        c.put('./index.html', r.clone());
                        return r;
                    }
                } catch (err) {
                    /* offline or slow: use the shell below */
                }
                const hit = (await c.match('./index.html')) || (await c.match('./'));
                if (hit) return hit;
                return new Response(
                    '<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><title>نحلة</title><body style="font-family:sans-serif;padding:32px;text-align:center"><h2>افتح النت مرة واحدة</h2><p>التطبيق محتاج يتنزّل مرة واحدة وبعدها يشتغل من غير نت.</p></body></html>',
                    { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
                );
            })()
        );
        return;
    }

    const isMedia = url.pathname.indexOf('/audio/') >= 0 || url.pathname.indexOf('/assets/') >= 0;

    if (isMedia) {
        e.respondWith(
            caches.open(MEDIA).then(async (c) => {
                const hit = await c.match(req);
                const net = fetch(req)
                    .then((r) => {
                        if (r && r.ok) c.put(req, r.clone());
                        return r;
                    })
                    .catch(() => null);
                return hit || net || new Response('', { status: 504 });
            })
        );
        return;
    }

    e.respondWith(
        (async () => {
            try {
                const r = await fetch(req, { cache: 'no-store' });
                if (r && r.ok) {
                    const c = await caches.open(V);
                    c.put(req, r.clone());
                }
                return r;
            } catch (err) {
                const c = await caches.open(V);
                const hit = (await c.match(req)) || (await c.match('./index.html'));
                return hit || new Response('', { status: 504 });
            }
        })()
    );
});
