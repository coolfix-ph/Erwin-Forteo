// Test: makikita ng technician ang contact number ng customer na nag-book sa kanya (045).

// Patakbuhin: node tests/custphone.js   (SHOTS=folder para mag-save ng screenshots)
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
  // Aktibong booking ni Maria kay Jun, at isang tapos na booking ni Ana (hindi na dapat makita ang number).
  await p.evaluate(() => {
    const r = __DB.profiles.find(x => x.id == "maria"); __DB.profiles.push({ ...r, id: "ana", name: "Ana Cruz", phone: "09998887777", email: "ana@test.com" });
    const B = (id, cust, name, status) => ({ id, code: "CF-" + (1000 + id), customer_id: cust, tech_id: "jun", cust_name: name, tech_name: "Jun Bautista", cust_phone: "", svc: "Cellphone repair: Battery replacement", address: "12 Mabini St, Quezon City", sched: "Ngayon", amt: 800, status, discount: 0, promo: "", warranty_of: null, cust_note: "", plan_id: null, rate: 20, extra_amt: 0, extra_note: "", q_status: "wala", q_amt: null, q_note: "", final_amt: null, commission: null, rating: null, review: "", created_at: new Date().toISOString(), updated_at: new Date().toISOString(), site: "bahay", pmo: "wala", pmo_fee: 0, booking_fee: 49 });
    __DB.bookings.push(B(901, "maria", "Maria Reyes", "Bago"), B(902, "ana", "Ana Cruz", "Natapos"));
  });
  await login("jun@test.com"); await p.waitForTimeout(400);
  const card = await p.textContent("#job-901");
  ok(card.includes("09171234567"), "technician sees the booked customer's number");
  ok(await p.getAttribute("#job-901 a.callb", "href") == "tel:09171234567", "number is a tap-to-call link");
  ok(!(await p.textContent("#auth")).includes("09998887777"), "number of a finished booking stays hidden");
  ok(await p.evaluate(() => !("phone" in (__DB.bookings.find(b => b.id == 901) || {}))), "phone is not copied into the booking row");
  await p.evaluate(() => document.getElementById("job-901").scrollIntoView({ block: "start" }));
  await shot("cp-1-tech-call", false);
  // Pagka-cancel, hindi na lalabas ulit pag nag-refresh
  await p.evaluate(() => { CPH = {}; __DB.bookings.find(b => b.id == 901).status = "Kinansela" });
  ok(await p.evaluate(async () => (await sb.rpc("tech_job_phones")).data.length == 0), "no number once the booking is cancelled");
  // Ibang technician: walang makikitang number
  await p.evaluate(() => { const r = __DB.profiles.find(x => x.id == "jun"); __DB.profiles.push({ ...r, id: "leo", name: "Leo Santos", email: "leo@test.com" }); __users.push({ id: "leo", email: "leo@test.com", password: "password123" }); __DB.wallets.push({ tech_id: "leo", balance: 1000 }); __DB.bookings.find(b => b.id == 901).status = "Bago" });
  await login("leo@test.com"); await p.waitForTimeout(400);
  ok(await p.evaluate(async () => (await sb.rpc("tech_job_phones")).data.length == 0), "another technician cannot get the number");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
