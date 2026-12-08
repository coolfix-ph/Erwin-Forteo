// Test: revision para sa technician (050-052): ID sa sign-up, harang sa banned/paused, daily remittance,
// iskedyul at radius, parts fee, 2nd booking (queue), ibalik ang napindot na Tapos, cancel ng technician,
// paghahanap ng customer na may Locate, at Viber.
// Patakbuhin: node tests/techrev.js   (SHOTS=folder para mag-save ng screenshots)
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
  const shotEl = async (n, sel) => { if (SHOTS) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  // Mock ng mga bagong RPC (ang totoong bantay ay nasa SQL 050-052).
  await p.evaluate(() => {
    const bk = id => __DB.bookings.find(x => x.id == id);
    window.__REMIT = { owed: 0, today_due: 160, today_jobs: 1, balance: -160, on_: true };
    Object.assign(__RPC, {
      signup_check: a => /bautista/i.test(a.p_name) || a.p_id_no == "BANNED-123" ? "banned" : "",
      my_remit: () => [__REMIT],
      tech_set_parts: a => { const x = bk(a.bid); x.parts_amt = a.amount; x.parts_note = a.why },
      tech_queue_booking: a => { const x = bk(a.bid); if (x.status != "Bago") throw "Natanggap na"; x.status = "Tinanggap"; x.sched_at = a.at },
      tech_undo_done: a => { const x = bk(a.bid); x.status = "Dumating na"; x.final_amt = null; x.commission = null; x.done_at = null; x.undo_n = (x.undo_n || 0) + 1 },
      tech_cancel_booking: a => { const x = bk(a.bid); x.status = "Tinanggihan"; x.tech_cancel_note = a.why },
      tech_cust_pos: a => [{ lat: 14.676, lng: 121.043, src: "booking", at: new Date().toISOString() }]
    });
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, acct_status: "active", acct_note: "", id_type: role == "technician" ? "UMID" : "", id_no: role == "technician" ? "0111-2222333-4" : "", avail: {}, radius_km: null, ...x });
    __DB.profiles.push(P("jun", "technician", "Jun Reyes"), P("maria", "customer", "Maria Santos"), P("ana", "customer", "Ana Cruz", { phone: "09998887777" }));
    ["jun", "maria", "ana"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: -160 });
    const ago = m => new Date(Date.now() - m * 6e4).toISOString();
    const B = (id, cust, name, status, x = {}) => ({ id, code: "CF-" + (1000 + id), customer_id: cust, tech_id: "jun", cust_name: name, tech_name: "Jun Reyes", cust_phone: "", svc: "Aircon Cleaning: Split 1.5 HP", address: name == "Ana Cruz" ? "45 Rizal Ave, Marikina" : "12 Mabini St, Quezon City", sched: "Ngayon", sched_at: null, amt: 1600, status, discount: 0, promo: "", warranty_of: null, cust_note: "", plan_id: null, rate: 20, extra_amt: 0, extra_note: "", q_status: "wala", q_amt: null, q_note: "", final_amt: null, commission: null, rating: null, review: "", created_at: ago(90), updated_at: ago(10), site: "bahay", pmo: "wala", pmo_fee: 0, booking_fee: 49, parts_amt: 0, parts_note: "", tech_cancel_note: "", undo_n: 0, cust_lat: 14.676, cust_lng: 121.043, ...x });
    __DB.bookings.push(B(901, "maria", "Maria Santos", "Bago"), B(903, "ana", "Ana Cruz", "Dumating na"), B(904, "maria", "Maria Santos", "Natapos", { final_amt: 1600, commission: 320, done_at: ago(15) }), B(905, "ana", "Ana Cruz", "Tinanggap", { sched_at: new Date(Date.now() + 5 * 3600e3).toISOString() }));
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };

  // 1) Sign-up ng technician: ID type at ID number; harang sa banned
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]");
  ok(await p.isVisible("#f_it") && await p.isVisible("#fd_vid") && !(await p.$("#f_in")), "technician sign-up asks for ID type and ID photo (no ID number)");
  ok(!(await p.$("#gg")), "no Google sign-up for technicians (ID is required)");
  await p.fill("#f_n", "Test"); await p.fill("#f_p", "9171112222"); await p.fill("#f_e", "new@test.com"); await p.fill("#f_w", "password123"); await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Pasig");
  await p.selectOption("#f_it", { index: 2 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Pasig"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */ await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png"));
  await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("buo at totoong pangalan"), "a fake or one-word name is refused");
  await p.fill("#f_n", "Pedro Bautista"); await p.click("#go"); await p.waitForTimeout(500);
  ok((await p.textContent("#er")).includes("reactivation"), "banned identity cannot create a new account and is told to contact CoolFix");
  ok(await p.evaluate(() => !__users.some(u => u.email == "new@test.com")), "no account was created for the banned identity");
  await p.locator("#er").scrollIntoViewIfNeeded(); await shot("tr-1-signup-blocked", false);
  await p.click("[data-m=login]"); await p.waitForTimeout(200);

  // 2) Technician dashboard
  await login("jun@test.com"); await p.waitForTimeout(500);
  ok((await p.textContent("#rmb")).includes("I-remit ang") && (await p.textContent("#rmb")).includes("₱160"), "dashboard shows today's 20% remittance");
  ok((await p.textContent(".avb")).includes("Kahit anong araw"), "schedule box shows current availability");
  await shot("tr-2-tech-dash");
  // Queue: may ginagawa (903), kaya bukas ang "Tanggapin bilang susunod"
  ok(await p.evaluate(() => document.querySelector("#job-901 details.cadd").open), "2nd booking: queue option is open while a job is ongoing");
  await p.locator("#job-901").scrollIntoViewIfNeeded(); await shotEl("tr-3-queue", "#job-901");
  await p.click('[data-qb="901"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const x = __DB.bookings.find(b => b.id == 901); return x.status == "Tinanggap" && !!x.sched_at }), "technician accepts the 2nd booking and schedules it");
  // Parts sa ongoing job
  await p.evaluate(() => document.querySelector("#job-903 details.qf:not(.cadd)") && [...document.querySelectorAll("#job-903 details")].forEach(d => { if (d.textContent.includes("Parts")) d.open = true }));
  await p.fill("#pa-903", "850"); await p.fill("#pn-903", "Capacitor 35uF at drain hose"); await p.click('[data-pts="903"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings.find(b => b.id == 903).parts_amt == 850), "technician saves the parts fee");
  ok((await p.textContent("#job-903")).includes("₱2,499"), "parts are added to the amount to collect (1,600 + 850 + 49)");
  ok(await p.evaluate(() => { const x = TX.find(b => b.id == 903); return comm(x) == 320 }), "commission stays 20% of labor only (parts excluded)");
  await p.locator("#job-903").scrollIntoViewIfNeeded(); await shotEl("tr-4-parts", "#job-903");
  // Undo ng napindot na Tapos
  ok((await p.textContent(".undo")).includes("CF-1904"), "recently finished job can be restored");
  await shotEl("tr-5-undo", ".undo");
  await p.click('[data-undo="904"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings.find(b => b.id == 904).status == "Dumating na") && await p.$("#job-904"), "job is back in progress after undo");
  // Cancel ng technician
  await p.evaluate(() => [...document.querySelectorAll("#job-905 details")].forEach(d => { if (d.textContent.includes("I-cancel")) d.open = true }));
  await p.click('[data-tcx="905"]'); ok((await p.textContent("#de")).includes("dahilan"), "cancel needs a reason");
  await p.fill("#cx-905", "Nasira ang motor ko, hindi ako makakarating"); await p.click('[data-tcx="905"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings.find(b => b.id == 905).status == "Tinanggihan"), "technician cancels an accepted booking with a reason");
  // Iskedyul at radius
  await p.click("#aved"); await p.waitForTimeout(200); await p.click('[data-avo="1"]'); await p.click('[data-avd="6"]'); await p.fill("#avf", "07:00"); await p.fill("#avt", "19:00"); await p.selectOption("#avr", "15");
  await shotEl("tr-6-schedule", ".avb");
  await p.click("#avs"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => { const r = __DB.profiles.find(x => x.id == "jun"); return r.avail.on && r.avail.days.join() == "1,2,3,4,5" && r.avail.from == "07:00" && r.radius_km == 15 }), "technician saves online days, hours and radius");
  ok((await p.textContent(".avb")).includes("15 km"), "radius is shown on the dashboard");
  // Paghahanap ng customer at Locate
  await p.fill("#csq", "ana"); await p.waitForTimeout(200);
  ok((await p.textContent("#csr")).includes("Ana Cruz") && (await p.textContent("#csr")).includes("Marikina"), "technician finds a customer by name");
  await p.fill("#csq", "1903"); await p.waitForTimeout(200); ok((await p.textContent("#csr")).includes("Ana Cruz"), "and by booking code");
  await p.locator(".csb").scrollIntoViewIfNeeded(); await shotEl("tr-7-search", ".csb");
  await p.click("#csr [data-loc]"); await p.waitForTimeout(500);
  ok(await p.isVisible(".tmap") && (await p.textContent(".tmap")).includes("Ana"), "Locate opens the map to the customer");
  await p.click("#tmx"); await p.waitForTimeout(200);
  // Viber
  ok(await p.$("#so-vb"), "Viber can be added with Facebook, WhatsApp and Telegram");
  await p.fill("#so-fb", "facebook.com/jun.reyes"); await p.fill("#so-vb", "0917 123 4567"); await p.fill("#so-wa", "09171234567"); await p.fill("#so-tg", "@junreyes"); await p.click("#sos"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.id == "jun").socials.vb == "viber://chat?number=%2B639171234567"), "Viber number is saved as a Viber link");
  await shotEl("tr-8-socials", ".comm");

  // 3) May utang na remittance: hindi makakapag-online
  await p.evaluate(() => { __REMIT = { owed: 480, today_due: 0, today_jobs: 0, balance: -480, on_: true }; const r = __DB.profiles.find(x => x.id == "jun"); r.online = false; r.avail = {} });
  await login("jun@test.com"); await p.waitForTimeout(600);
  ok((await p.textContent("#rmb")).includes("Mag-remit muna ng ₱480") && (await p.getAttribute("#ol", "aria-disabled")) == "true", "unpaid remittance from yesterday blocks going online");
  await p.click("#ol", { force: true }); await p.waitForTimeout(200); ok((await p.textContent("#olm")).includes("Mag-remit muna") && await p.locator("#olm [data-gowl]").count() == 1, "tapping Online while owing shows the reason and a Mag-remit button");
  await p.evaluate(() => scrollTo(0, 0)); await shot("tr-9-remit-owed", false);

  // 4) Paused at banned
  await p.evaluate(() => { __REMIT.owed = 0; const r = __DB.profiles.find(x => x.id == "jun"); r.acct_status = "paused"; r.acct_note = "Kulang ang NBI clearance" });
  await login("jun@test.com"); await p.waitForTimeout(500);
  ok((await p.textContent("#auth")).includes("Naka-pause ang account mo") && (await p.getAttribute("#ol", "aria-disabled")) == "true", "paused technician sees why and cannot go online");
  await p.evaluate(() => scrollTo(0, 0)); await shot("tr-10-paused", false);
  await p.evaluate(() => { const r = __DB.profiles.find(x => x.id == "jun"); r.acct_status = "banned"; r.acct_note = "Overcharging sa customer" });
  await login("jun@test.com"); await p.waitForTimeout(500);
  ok((await p.textContent("#auth")).includes("Naka-ban ang account mo") && !(await p.$("#ol")), "banned technician only sees the contact message");
  await shot("tr-11-banned", false);

  // 5) Customer: parts sa bill, at filter ng iskedyul at radius
  await p.evaluate(() => { const r = __DB.profiles.find(x => x.id == "jun"); r.acct_status = "active"; r.online = true });
  await login("maria@test.com"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => bill(normTx({ ...__DB.bookings.find(b => b.id == 903), st: "Dumating na" })).includes("Parts / materyales")), "customer bill shows the parts fee");
  ok(await p.evaluate(() => { const t = TECHS.find(x => x.id == "jun"); const a = list().some(x => x.id == "jun"); t.avl = { on: true, days: [], from: "08:00", to: "09:00" }; const c = list().some(x => x.id == "jun"); t.avl = null; t.rad = 1; C = { lat: 14.6, lng: 121.0 }; CK = true; const d = list().some(x => x.id == "jun"); return a && !c && !d }), "customers only see technicians inside their schedule and radius");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
