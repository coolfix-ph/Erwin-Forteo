// Test: lumalabas ang pop-up ng notification sa dashboard ng customer at technician,
// at gumagalaw ang bell hanggang tingnan ang notification.
// Patakbuhin: node tests/notifpop.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", serviceWorkers: "block", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    if (!localStorage.getItem("cf_nread_maria")) localStorage.setItem("cf_nread_maria", Date.now() - 3600e3);
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista"));
    ["maria", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }); __DB.settings.push({ key: "booking_fee", value: 49 });
    const mk = (id, st, ago) => ({ id, code: "CF-0" + id, customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Window 1.0 HP", items: { cart: [{ c: "Aircon cleaning", n: "Window 1.0 HP", q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status: st, amt: 900, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: 900, rate: 20, created_at: new Date(Date.now() - ago - 60e3).toISOString(), updated_at: new Date(Date.now() - ago).toISOString(), q_status: "wala" });
    __DB.bookings.push(mk(901, "Tinanggap", 5 * 60e3), mk(902, "Papunta na", 2 * 60e3));
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };

  // Customer: may 2 hindi pa nababasang update pagbukas ng app
  await login("maria@test.com");
  ok(await p.isVisible("#npop"), "customer sees a pop-up of unread notifications on the dashboard");
  ok((await p.textContent("#npop")).includes("May 2 bagong notification"), "pop-up says how many are new");
  ok(await p.$eval("#bell", e => e.classList.contains("ring")), "bell is ringing (animated) while there are unread notifications");
  ok(await p.$eval("#bell svg", e => getComputedStyle(e).animationName == "bring" && getComputedStyle(e).animationIterationCount == "infinite"), "bell animation loops forever");
  ok(await p.evaluate(() => { const r = $("npop").getBoundingClientRect(), l = $("lo").getBoundingClientRect(); return r.top >= l.bottom }), "pop-up sits below the header and does not cover any button");
  await shot("np-1-cust-popup");
  await p.click("[data-t=rg]"); await p.waitForTimeout(300); await p.click("[data-t=find]"); await p.waitForTimeout(300);
  await p.waitForTimeout(11000);
  ok(await p.isVisible("#npop") && await p.$eval("#bell", e => e.classList.contains("ring")), "pop-up and bell keep going across tabs and time until viewed");
  await p.click("#npop"); await p.waitForTimeout(250);
  ok(await p.isVisible("#nsh"), "tapping the pop-up opens the notification list");
  ok(!(await p.$eval("#bell", e => e.classList.contains("ring"))) && !(await p.$("#npop")), "bell stops and pop-up goes away once the notifications are viewed");
  await p.click("#nx");

  // Technician: bagong booking habang bukas ang dashboard
  await login("jun@test.com"); if (await p.$("#npop")) { await p.click("#bell"); await p.click("#nx") }
  ok(!(await p.$eval("#bell", e => e.classList.contains("ring"))), "technician bell is still when nothing is new");
  await p.evaluate(() => sb.from("bookings").insert({ customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Split 1.5 HP", items: { cart: [], extras: [] }, address: "QC", status: "Bago", amt: 1200, booking_fee: 49, discount: 0, q_status: "wala" }));
  await p.waitForTimeout(800);
  ok((await p.textContent("#toast")).includes("Bagong booking mula kay Maria"), "technician gets a pop-up for a new booking");
  ok(await p.$eval("#bell", e => e.classList.contains("ring")), "technician bell starts moving");
  ok((await p.textContent("#npop")).includes("Bagong booking mula kay Maria"), "technician dashboard pop-up shows the new booking");
  await shot("np-2-tech-popup");
  await p.waitForTimeout(11000);
  ok(!(await p.$("#toast")), "the floating banner hides itself so it does not block the screen");
  ok(await p.isVisible("#npop") && await p.$eval("#bell", e => e.classList.contains("ring")), "dashboard pop-up and bell stay until the technician looks");
  await shot("np-3-tech-still");
  await p.click("#bell"); await p.waitForTimeout(250); await p.click("#nx");
  ok(!(await p.$("#npop")) && !(await p.$eval("#bell", e => e.classList.contains("ring"))), "opening the bell stops it and clears the pop-up");
  await p.click("#lo"); await p.waitForTimeout(300);
  ok(!(await p.$("#npop")), "pop-up is gone after log out");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
