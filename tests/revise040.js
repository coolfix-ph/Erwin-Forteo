// Test ng 040: naka-pin na paalala, oras ng schedule (4 na slot), Soon to open, check-up 600, larawan at bagong presyo ng washing machine.
// Patakbuhin: node tests/revise040.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { openCats, pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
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
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"),
      P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair", "Washing machine", "CCTV", "Internet"] }),
      P("ana", "technician", "Ana Cruz", { services: ["Aircon cleaning", "CCTV"], lat: 14.70, lng: 121.07 }),
      P("rico", "technician", "Rico Santos", { services: ["Aircon cleaning", "Internet"], lat: 14.66, lng: 121.02 }),
      P("ben", "technician", "Ben Dela Paz", { services: ["Aircon cleaning", "CCTV"], lat: 14.45, lng: 121.05 }));
    ["maria", "jun", "ana", "rico", "ben"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    ["jun", "ana", "rico", "ben"].forEach(t => __DB.wallets.push({ tech_id: t, balance: 1000 }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
    // Huling aircon cleaning ni Maria kay Jun: 4 na buwan na ang nakaraan.
    const old = new Date(Date.now() - 125 * 864e5).toISOString();
    __DB.bookings.push({ id: 900, code: "CF-0900", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Window Non-Inverter 1.0 HP ×2", items: { cart: [{ c: "Aircon cleaning", n: "Window Non-Inverter 1.0 HP", q: 2 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Natapos", amt: 1800, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: 1800, rate: 20, created_at: old, updated_at: old, done_at: old, warranty_of: null, q_status: "wala", rating: 5 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const catIdx = t => p.evaluate(t => CAT.findIndex(c => c.t == t), t);
  const openCat = async t => { await p.evaluate(() => { cat = null; home() }); await pickCat(p, `.cat[data-c="${await catIdx(t)}"]`); await p.waitForTimeout(200) };
  await login("maria@test.com");

  // 1) Naka-pin na gumagalaw na paalala
  ok(await p.isVisible("#pinb"), "customer home shows the pinned reminder banner");
  const pin = await p.textContent("#pinb");
  ok(pin.includes("Labor lang") && pin.includes("parking") && pin.includes("ipalinis ulit") && pin.includes("₱350"), "banner lists the reminders (labor, parking/PMO, cleaning, ladder)");
  ok(await p.evaluate(() => getComputedStyle(document.querySelector(".pinm")).animationName == "mq" && getComputedStyle($("pinb")).position == "sticky"), "banner scrolls (marquee) and is sticky");
  ok(await p.evaluate(() => document.querySelectorAll(".attn").length >= 2), "paalala boxes are highlighted");
  await p.evaluate(() => $("panel").scrollIntoView()); await shot("rx-1-pinned-banner", false);
  await openCats(p); await p.evaluate(() => document.querySelector(".cats").scrollIntoView({ block: "center" })); await p.waitForTimeout(300);
  ok(await p.evaluate(() => { const r = $("pinb").getBoundingClientRect(); return r.top >= -1 && r.top < 5 }), "banner stays pinned at the top while scrolling");
  await shot("rx-2-pinned-scroll-soon", false);

  // 2) Soon to open
  const soon = await p.$$eval(".cat.soon", b => b.map(x => x.textContent));
  ok(soon.length == 10 && ["Civil Works", "TV Technician", "Laptop/Computer Repair", "Water Heater Technician", "Cellphone Technician", "CCTV Technician", "Internet Technician", "Mechanic", "Housekeeping/Cleaner", "Pet Grooming"].every(t => soon.some(s => s.includes(t))) && soon.every(s => s.includes("Soon to open")), "10 services are off with Soon to open");
  ok(await p.evaluate(() => [...document.querySelectorAll(".cat.soon")].every(b => b.disabled)), "off services cannot be tapped");
  ok(await p.evaluate(() => { cartAdd(CAT.find(c => c.k == "CCTV"), ["x", 1]); return CART.length == 0 }), "off services cannot be added to the cart");

  // 3) Check-up / Diagnosis 600
  const ar = await p.evaluate(() => CAT.find(c => c.k == "Aircon repair").g[0][1]), rr = await p.evaluate(() => CAT.find(c => c.k == "Ref repair").g[0][1]);
  ok(ar[0][0] == "Check-up / Diagnosis" && ar[0][1] == 600 && !ar.some(x => /Initial|^Diagnosis$/.test(x[0])), "aircon repair: one Check-up / Diagnosis at 600");
  ok(rr.length == 1 && rr[0][1] == 600, "ref repair: Check-up / Diagnosis 600");
  await openCat("Aircon Repair"); await p.evaluate(() => scrollTo(0, $("cb").getBoundingClientRect().top + scrollY - 60)); await shot("rx-3-aircon-repair-600", false);

  // 4) Larawan at presyo
  await openCat("Aircon Cleaning");
  ok(await p.evaluate(() => document.querySelectorAll(".svc svg").length >= 10), "aircon cleaning items have pictures");
  await p.evaluate(() => scrollTo(0, $("cb").getBoundingClientRect().top + scrollY - 60)); await shot("rx-4-aircon-cleaning-images", false);
  await openCat("Refrigerator Cleaning"); await p.evaluate(() => scrollTo(0, $("cb").getBoundingClientRect().top + scrollY - 60)); await shot("rx-5-ref-images", false);
  await openCat("Washing Machine");
  const wm = await p.textContent("#panel");
  ok(["Check-up / diagnosis", "₱800", "₱4,500", "₱7,500", "System reprocess", "₱5,000", "Deep cleaning: top load automatic", "Deep cleaning: front load automatic", "₱3,500", "declogging", "₱4,000"].every(x => wm.includes(x)), "washing machine has the new prices");
  await shot("rx-6-washing-machine");
  await p.click('.sv[data-g="1"][data-x="1"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => CART.length == 1 && CART[0].p == 4500), "adding top load cleaning puts 4,500 in the cart");

  // 5) Oras ng schedule
  await p.click("#bkgo"); await p.waitForTimeout(400);
  ok(await p.isVisible("#ad"), "booking form opens");
  const lad = await p.textContent("#panel"); ok(lad.includes("Ladder") && lad.includes("₱350"), "ladder option is 350");
  const days = await p.$$("#sc [data-day]:not([disabled])"); await days[1].click(); await p.waitForTimeout(250);
  const sl = await p.$$eval("#sc [data-tm]", b => b.map(x => x.textContent.trim()).filter(t => !/Ngayon/.test(t)));
  ok(JSON.stringify(sl) == JSON.stringify(["6–9 AM", "9 AM–12 PM", "12–3 PM", "3–5 PM"]), "4 time slots: " + sl.join(", "));
  await p.click('#sc [data-tm]:not([data-tm="now"])'); await p.waitForTimeout(200);
  ok((await p.textContent("#scw")).includes("6–9 AM"), "chosen slot shows as 6–9 AM");
  await p.evaluate(() => $("sc").scrollIntoView({ block: "center" })); await shot("rx-7-schedule-slots", false);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const nb = await p.evaluate(() => __DB.bookings.at(-1));
  ok(nb.sched_at && new Date(nb.sched_at).toLocaleString("en-US", { timeZone: "Asia/Manila", hour: "numeric", hour12: false }) == "06", "booking saved with 6 AM start");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
