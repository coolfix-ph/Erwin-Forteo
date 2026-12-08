// Test: search box sa Technician at Customers tab ng admin.

// Patakbuhin: node tests/admsearch.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"), P("maria", "customer", "Maria Reyes"));
    ["admin", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  await p.evaluate(() => { const r = __DB.profiles.find(x => x.id == "maria"); __DB.profiles.push({ ...r, id: "jun", role: "technician", name: "Jun Bautista", email: "jun@test.com", services: ["Civil works", "Cellphone repair", "Electrician"], cert_type: "nc2", docs: { vid: { path: "v" }, nc2: { path: "n" } }, doc_status: "aprubado", online: true, lat: 14.681, lng: 121.052 }); __users.push({ id: "jun", email: "jun@test.com", password: "password123" }); __DB.wallets.push({ tech_id: "jun", balance: 1000 }) });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const catIdx = t => p.evaluate(t => CAT.findIndex(c => c.t == t), t);
  await p.evaluate(() => {
    const base = __DB.profiles.find(x => x.id == "jun");
    __DB.profiles.push({ ...base, id: "ana", name: "Ana Cruz", email: "ana.cruz@test.com", phone: "+63 918 555 0001", addr: "Marikina", services: ["Aircon cleaning"], doc_status: "sinusuri", online: false, company_name: "Polar Aircon Services" });
    __DB.profiles.push({ ...base, id: "ben", name: "Ben Santos", email: "ben@test.com", phone: "09270009999", addr: "Pasig", services: ["Computer repair"], online: false });
    const c = __DB.profiles.find(x => x.id == "maria");
    __DB.profiles.push({ ...c, id: "lito", name: "Lito Garcia", email: "lito.g@test.com", phone: "0919-777-1234", addr: "Caloocan" });
  });
  await login("admin@test.com");
  await p.click("[data-t=tt]"); await p.waitForTimeout(250);
  const rows = () => p.$$eval("#tcq ~ * tbody tr:not(.tgrp), .tw tbody tr:not(.tgrp)", r => r.map(x => x.textContent));
  ok((await rows()).length == 3, "lists all 3 technicians");
  await shot("as-1-tech-all", false);
  await p.type("#tcq", "polar"); await p.waitForTimeout(150);
  let r = await rows(); ok(r.length == 1 && r[0].includes("Ana Cruz"), "finds technician by company name");
  ok(await p.evaluate(() => document.activeElement.id == "tcq"), "search box keeps focus while typing");
  await p.fill("#tcq", ""); await p.type("#tcq", "0918 555"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ana Cruz"), "finds +63 phone when typed as 0918");
  await shot("as-2-tech-phone", false);
  await p.fill("#tcq", "laptop"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ben Santos"), "finds technician by service");
  await p.fill("#tcq", "ben@test"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ben Santos"), "finds technician by email");
  await p.fill("#tcq", ""); await p.click("[data-tf=suriin]"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ana Cruz"), "filter: naghihintay ng apruba");
  await shot("as-3-tech-filter", false);
  await p.click("[data-tf=online]"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Jun"), "filter: online");
  await p.fill("#tcq", "walangganito"); await p.waitForTimeout(150);
  ok((await p.textContent(".tw")).includes("Walang technician na tugma"), "shows no-match message");
  await p.fill("#tcq", ""); await p.click("[data-tf=lahat]"); await p.waitForTimeout(150);
  await p.click("[data-t=cu]"); await p.waitForTimeout(250);
  ok((await rows()).length == 2, "lists all customers");
  await p.type("#cuq", "09197771234"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Lito Garcia"), "finds customer phone with dashes ignored");
  ok((await p.textContent(".panel")).includes("1 sa 2 customer"), "shows match count");
  await shot("as-4-cust-phone", false);
  await p.fill("#cuq", "garcia caloocan"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Lito"), "multi-word search (name + address)");
  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("PASS");
})().catch(e => { console.error(e); process.exit(1) });
