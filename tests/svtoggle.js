// Test ng 044: on/off ng mga serbisyo mula sa admin (Serbisyo tab).
// Patakbuhin: node tests/svtoggle.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.__said = [];
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak: u => { if (u.text.trim()) window.__said.push(u.text) }, cancel() { }, getVoices: () => [] } });
  });
  await p.clock.install();
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("boss", "admin", "Admin"),
      P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair", "Washing machine", "CCTV", "Internet"] }),
      P("ana", "technician", "Ana Cruz", { services: ["Aircon cleaning", "CCTV"], lat: 14.70, lng: 121.07 }),
      P("rico", "technician", "Rico Santos", { services: ["Aircon cleaning", "Internet"], lat: 14.66, lng: 121.02 }),
      P("ben", "technician", "Ben Dela Paz", { services: ["Aircon cleaning", "CCTV"], lat: 14.45, lng: 121.05 }));
    ["maria", "boss", "jun", "ana", "rico", "ben"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    ["jun", "ana", "rico", "ben"].forEach(t => __DB.wallets.push({ tech_id: t, balance: 1000 }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
    // Huling aircon cleaning ni Maria kay Jun: 4 na buwan na ang nakaraan.
    const old = new Date(Date.now() - 125 * 864e5).toISOString();
    __DB.bookings.push({ id: 900, code: "CF-0900", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Window Non-Inverter 1.0 HP ×2", items: { cart: [{ c: "Aircon cleaning", n: "Window Non-Inverter 1.0 HP", q: 2 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Natapos", amt: 1800, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: 1800, rate: 20, created_at: old, updated_at: old, done_at: old, warranty_of: null, q_status: "wala", rating: 5 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const soonT = () => p.$$eval(".cat.soon", b => b.map(x => x.textContent));
  await login("maria@test.com");
  ok((await soonT()).some(s => /(^|open)TV Technician/.test(s)), "TV Technician starts as Soon to open for the customer");

  await login("boss@test.com");
  await p.click("[data-t=sv]"); await p.waitForTimeout(250);
  const n = await p.$$eval("[data-svt]", b => b.length);
  ok(n == await p.evaluate(() => CAT.length), "admin sees an on/off switch for every service");
  const tv = await p.evaluate(() => CAT.findIndex(c => c.k == "TV repair"));
  ok(await p.getAttribute(`[data-svt="${tv}"]`, "aria-checked") == "false", "TV Technician switch shows OFF");
  await shot("sv-1-admin-off");
  await p.click(`[data-svt="${tv}"]`); await p.waitForTimeout(300);
  ok(await p.getAttribute(`[data-svt="${tv}"]`, "aria-checked") == "true", "TV Technician switch turns ON");
  ok(await p.evaluate(() => !__DB.settings.find(s => s.key == "catalog").value.find(c => c.k == "TV repair").off), "saved right away to the catalog setting (no need to press I-save)");
  ok((await p.textContent("#svte")).includes("Naka-ON na ang TV Technician"), "admin sees a confirmation");
  await shot("sv-2-admin-tv-on");
  const pl = await p.evaluate(() => CAT.findIndex(c => c.k == "Plumber"));
  await p.click(`[data-svt="${pl}"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "catalog").value.find(c => c.k == "Plumber").off === true), "a service can also be turned OFF");

  await login("maria@test.com");
  const soon = await soonT();
  ok(!soon.some(s => /(^|open)TV Technician/.test(s)) && soon.some(s => s.includes("Plumber")), "customer: TV Technician is bookable, Plumber is Soon to open");
  const i = await p.evaluate(() => CAT.findIndex(c => c.k == "TV repair"));
  await pickCat(p, `.cat[data-c="${i}"]`); await p.waitForTimeout(200);
  ok(await p.evaluate(() => cat && cat.k == "TV repair"), "customer can open TV Technician services");
  await shot("sv-3-cust-tv-open");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
