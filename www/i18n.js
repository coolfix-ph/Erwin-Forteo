// Wika ng app. Tagalog ang nakasulat sa app.js; isinasalin ito rito bago makita sa screen.
// English ang default. Pinipili ng bawat user sa itaas ng page (customer, technician, company, admin).
//
// Magdagdag ng bagong wika (hal. Bisaya):
//   1. Kopyahin ang lang/en.js bilang lang/ceb.js, palitan ang "en" ng "ceb" sa unang linya, at isalin ang kanang bahagi.
//   2. Idagdag ang ["ceb", "CEB", "Bisaya"] sa LANGS sa ibaba, at ang <script src="lang/ceb.js"> sa index.html.
// Bagong text sa app.js: isulat sa Tagalog gaya ng dati, tapos idagdag ang English nito sa lang/en.js.
//   {0}, {1}… = nagbabagong bahagi (pangalan, presyo). {~0} = "s" kapag hindi 1 ang {0}.
// Hindi isinasalin ang laman ng chat, review, report at iba pang isinulat ng tao (tingnan ang SKIP).
(function (W) {
  const LANGS = [["en", "EN", "English"], ["tl", "TL", "Tagalog"]], DEF = "en", BASE = "tl", KEY = "cf_lang", D = W.document;
  const DICT = W.CF_DICT = W.CF_DICT || {};
  const known = l => LANGS.some(x => x[0] === l);
  let lang = DEF;
  try { const s = W.localStorage && localStorage.getItem(KEY); if (known(s)) lang = s } catch (e) { }

  // ---------- Pagsasalin ng isang text ----------
  const packs = {};
  const rx = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const squash = s => s.replace(/\s+/g, " ").trim();
  function pack(l) {
    if (packs[l]) return packs[l];
    const ex = new Map(), pats = [], src = DICT[l];
    if (!src) return null;
    const add = (k, v, over) => {
      if (!/\{\d\}/.test(k)) { if (over || !ex.has(k)) ex.set(k, v); return }
      const lits = k.split(/\{\d\}/), ids = [...k.matchAll(/\{(\d)\}/g)].map(m => m[1]);
      const n = lits.join("").replace(/[^A-Za-zÀ-ÿ]/g, "").length; if (!n) return;
      pats.push({ n, lits: lits.map(x => x.trim()).filter(Boolean), ids, v, re: new RegExp("^" + lits.map((x, i) => rx(x) + (i < ids.length ? (lits[i + 1] === "" && i + 1 < ids.length ? "([\\s\\S]*)" : "([\\s\\S]*?)") : "")).join("") + "$") });
    };
    for (const k in src) add(squash(k), src[k], true);
    // Ang {0} sa gilid ay madalas icon o ibang tag, kaya hiwalay na text ang natitira: isinasalin din iyon.
    for (const k in src) {
      let a = squash(k), b = src[k], m;
      const cut = (re, side) => { m = a.match(re); if (!m) return; const x = side ? a.slice(0, -m[0].length) : a.slice(m[0].length), h = m[1], bb = b.trim(); if ((side ? bb.endsWith(h) : bb.startsWith(h)) && !b.includes("{~" + h[1])) { a = x.trim(); b = (side ? bb.slice(0, -h.length) : bb.slice(h.length)).trim(); if (a.replace(/[^A-Za-z]/g, "").length > 5) add(a, b) } };
      cut(/^(\{\d\})\s*/, 0); cut(/\s*(\{\d\})$/, 1);
    }
    pats.sort((a, b) => b.n - a.n);
    return packs[l] = { ex, pats, memo: new Map(), rules: src.__rules || [] };
  }
  // Isalin ang bawat bahagi ng text na pinagdugtong ng q; null kapag walang naisalin
  function split(P, s, q, deep, exact) {
    if (!s.includes(q)) return null;
    let hit = false; const L = s.split(q).map(x => { const c = x.trim(), y = exact ? P.ex.get(c) ?? null : core(P, c, deep + 1); if (y == null || y === c) return x; hit = true; return x.replace(c, () => y) });
    return hit ? L.join(q) : null;
  }
  // Mga pattern na may {0}. Ang maiikli (kaunti ang letra) ay sinusubukan lang kapag wala nang ibang tugma.
  // sure: tanggapin lang kung numero o kilalang text ang laman ng {0}
  function pattern(P, s, min, max, deep, sure) {
    for (const p of P.pats) {
      if (p.n >= max || s.length < p.n) continue; if (p.n < min) break;
      let at = 0, ok = true; for (const l of p.lits) { const i = s.indexOf(l, at); if (i < 0) { ok = false; break } at = i + l.length }
      if (!ok) continue;
      const m = s.match(p.re); if (!m) continue;
      const g = {}; p.ids.forEach((id, i) => { g[id] = m[i + 1] });
      if (sure && !Object.values(g).every(x => P.ex.has(x) || /^[₱\d.,%/ ]+$/.test(x))) continue;
      return p.v.replace(/\{(~?)(\d)\}/g, (_, q, id) => { const x = g[id] ?? ""; return q ? (x.trim() === "1" ? "" : "s") : hole(P, x, deep + 1) });
    }
    return null;
  }
  // Laman ng {0}: "si Jun" → "Jun"; ang nasa loob ng “ ” ay isinulat ng tao kaya hindi ginagalaw
  function hole(P, x, deep) { const c = x.trim(); if (/^[:\s]*“/.test(c)) return x; const r = P.ex.has(c) ? null : c.match(/^(?:si|kay|ang) ([A-Z0-9][\s\S]*)$/); return r ? r[1] : part(P, x, deep) }
  function core(P, s, deep) {
    let r = P.ex.get(s); if (r !== undefined) return r;
    if (deep > 6 || s.length > 2500) return null;
    for (const [re, to] of P.rules) if (re.test(s)) { const b = s.replace(re, to); return core(P, b, deep + 1) ?? b }
    if ((r = pattern(P, s, 1, 1e9, deep, true) ?? pattern(P, s, 12, 1e9, deep)) != null) return r;
    if (/[.!?] \p{Extended_Pictographic}/u.test(s)) { let hit = false; const L = s.split(/(?<=[.!?]) (?=\p{Extended_Pictographic})/u).map(x => { const y = core(P, x, deep + 1); if (y == null) return x; hit = true; return y }); if (hit) return L.join(" ") } // mga paalala na may icon
    for (const q of [" · ", "; ", " + "]) if ((r = split(P, s, q, deep)) != null) return r;
    let m = s.match(/^(.*\S) \(([^()]+)\)$/); // "Walang top up (3)"
    if (m) { const a = core(P, m[1], deep + 1), b = core(P, m[2], deep + 1); if (a != null || b != null) return (a ?? m[1]) + " (" + (b ?? m[2]) + ")" }
    if (deep < 2 && (r = pattern(P, s, 1, 12, deep)) != null) return r;
    // Alisin ang bantas o icon sa gilid at subukan ulit
    if ((m = s.match(/^([^A-Za-zÀ-ÿ0-9₱{]+)([\s\S]+)$/)) && (r = core(P, m[2], deep + 1)) != null) return m[1] + r;
    if ((m = s.match(/^([\s\S]*?[A-Za-zÀ-ÿ0-9)])((?: ×\d+)?[\s.:,;!?…→·]*)$/)) && m[2] && (r = core(P, m[1], deep + 1)) != null) return r + m[2];
    for (const q of [": ", " → ", " – "]) if ((r = split(P, s, q, deep)) != null) return r;
    if (/[.!?] \S/.test(s)) { let hit = false; const L = s.split(/(?<=[.!?]) (?=\S)/).map(x => { const y = core(P, x, deep + 3); if (y == null) return x; hit = true; return y }); if (hit) return L.join(" ") } // magkakasunod na pangungusap
    return split(P, s, ", ", deep, true);
  }
  const tr = (P, s, deep) => core(P, s, deep || 0);
  function part(P, s, deep) { const c = squash(s); if (!/[A-Za-z]{2}/.test(c)) return s; const r = tr(P, c, deep); return r == null ? s : s.match(/^\s*/)[0] + r + s.match(/\s*$/)[0] }
  function T(s, l) {
    if (typeof s !== "string" || !/[A-Za-z]{2}/.test(s)) return s;
    l = l || lang; if (l === BASE) return s;
    const P = pack(l); if (!P) return s;
    let r = P.memo.get(s);
    if (r === undefined) { r = part(P, s, 0); if (P.memo.size > 6000) P.memo.clear(); P.memo.set(s, r) }
    return r;
  }
  // Eksaktong tugma lang (para sa mga cell ng Excel, kung saan may mga pangalan at isinulat ng tao)
  T.exact = s => { if (typeof s !== "string" || lang === BASE) return s; const P = pack(lang), r = P && P.ex.get(squash(s)); return r === undefined ? s : r };
  W.T = T;
  if (!D) { W.setCFLang = l => { if (known(l)) lang = l }; return } // service worker (sw.js): T lang ang kailangan

  // ---------- Pagsasalin ng page ----------
  const ATTR = ["placeholder", "title", "aria-label", "alt", "label"];
  const SKIP = "script,style,textarea,[translate=no],.notranslate,.b.me,.b.them,.tbio,.srt,.pinm.raw,#who,.leaflet-control-attribution";
  const seen = new WeakMap(), seenA = new WeakMap();
  function text(n) {
    const r = seen.get(n), v = n.data; if (r && r.out === v && r.l === lang) return;
    const src = r && r.out === v ? r.src : v;
    if (!/[A-Za-z]{2}/.test(src)) return;
    const out = T(src); seen.set(n, { src, out, l: lang }); if (out !== v) n.data = out;
  }
  function attr(el, a) {
    const v = el.getAttribute(a); if (!v) return;
    let m = seenA.get(el); if (!m) seenA.set(el, m = {});
    const r = m[a]; if (r && r.out === v && r.l === lang) return;
    const src = r && r.out === v ? r.src : v, out = T(src); m[a] = { src, out, l: lang }; if (out !== v) el.setAttribute(a, out);
  }
  function walk(root) {
    if (root.nodeType === 3) { const p = root.parentElement; if (p && !p.closest(SKIP)) { keep(p); text(root) } return }
    if (root.nodeType !== 1) return;
    const skip = root.closest(SKIP); if (skip && !(skip === root && root.tagName === "TEXTAREA")) return;
    const w = D.createTreeWalker(root, 5, { acceptNode: n => n.nodeType === 1 && n !== root && n.tagName !== "TEXTAREA" && n.matches(SKIP) ? 2 : 1 });
    for (let n = root; n; n = w.nextNode()) {
      if (n.nodeType === 3) { if (n.parentNode.tagName !== "TEXTAREA") text(n) }
      else { keep(n); for (const a of ATTR) if (n.hasAttribute(a)) attr(n, a) }
    }
  }
  // <option> na walang value: ang text ang value, kaya itago muna ang orihinal bago isalin
  function keep(el) { if (el.tagName === "OPTION" && !el.hasAttribute("value")) { const s = el.textContent; el.setAttribute("value", squash(s)) } }
  const mo = new MutationObserver(L => {
    for (const m of L) {
      if (m.type === "childList") m.addedNodes.forEach(walk);
      else if (m.type === "characterData") walk(m.target);
      else if (!m.target.closest(SKIP) || m.target.tagName === "TEXTAREA") attr(m.target, m.attributeName);
    }
  });
  mo.observe(D.documentElement, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ATTR });
  for (const f of ["alert", "confirm", "prompt"]) { const o = W[f].bind(W); W[f] = (m, ...a) => o(T(m), ...a) }

  // ---------- Pagpili ng wika ----------
  function share() { try { if (W.caches) caches.open("cf-lang").then(c => c.put("lang", new Response(lang))).catch(() => { }) } catch (e) { } } // para sa notification (sw.js)
  function apply() {
    D.documentElement.lang = lang === "tl" ? "fil" : lang;
    if (D.body) walk(D.documentElement);
    const s = D.getElementById("langs"), t = D.getElementById("langc"); if (s) s.value = lang; if (t) t.textContent = LANGS.find(x => x[0] === lang)[1];
    share();
  }
  const cbs = [];
  W.CFLang = {
    get: () => lang, list: LANGS, known,
    // user = pinili mismo ng tao (ise-save din ng app.js sa account niya)
    set(l, user) { if (!known(l)) return; const ch = l !== lang; lang = l; try { localStorage.setItem(KEY, l) } catch (e) { } if (ch) apply(); if (user) cbs.forEach(f => f(l)) },
    onPick: f => cbs.push(f)
  };
  function picker() {
    const w = D.getElementById("langw"); if (!w) return;
    w.innerHTML = '<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg><b id="langc"></b><select id="langs" aria-label="Language / Wika"></select>';
    const s = D.getElementById("langs"); LANGS.forEach(([k, , n]) => s.add(new Option(n, k)));
    s.onchange = () => W.CFLang.set(s.value, true);
  }
  picker(); apply();
})(self);
