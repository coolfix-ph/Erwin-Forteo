// Test ng 046 (admin revisions): refresh at Excel, ban/pause/delete ng technician, top-up na may oras,
// Metro Manila vs Probinsya na presyo, cashbond, VRV/VRF quotation at booking monitor.
// Patakbuhin: node tests/admin046.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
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
      P("jun", "technician", "Jun Bautista", { phone: "09181111111" }), P("ana", "technician", "Ana Cruz", { phone: "09182222222", lat: 14.70, lng: 121.07 }), P("rico", "technician", "Rico Santos", { phone: "09183333333", online: false }));
    ["maria", "pedro", "boss", "jun", "ana", "rico"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    ["jun", "ana", "rico"].forEach(t => __DB.wallets.push({ tech_id: t, balance: 1000 }));
    const B = (id, c, t, st, h, svc, amt) => ({ id, code: "CF-" + id, customer_id: c, tech_id: t, cust_name: c == "maria" ? "Maria Reyes" : "Pedro Santos", tech_name: { jun: "Jun Bautista", ana: "Ana Cruz", rico: "Rico Santos" }[t], svc, items: { cart: [] }, address: "Quezon City", status: st, amt, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: st == "Natapos" ? amt : null, rate: 20, created_at: ago(h + 1), updated_at: ago(h), done_at: st == "Natapos" ? ago(h) : null, warranty_of: null, q_status: "wala", region: "mm" });
    __DB.bookings.push(B(901, "maria", "jun", "Papunta na", 0.5, "Aircon Cleaning: Window 1.0 HP", 800), B(902, "pedro", "ana", "Tinanggap", 1, "Aircon Repair: Check-up", 600),
      B(903, "maria", "ana", "Natapos", 5, "Aircon Cleaning: Split 1.5 HP ×2", 2400), B(904, "pedro", "jun", "Kinansela", 3, "Aircon Repair: Check-up", 600), B(905, "maria", "rico", "Natapos", 30, "Aircon Cleaning: Window 1.0 HP", 800));
    __DB.topups.push({ id: 801, tech_id: "jun", amt: 500, method: "gcash", ref: "GC123456", proof: "", status: "aprubado", note: "", created_at: new Date(new Date().setHours(8, 15, 0, 0)).toISOString(), reviewed_at: new Date(new Date().setHours(8, 40, 0, 0)).toISOString(), paid_with: "" },
      { id: 802, tech_id: "ana", amt: 1000, method: "maya", ref: "MY998877", proof: "", status: "sinusuri", note: "", created_at: new Date(new Date().setHours(14, 5, 0, 0)).toISOString(), paid_with: "" });
    __DB.settings.push({ key: "booking_fee", value: 49 });
    const me = () => __DB.profiles.find(x => x.id == (window.__me || ''));
    window.__RPC_X.admin_remit_list = () => [{ tech_id: "jun", name: "Jun Bautista", phone: "09181111111", owed: 480, today_due: 480, balance: -480 }, { tech_id: "ana", name: "Ana Cruz", phone: "09182222222", owed: 0, today_due: 0, balance: 1000 }];
    window.__RPC_X.admin_set_acct = a => { const u = __DB.profiles.find(x => x.id == a.t); u.acct_status = a.st; u.acct_note = a.note || ''; if (a.st != 'active') u.online = false; return null };
    window.__RPC_X.admin_cashbond = a => { __DB.cashbonds.push({ id: Date.now(), tech_id: a.t, amt: a.a, note: a.why, created_at: new Date().toISOString() }); return __DB.cashbonds.filter(x => x.tech_id == a.t).reduce((n, x) => n + x.amt, 0) };
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(250) };

  // ===== #24 Customer: VRV/VRF request =====
  await p.evaluate(() => localStorage.setItem("cf_test_geo", "[14.586,121.176]"));
  await p.setViewportSize({ width: 420, height: 900 });
  await login("pedro@test.com"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => RG) == "prov", "customer in Antipolo is detected as Probinsya");
  ok((await p.textContent(".rgl")).includes("Probinsya"), "customer sees which price list applies");
  await pickCat(p, "#rfqb"); await p.waitForTimeout(300);
  await p.fill("#rfd", "VRF installation para sa 3-palapag na opisina, 12 indoor units");
  await shot("ad-01-cust-vrv-form");
  await p.click("#rfs"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.rfq.length == 1 && __DB.rfq[0].kind == "VRV/VRF"), "VRV/VRF request is saved");
  ok((await p.textContent("#panel")).includes("Naipadala na sa CoolFix"), "customer gets a confirmation");

  // ===== Admin =====
  await p.setViewportSize({ width: 1280, height: 900 });
  await login("boss@test.com");
  ok(await p.isVisible("#admbar #arf") && await p.isVisible("#axl"), "#2 refresh and Excel buttons are on the admin dashboard");
  ok((await p.textContent(".dash")).includes("bagong VRV/VRF quotation request"), "#24 overview shows a visible VRV/VRF alert");
  ok((await p.textContent("[data-t=vq] .badge")).trim() == "1", "#24 VRV/VRF tab shows a red count badge");
  await shot("ad-02-overview-refresh-excel", false);
  // #2 refresh: bagong booking sa DB, lalabas pagka-refresh
  await p.evaluate(() => __DB.bookings.push({ ...__DB.bookings[0], id: 906, code: "CF-906", status: "Bago", created_at: new Date().toISOString(), updated_at: new Date().toISOString() }));
  await p.click("#arf"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => TX.some(x => x.id == 906)), "#2 refresh button reloads bookings");
  ok(/Na-refresh/.test(await p.textContent("#arft")), "#2 shows the last refresh time");
  // Excel
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#axl")]);
  const xf = path.join(os.tmpdir(), "cf-reports.xlsx"); await dl.saveAs(xf);
  ok(/^CoolFix-reports-\d{4}-\d{2}-\d{2}\.xlsx$/.test(dl.suggestedFilename()), "#2 Excel file is downloaded: " + dl.suggestedFilename());
  ok(fs.readFileSync(xf).slice(0, 2).toString() == "PK", "#2 download is a real .xlsx (zip)");
  if (SHOTS) fs.copyFileSync(xf, path.join(SHOTS, "ad-sample-reports.xlsx"));

  // #24 admin inbox
  await tab("vq"); await shot("ad-03-vrv-inbox", false);
  await p.fill("[data-qa]", "450000"); await p.fill("[data-qn]", "Site visit sa Lunes, 10 AM");
  await p.click("[data-qs$=':na-quote']"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.rfq[0].status == "na-quote" && __DB.rfq[0].quote_amt == 450000), "#24 admin sends a quotation");
  ok(!(await p.$("[data-t=vq] .badge")), "#24 badge clears once answered");

  // #28 bookings monitor
  await tab("bk");
  const bk = await p.textContent(".panel");
  ok(/Ongoing \(3\)/.test(bk) && bk.includes("Maria Reyes") && bk.includes("Ana Cruz"), "#28 admin sees ongoing bookings with tech and customer");
  ok(/Natapos \(1\)/.test(bk) && /Kinansela o tinanggihan \(1\)/.test(bk), "#28 completed and cancelled bookings are listed (today)");
  await shot("ad-04-bookings-status");

  // #3 #4 technicians
  await tab("tt");
  await p.click("[data-as='rico:paused']"); await p.fill("#acbox [data-an]", "Kulang ang NBI clearance"); await p.click("#acbox [data-aok]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.id == "rico").acct_status == "paused"), "#3 admin pauses a technician");
  await p.click("[data-as='ana:banned']"); await shot("ad-05-tech-ban-confirm", false);
  await p.fill("#acbox [data-an]", "Nanloko ng customer"); await p.click("#acbox [data-aok]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const u = __DB.profiles.find(x => x.id == "ana"); return u.acct_status == "banned" && !u.online }), "#3 admin bans a technician and they go offline");
  await shot("ad-06-tech-paused-banned", false);
  await p.click("[data-tf=banned]"); await p.waitForTimeout(200);
  ok(await p.$$eval("tbody tr:not(.tgrp)", r => r.length) == 1, "#3 filter shows only banned technicians");
  await p.click("[data-tf=lahat]"); await p.waitForTimeout(200);
  await p.click("[data-as='rico:active']"); await p.click("#acbox [data-aok]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.id == "rico").acct_status == "active"), "#3 admin reactivates a technician");
  await p.click("[data-del='jun']"); await p.waitForTimeout(200);
  ok((await p.textContent("#acbox")).includes("aktibong booking"), "#4 delete is blocked while the technician has an active booking");
  await p.click("[data-del='rico']"); await p.fill("#acbox [data-dc]", "BURAHIN"); await shot("ad-07-tech-delete", false);
  await p.click("#acbox [data-dok]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => !PROFILES.some(x => x.id == "rico")), "#4 admin deletes a technician account");

  // #8 + #21 wallet
  await tab("wl");
  const tl = await p.textContent("#tplog");
  ok(tl.includes("8:15") && tl.includes("2:05") && tl.includes("8:40"), "#8 top-ups show date, time and review time");
  ok((await p.textContent("#rmc")).includes("Jun Bautista") && !(await p.textContent("#rmc")).includes("Ana Cruz"), "#6 admin sees techs who still owe today's 20% remittance");
  await p.click("#rmc [data-adj='jun']"); ok((await p.textContent("#ajw")).includes("Jun Bautista"), "#6 Na-remit na opens the wallet credit form for that tech");
  ok((await p.textContent("#cbc")).includes("NAKA-OFF"), "#21 cashbond starts OFF");
  await p.click("#cbc summary"); await p.click("[data-cb='jun']"); await p.fill("#cbx-jun [data-cba]", "2000"); await p.fill("#cbx-jun [data-cbn]", "Cash deposit sa opisina"); await p.click("#cbx-jun [data-cbp]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.cashbonds.length == 1 && __DB.cashbonds[0].amt == 2000), "#21 admin records a cashbond");
  await p.locator("#cbc").scrollIntoViewIfNeeded(); await shot("ad-08-wallet-cashbond-topups");
  await p.click("#cbon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "cashbond_on").value === true), "#21 cashbond switch turns ON");
  await p.click("#cbon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "cashbond_on").value === false), "#21 and back OFF (left OFF)");

  // #13 Metro Manila vs Probinsya
  await tab("sv");
  await p.click("[data-svr=prov]"); await p.waitForTimeout(200); await shot("ad-09a-prices-switch", false);
  const cl = await p.evaluate(() => CAT.findIndex(c => c.k == "Aircon cleaning"));
  await p.click(`[data-ec="${cl}"]`); await p.waitForTimeout(200);
  const first = p.locator("[data-i='0:0:1']"); const mm = +(await first.inputValue());
  await first.fill(String(mm - 100));
  await p.click("[data-ax='0']"); await p.waitForTimeout(150);
  const n = await p.$$eval("[data-i$=':0']", x => x.length); await p.fill(`[data-i='0:${(await p.$$eval("[data-i^='0:'][data-i$=':0']", x => x.length)) - 1}:0']`, "Probinsya lang: travel fee");
  await shot("ad-09-prices-province", false);
  await p.click("#ss"); await p.waitForTimeout(300);
  const saved = await p.evaluate(() => ({ p: __DB.settings.find(s => s.key == "catalog_prov").value.find(c => c.k == "Aircon cleaning").g[0][1], m: (__DB.settings.find(s => s.key == "catalog") || { value: DEFCAT }).value.find(c => c.k == "Aircon cleaning").g[0][1] }));
  ok(saved.p[0][1] == mm - 100 && saved.m[0][1] == mm, "#13 province price saved separately from Metro Manila");
  ok(saved.p.some(x => x[0] == "Probinsya lang: travel fee") && !saved.m.some(x => x[0] == "Probinsya lang: travel fee"), "#13 a service can be added to Province only");
  await p.click("[data-svr=mm]"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => ED.c.find(c => c.k == "Aircon cleaning").g[0][1][0][1]) == mm, "#13 Metro Manila list is unchanged");

  // Customers see different prices
  const price = async () => p.evaluate(() => CAT.find(c => c.k == "Aircon cleaning").g[0][1][0][1]);
  await p.setViewportSize({ width: 420, height: 900 });
  await p.evaluate(() => localStorage.setItem("cf_test_geo", "[14.586,121.176]"));
  await login("pedro@test.com"); await p.waitForTimeout(300);
  ok(await price() == mm - 100, "#13 province customer sees the province price");
  await pickCat(p, `[data-c="${cl}"]`); await p.waitForTimeout(200); await shot("ad-10-cust-province-price", false);
  await p.evaluate(() => localStorage.setItem("cf_test_geo", "[14.68,121.05]"));
  await login("maria@test.com"); await p.waitForTimeout(300);
  ok(await price() == mm && await p.evaluate(() => RG) == "mm", "#13 Metro Manila customer sees the Metro Manila price");
  await pickCat(p, `[data-c="${cl}"]`); await p.waitForTimeout(200); await shot("ad-11-cust-mm-price", false);
  // Pedro sees the quotation reply
  await p.evaluate(() => localStorage.setItem("cf_test_geo", "[14.586,121.176]"));
  await login("pedro@test.com"); await pickCat(p, "#rfqb"); await p.waitForTimeout(300);
  ok((await p.textContent("#panel")).includes("Quotation ₱450,000"), "#24 customer sees the quotation from CoolFix");
  await shot("ad-12-cust-vrv-answer", false);
  // 047: on/off ng top-up
  await p.evaluate(() => __DB.settings.push({ key: "topup_on", value: false }));
  await login("jun@test.com"); await tab("wl");
  ok(await p.isVisible("#topoff") && !(await p.isVisible("#tps")), "047 technician sees top-up is OFF and no top-up form");
  await shot("ad-13-tech-topup-off", false);
  await p.setViewportSize({ width: 1280, height: 900 });
  await login("boss@test.com"); await tab("wl");
  ok((await p.textContent("#tpsw")).includes("NAKA-OFF"), "047 admin sees the top-up switch OFF");
  await p.locator("#tpsw").scrollIntoViewIfNeeded(); await shot("ad-14-admin-topup-switch", false);
  await p.click("#tpon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "topup_on").value === true), "047 admin can turn top-up back ON");
  await p.click("#tpon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "topup_on").value === false), "047 and OFF again");
  // Switch ng araw-araw na remit
  ok((await p.textContent("#rmsw")).includes("ACTIVE"), "admin sees the daily remit switch ON by default");
  await p.click("#rmon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "remit_daily").value === false), "admin can turn the daily remit block OFF");
  ok((await p.textContent("#rmsw")).includes("NAKA-OFF"), "switch shows NAKA-OFF");
  await p.locator("#rmsw").scrollIntoViewIfNeeded(); await shot("rm-1-admin-remit-switch-off", false);
  await p.click("#rmon"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "remit_daily").value === true), "and back ON");
  await p.locator("#rmsw").scrollIntoViewIfNeeded(); await shot("rm-2-admin-remit-switch-on", false);
  // Region rules
  const rg = await p.evaluate(() => [rgOf('', 14.5547, 121.0244), rgOf('', 14.4296, 120.9367), rgOf('Taytay, Rizal'), rgOf('Makati, Metro Manila'), rgOf('', 14.65, 121.05), rgOf('', 14.80, 120.96)]);
  ok(JSON.stringify(rg) == JSON.stringify(["mm", "prov", "prov", "mm", "mm", "prov"]), "region rule matches the database (Makati, Bacoor, Taytay, NCR text, QC, Meycauayan)");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  console.log("ALL OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
