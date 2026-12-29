// Test ng pagpili ng wika: English ang default, at puwedeng palitan ng customer, technician at admin.
// Patakbuhin: node tests/lang.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
// Mga salitang Tagalog na hindi dapat makita kapag English ang napili
const TL = /\b(ang|mga|nga|ng|sa|kay|hindi|walang|wala|mo|ako|iyo|kung|para|lahat|bago|naka|piliin|ilagay|magkano|trabaho|presyo|serbisyo|tingnan|buksan|ngayon|pumili|kasama)\b/i;
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const errs = [], left = new Set();
  const open = async (viewport, extra = {}) => {
    const ctx = await b.newContext({ viewport, deviceScaleFactor: 2, timezoneId: "Asia/Manila", acceptDownloads: true, ...extra }), p = await ctx.newPage();
    p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) }); p.on("dialog", d => { p.said = d.message(); d.accept() });
    await ctx.addInitScript(() => { window.__LANG_DEFAULT = 1; localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now()) });
    await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
    await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
    await p.goto(url); await p.waitForTimeout(400); return p;
  };
  const seed = p => p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista"), P("boss", "admin", "Admin"), P("lamig", "company", "Juan Dela Cruz"));
    __DB.companies.push({ id: "lamig", name: "Lamig Aircon Services", reg_no: "DTI 123", addr: "Quezon City", status: "aprubado", note: "", created_at: T, logo: null, socials: {}, permits: [], join_code: "abcd1234", join_open: true, rates: {} });
    ["maria", "jun", "boss", "lamig"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1500 });
    const c0 = CAT.find(c => c.k == "Aircon cleaning"), s0 = c0.g[0][1][1], d = new Date(Date.now() - 864e5).toISOString();
    const B = (id, status, x) => ({ id, code: "CF-0" + id, customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: " + s0[0], items: { cart: [{ c: "Aircon cleaning", n: s0[0], q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status, amount: s0[1] + 49, fee: 49, created_at: d, updated_at: d, ...x });
    __DB.bookings.push(B(900, "Natapos", { done_at: d, final_amt: s0[1] + 49, review: "Mabilis at malinis ang gawa", rating: 5 }), B(901, "Tinanggap", {}));
    __DB.conversations.push({ id: 7, customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", created_at: T, updated_at: T });
    __DB.messages.push({ id: 1, conv_id: 7, sender: "customer", body: "Pumili ng technician", created_at: T });
  });
  const login = async (p, who) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const shot = async (p, n) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }) };
  const body = p => p.innerText("body"), lang = p => p.evaluate(() => CFLang.get());
  // Nakikitang text na mukhang Tagalog pa (hindi kasama ang isinulat ng tao)
  const scan = async (p, where) => (await p.evaluate(() => { const o = [], w = document.createTreeWalker(document.body, 4); while (w.nextNode()) { const n = w.currentNode, e = n.parentElement; if (!e.closest("script,style,[translate=no],.b,.tbio") && e.getClientRects().length && n.data.trim()) o.push(n.data.trim()) } return o })).filter(s => TL.test(s.replace(/para sa'yo/, ""))).forEach(s => left.add(where + ": " + s));
  const tabs = p => p.evaluate(() => tabList().map(t => t[0]));

  const p = await open({ width: 390, height: 844 });
  ok(await lang(p) == "en" && await p.getAttribute("html", "lang") == "en", "English is the default");
  ok(await p.isVisible("#langw") && (await p.$$eval("#langs option", o => o.map(x => x.textContent))).join() == "English,Tagalog", "language picker shows on the login page");
  await scan(p, "login"); await shot(p, "phone-login-en");
  const en = await body(p); await p.selectOption("#langs", "tl"); await p.waitForTimeout(100);
  ok((await body(p)) != en && await p.getAttribute("html", "lang") == "fil", "switches to Tagalog without reloading"); await shot(p, "phone-login-tl");
  await p.selectOption("#langs", "en"); await p.waitForTimeout(100);
  ok(await body(p) == en, "switching back gives the same English page");

  await seed(p);
  for (const [who, role] of [["maria", "customer"], ["jun", "tech"], ["boss", "admin"]]) {
    await login(p, who);
    ok(await p.isVisible("#langw"), role + ": picker is on the dashboard");
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), role + ": header fits on a phone");
    await shot(p, `phone-${role}-en`);
    for (const t of await tabs(p)) { await p.evaluate(t => { TAB = t; show() }, t); await p.waitForTimeout(250); await scan(p, role + "/" + t) }
    await p.evaluate(() => { TAB = tabList()[0][0]; show() }); await p.waitForTimeout(250);
    const e = await body(p); await p.selectOption("#langs", "tl"); await p.waitForTimeout(150);
    ok(TL.test(await body(p)) && (await body(p)) != e, role + ": can choose Tagalog"); await shot(p, `phone-${role}-tl`);
    ok(await p.evaluate(() => window.__upd.pop().data.lang) == "tl", role + ": choice is saved in the account");
    await p.selectOption("#langs", "en"); await p.waitForTimeout(150);
  }
  await login(p, "lamig"); ok(await p.isVisible("#langw"), "company: picker is on the dashboard"); await shot(p, "phone-company-en");
  for (const t of await tabs(p)) { await p.evaluate(t => { TAB = t; show() }, t); await p.waitForTimeout(250); await scan(p, "company/" + t) }
  // Text na isinulat ng tao: hindi isinasalin
  await login(p, "maria"); await p.evaluate(() => { TAB = tabList().find(t => /mens|chat|msg/i.test(t[0] + t[1]))[0]; show() }); await p.waitForTimeout(300);
  if (await p.$("[data-cv]")) { await p.click("[data-cv]"); await p.waitForTimeout(300) }
  ok((await body(p)).includes("Pumili ng technician"), "chat messages are not translated"); await shot(p, "phone-chat-en");
  // Pinili bago mag-login
  await p.click("#lo"); await p.waitForTimeout(250); await p.selectOption("#langs", "tl"); await p.evaluate(() => { window.__upd = [] }); await login(p, "maria");
  ok(await lang(p) == "tl" && await p.evaluate(() => __upd.some(u => u.data && u.data.lang == "tl")), "language chosen before login is kept and saved");
  // Wika ng account sa bagong phone
  await p.evaluate(() => { CFLang.set("en"); langSync({ user_metadata: { lang: "tl" } }) });
  ok(await lang(p) == "tl", "account language is used on another device");
  await p.reload(); await p.waitForTimeout(400); ok(await lang(p) == "tl", "choice stays after reload");
  // <option> na walang value: Tagalog pa rin ang value na nase-save
  const v = await p.evaluate(async () => { CFLang.set("en"); const s = document.createElement("select"); s.innerHTML = "<option>Lahat ng city</option>"; document.body.append(s); await new Promise(r => setTimeout(r, 30)); return [s.value, s.options[0].text] });
  ok(v[0] == "Lahat ng city" && v[1] == "All cities", "option values stay the same in every language");

  const w = await open({ width: 1366, height: 800 }); await shot(w, "desktop-login-en"); await seed(w);
  for (const [who, role] of [["maria", "customer"], ["jun", "tech"], ["boss", "admin"]]) { await login(w, who); await shot(w, `desktop-${role}-en`) }

  ok(!left.size, "no Tagalog left on the English dashboards" + (left.size ? ": " + [...left].slice(0, 5).join(" | ") : ""));
  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("LANG OK");
})().catch(e => { console.error(e); process.exit(1) });
