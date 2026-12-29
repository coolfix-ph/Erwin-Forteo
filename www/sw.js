// CoolFix service worker.
// - Hindi ginagalaw ang request sa ibang domain (Supabase, PayMongo, Google Maps, map tiles): diretso sa internet.
// - Pahina (index.html): laging kinukuha muna sa internet para laging bago ang app; cache lang kapag offline.
// - app.js/config.js na may ?v=: naka-cache ayon sa version, kaya bagong file agad kapag pinalitan ang ?v=.
// - Iba pang file (vendor, img): ipinapakita ang naka-cache, tapos ina-update sa likod.
// - Push notification (017): ipinapakita ang abiso kahit sarado ang app; pagpindot, bubuksan ang booking o chat.
// Wika ng notification: ang napiling wika ay iniiwan ng i18n.js sa cache na "cf-lang" (English kapag wala).
try { importScripts("lang/en.js?v=20261229-fold", "i18n.js?v=20261229-fold") } catch (e) { }
const useLang = async () => { try { const r = await (await caches.open("cf-lang")).match("lang"); self.setCFLang(r ? await r.text() : "en") } catch (e) { } };
const tr = s => { try { return self.T(s) } catch (e) { return s } };
const CACHE = "coolfix-v1";
const SHELL = ["./", "manifest.webmanifest", "img/logo.png", "img/favicon.png", "img/icons/icon-192.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).catch(() => { }));
  self.skipWaiting();
});

self.addEventListener("activate", e => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE && k !== "cf-lang") await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  if (url.pathname.endsWith("/sw.js")) return;

  if (req.mode === "navigate") {
    e.respondWith((async () => {
      try {
        const res = await fetch(req, { cache: "no-store" });
        if (res.ok && url.pathname.match(/\/(index\.html)?$/)) (await caches.open(CACHE)).put("./", res.clone());
        return res;
      } catch (err) {
        return (await caches.match(req, { ignoreSearch: true })) || (await caches.match("./")) ||
          new Response("<meta charset=utf-8><p style='font:16px system-ui;padding:24px'>Walang internet. Subukan ulit kapag may koneksyon na.</p>", { headers: { "content-type": "text/html; charset=utf-8" } });
      }
    })());
    return;
  }

  if (url.searchParams.has("v")) {
    e.respondWith(caches.open(CACHE).then(async c => {
      const hit = await c.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) {
        // burahin ang lumang version ng parehong file
        for (const k of await c.keys()) { const u = new URL(k.url); if (u.pathname === url.pathname && u.search !== url.search) c.delete(k) }
        c.put(req, res.clone());
      }
      return res;
    }));
    return;
  }

  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req);
    const net = fetch(req).then(res => { if (res.ok && res.type === "basic") c.put(req, res.clone()); return res }).catch(() => hit);
    if (hit) { e.waitUntil(net); return hit }
    return net;
  }));
});

self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {} } catch (x) { d = { t: "CoolFix", b: e.data ? e.data.text() : "" } }
  const chat = /^Mensahe mula kay /.test(d.t || ""); // laman ng chat: hindi isinasalin
  e.waitUntil(useLang().then(() => self.registration.showNotification(tr(d.t || "CoolFix"), {
    body: chat && !/^📎 May ipinadalang file$/.test(d.b || "") ? d.b || "" : tr(d.b || ""), icon: "img/icons/icon-192.png", tag: d.g || undefined, renotify: !!d.g,
    data: { u: d.u || "./" }, vibrate: [200, 100, 200]
  })));
});

self.addEventListener("notificationclick", e => {
  e.notification.close();
  const u = new URL((e.notification.data && e.notification.data.u) || "./", self.registration.scope).href;
  e.waitUntil((async () => {
    const cs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of cs) if (c.url.startsWith(self.registration.scope) && "focus" in c) { await c.focus(); c.postMessage({ cf: "open", u }); return }
    await self.clients.openWindow(u);
  })());
});
