// Test ng 070: reset ng transaction totals, top-up min ₱200, technician ayon sa Luzon/Visayas/Mindanao at city,
// ban at delete ng customer.
// Patakbuhin: node tests/admin070.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path"), os = require("os");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, timezoneId: "Asia/Manila", serviceWorkers: "block", acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  p.on("dialog", d => d.accept());
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
    // Lokasyon ng customer: binabago ng test (localStorage cf_test_geo).
    try { navigator.geolocation.getCurrentPosition = ok => { const g = JSON.parse(localStorage.getItem("cf_test_geo") || '[14.68,121.05]'); setTimeout(() => ok({ coords: { latitude: g[0], longitude: g[1], accuracy: 10 } }), 0) }; navigator.geolocation.watchPosition = () => 1 } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), ago = h => new Date(Date.now() - h * 36e5).toISOString();
    const P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, acct_status: "active", acct_note: "", ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes", { phone: "09170000001" }), P("pedro", "customer", "Pedro Santos", { addr: "Antipolo, Rizal", lat: 14.586, lng: 121.176, phone: "09170000002" }), P("boss", "admin", "Admin"),
      P("jun", "technician", "Jun Bautista", { addr: "Blk 2 Lot 5, Brgy Bagumbayan, Quezon City, Metro Manila" }),
      P("ana", "technician", "Ana Cruz", { addr: "123 Rizal St, Mandaue City, Cebu", lat: 10.33, lng: 123.93 }),
      P("rico", "technician", "Rico Santos", { addr: "Purok 3, Brgy Sasa, Davao City", lat: 7.12, lng: 125.66 }),
      P("lito", "technician", "Lito Garcia", { addr: "Taytay, Rizal", lat: null, lng: null }),
      P("ben", "technician", "Ben Ramos", { addr: "Sampaloc, Manila", lat: 14.61, lng: 120.99 }),
      P("joy", "technician", "Joy Lim", { addr: "Brgy Mansilingan, Bacolod City, Negros Occidental", lat: 10.64, lng: 122.95 }));
    ["maria", "pedro", "boss", "jun", "ana", "rico", "lito", "ben", "joy"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    const B = (id, c, t, st, h, amt) => ({ id, code: "CF-" + id, customer_id: c, tech_id: t, cust_name: c == "maria" ? "Maria Reyes" : "Pedro Santos", tech_name: t, svc: "Aircon Cleaning: Split 1.5 HP", items: { cart: [] }, address: "Quezon City", status: st, amt, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: st == "Natapos" ? amt : null, rate: 20, created_at: ago(h + 1), updated_at: ago(h), done_at: st == "Natapos" ? ago(h) : null, warranty_of: null, q_status: "wala", region: "mm" });
    __DB.bookings.push(B(903, "maria", "ana", "Natapos", 5, 2400), B(905, "maria", "rico", "Natapos", 30, 800), B(906, "pedro", "jun", "Natapos", 10, 1500));
    __DB.settings.push({ key: "booking_fee", value: 49 });
    window.__RPC_X.admin_set_cust_acct = a => { const u = __DB.profiles.find(x => x.id == a.t); u.acct_status = a.st; u.acct_note = a.note || ''; window.__ban = a; return null };
    window.__RPC_X.admin_delete_customer = a => {
      const act = __DB.bookings.filter(b => b.customer_id == a.t && ['Bago', 'Tinanggap', 'Papunta na', 'Dumating na'].includes(b.status));
      if (act.length && !a.p_cancel) throw 'May aktibong booking pa ang customer na ito. Hintaying matapos o ma-cancel muna';
      act.forEach(b => b.status = 'Kinansela'); window.__del = a.t; window.__delArgs = a; __DB.profiles = __DB.profiles.filter(x => x.id != a.t); return 'anonymized' };
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };

  // ===== #2 Top-up minimum ₱200 (default kapag walang naka-save na setting) =====
  ok(await p.evaluate(() => TMIN) == 200, "#2 default minimum top-up is ₱200");

  await login("boss@test.com");
  // ===== #3 Technician ayon sa lugar =====
  await tab("tt");
  const rows = () => p.$$eval(".tw tbody tr:not(.tgrp)", r => r.map(x => x.textContent));
  const groups = () => p.$$eval(".tw tbody tr.tgrp", r => r.map(x => x.textContent.trim()));
  const g = await groups();
  ok(g.length == 6 && g[0].startsWith("Luzon · Manila") && g.some(x => x.startsWith("Luzon · Quezon City")) && g.some(x => x.startsWith("Luzon · Taytay")) && g.some(x => x.startsWith("Visayas · Bacolod")) && g.some(x => x.startsWith("Visayas · Mandaue")) && g[5].startsWith("Mindanao · Davao City"), "#3 technicians are grouped Luzon → Visayas → Mindanao, then by city: " + g.join(" | "));
  ok((await p.textContent("[data-tg=V]")).includes("(2)") && (await p.textContent("[data-tg=M]")).includes("(1)") && (await p.textContent("[data-tg=L]")).includes("(3)"), "#3 island chips show counts");
  await shot("lc-1-tech-by-location");
  await p.click("[data-tg=V]"); await p.waitForTimeout(200);
  let r = await rows(); ok(r.length == 2 && r.every(x => /Ana Cruz|Joy Lim/.test(x)), "#3 Visayas filter shows only Visayas technicians");
  await p.selectOption("#tcc", "Mandaue"); await p.waitForTimeout(200);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ana Cruz"), "#3 city filter narrows to Mandaue");
  await shot("lc-2-visayas-city", false);
  await p.click("[data-tg='']"); await p.waitForTimeout(200);
  await p.fill("#tcq", "davao"); await p.waitForTimeout(200);
  r = await rows(); ok(r.length == 1 && r[0].includes("Rico Santos"), "#3 search finds technician by city");
  await p.fill("#tcq", ""); await p.waitForTimeout(200);

  // ===== #1 Reset ng transaction totals =====
  await tab("ov");
  ok((await p.textContent(".kpis")).includes("4,700") || (await p.textContent(".kpis")).includes("4700"), "#1 overview shows totals before reset");
  await tab("tx");
  ok(await p.$$eval(".tw tbody tr", r => r.length) == 3, "#1 transactions listed before reset");
  ok(await p.$$eval("[data-rsk]", r => r.length) == 6 && await p.isVisible("#rsall"), "#1 checkboxes and Piliin lahat show right away on the card");
  ok(await p.isDisabled("#rsun"), "#1 Undo is visible but disabled before any reset");
  await shot("rs-1-reset-card", false);
  await p.click("#rsgo"); await p.waitForTimeout(150);
  await p.click("#rsok"); await p.waitForTimeout(150);
  ok((await p.textContent("#rse")).includes("RESET"), "#1 reset asks to type RESET first");
  await p.fill("#rsc", "reset"); await shot("rs-2-reset-confirm", false); await p.click("#rsok"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const s = __DB.settings.find(x => x.key == "tx_reset_at"); return s && s.value > Date.now() - 60000 }), "#1 reset time is saved as a setting");
  ok(await p.evaluate(() => __DB.bookings.length) == 3, "#1 no booking is deleted");
  ok((await p.textContent(".tw tbody")).includes("Walang transaction"), "#1 transaction list starts from zero");
  await shot("rs-3-after-reset", false);
  await tab("ov");
  ok((await p.textContent(".kpis")).includes("₱0") && (await p.textContent("#panel, body")).includes("Naka-reset sa zero"), "#1 overview totals are back to ₱0 with a note");
  await shot("rs-4-overview-zero", false);
  await tab("tt");
  ok(!(await p.textContent(".tw tbody")).includes("2,400"), "#1 technician totals also start from zero");
  await tab("tx"); await p.click("#rsun"); await p.waitForTimeout(300);
  ok(await p.$$eval(".tw tbody tr", r => r.length) == 3, "#1 undo brings totals back");

  // ===== #1b Pumili ng technician na hindi kasama sa reset =====
  ok(await p.$$eval("[data-rsk]", r => r.length) == 6, "#1b reset lists every technician with a checkbox");
  await p.check("#rsall"); await p.waitForTimeout(100);
  ok(await p.$$eval("[data-rsk]", r => r.every(x => x.checked)), "#1b select all checks every technician");
  await p.uncheck("#rsall"); await p.waitForTimeout(100);
  ok(await p.$$eval("[data-rsk]", r => r.every(x => !x.checked)), "#1b select all can uncheck everyone");
  await p.fill("#rsq", "ana"); await p.waitForTimeout(100);
  await p.check("[data-rsk=ana]"); await p.fill("#rsq", ""); await p.waitForTimeout(100);
  ok(await p.evaluate(() => $('rsall').indeterminate) && (await p.textContent("#rsn")).includes("1 technician"), "#1b shows how many are not included");
  await shot("rs-5-reset-keep-tech", false); await p.click("#rsgo"); await p.waitForTimeout(150); await p.fill("#rsc", "RESET"); await p.click("#rsok"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => JSON.stringify(__DB.settings.find(x => x.key == "tx_reset_keep").value)) == '["ana"]', "#1b excluded technicians are saved");
  const txr = await p.$$eval(".tw tbody tr", r => r.map(x => x.textContent));
  ok(txr.length == 1 && txr[0].includes("ana"), "#1b only the excluded technician's transactions stay");
  ok((await p.textContent("#rstc")).includes("Ana Cruz"), "#1b reset card names who was not included");
  await shot("rs-6-after-keep", false);
  await tab("tt");
  ok((await p.textContent(".tw tbody")).includes("2,400") && !(await p.textContent(".tw tbody")).includes("1,500"), "#1b technician totals keep Ana and reset the others");
  await tab("tx"); await p.click("#rsun"); await p.waitForTimeout(300);
  ok(await p.$$eval(".tw tbody tr", r => r.length) == 3 && await p.evaluate(() => __DB.settings.find(x => x.key == "tx_reset_keep").value.length) == 0, "#1b undo clears the excluded list");

  // ===== #12 Ban / delete ng customer =====
  await tab("cu");
  await p.click("[data-cas='maria:banned']"); await p.waitForTimeout(150);
  await p.click("#cubox [data-cok]"); await p.waitForTimeout(150);
  ok((await p.textContent("#cubox .err")).includes("dahilan"), "#12 ban needs a reason");
  await p.fill("#cubox [data-cn]", "Paulit-ulit na fake booking"); await shot("cb-1-cust-ban-confirm", false);
  await p.click("#cubox [data-cok]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => window.__ban && window.__ban.t == "maria" && window.__ban.st == "banned"), "#12 admin bans a customer");
  ok((await p.textContent(".tw tbody")).includes("Banned") && await p.isVisible("[data-cas='maria:active']"), "#12 banned customer shows Banned with an Ibalik button");
  await shot("cb-2-cust-banned", false);
  await p.click("[data-cdel='pedro']"); await p.waitForTimeout(150);
  await p.fill("#cubox [data-dc]", "burahin"); await shot("cb-3-cust-delete-confirm", false);
  await p.click("#cubox [data-dok]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__del) == "pedro", "#12 admin deletes a customer");
  ok(!(await p.textContent(".tw tbody")).includes("Pedro Santos"), "#12 deleted customer leaves the list");
  await p.click("[data-cas='maria:active']"); await p.click("#cubox [data-cok]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.id == "maria").acct_status) == "active", "#12 admin can unban a customer");

  // ===== 122: burahin kahit may aktibong booking =====
  // Pumasok ang booking pagkatapos ma-load ang page: ang server ang haharang, saka lalabas ang babala.
  await p.evaluate(() => __DB.bookings.push({ ...__DB.bookings.find(b => b.id == 903), id: 910, code: "CF-910", status: "Tinanggap", tech_name: "Ana Cruz", done_at: null }));
  await p.evaluate(() => { TX = TX.filter(x => x.id != 910) });
  await p.click("[data-cdel='maria']"); await p.waitForTimeout(150);
  ok(!await p.isVisible("#cubox [data-act]"), "122 no warning while the page does not know of an active booking");
  await p.fill("#cubox [data-dc]", "BURAHIN"); await p.click("#cubox [data-dok]"); await p.waitForTimeout(400);
  ok(await p.isVisible("#cubox [data-act]") && await p.evaluate(() => __DB.bookings.find(b => b.id == 910).status) == "Tinanggap", "122 a booking made meanwhile brings up the warning first, nothing is cancelled yet");
  const w = await p.textContent("#cubox");
  ok(w.includes("May 1 aktibong booking pa si Maria Reyes") && w.includes("CF-910") && w.includes("Ana Cruz") && w.includes("Tinanggap"), "122 warning lists the active booking");
  await shot("cb-4-cust-delete-active", false);
  await p.click("#cubox [data-dok]"); await p.waitForTimeout(150);
  ok((await p.textContent("#cubox .err")).includes("BURAHIN") && await p.evaluate(() => __DB.profiles.some(x => x.id == "maria")), "122 still needs BURAHIN typed first");
  await p.fill("#cubox [data-dc]", "BURAHIN"); await p.click("#cubox [data-dok]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => window.__delArgs.t == "maria" && window.__delArgs.p_cancel === true && __DB.bookings.find(b => b.id == 910).status == "Kinansela"), "122 confirm cancels the active booking and deletes the customer");
  ok((await p.textContent("#cumsg")).includes("nakansela ang 1 aktibong booking") && !(await p.textContent(".tw tbody")).includes("Maria Reyes"), "122 result is shown and the customer leaves the list");
  await shot("cb-5-cust-deleted", false);

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
