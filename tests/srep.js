// Test ng service report: gagawin ng technician, makikita ng customer, admin at company.

// Patakbuhin: node tests/services.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block", acceptDownloads: true }); const p = await ctx.newPage();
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
  const PNG = fs.readFileSync(path.join(__dirname, "fixtures", "nc2.png"));
  await p.evaluate(() => {
    const T = new Date().toISOString(), co = __DB.profiles.find(x => x.id == "maria");
    __DB.profiles.push({ ...co, id: "acme", role: "company", name: "Acme Owner", email: "acme@test.com" }); __users.push({ id: "acme", email: "acme@test.com", password: "password123" });
    __DB.companies.push({ id: "acme", name: "Acme Aircon Services", reg_no: "DTI-1", addr: "QC", status: "aprubado", note: "", created_at: T });
    const j = __DB.profiles.find(x => x.id == "jun"); Object.assign(j, { company_id: "acme", company_name: "Acme Aircon Services", company_ok: true, company_since: T, services: ["Aircon cleaning"] });
    const B = (id, status, x = {}) => ({ id, code: "CF-" + (1000 + id), customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Split 1.0 HP", address: "12 Mabini St, Quezon City", amt: 1300, booking_fee: 49, discount: 0, promo: "", status, created_at: T, updated_at: T, done_at: status == "Natapos" ? T : null, final_amt: status == "Natapos" ? 1300 : null, commission: status == "Natapos" ? 260 : null, site: "bahay", pmo: "wala", pmo_fee: 0, q_status: "wala", extra_amt: 0, warranty_of: null, ...x });
    __DB.bookings.push(B(51, "Dumating na"), B(52, "Natapos"));
  });

  // 1) Technician: gumawa ng report habang nasa customer
  await login("jun@test.com");
  ok(await p.isVisible("[data-srf='51']"), "active job at the customer has a service report button");
  ok((await p.textContent("#srbox")).includes("wala pang report"), "dashboard lists completed jobs without a report");
  await p.click("#job-51 [data-srf='51']"); await p.waitForTimeout(250);
  await p.click("#srsv"); ok((await p.textContent("#sre")).includes("nakita"), "findings are required");
  await p.fill("#sr1", "Madumi ang filter at evaporator, mahina ang lamig"); await p.fill("#sr2", "General cleaning ng indoor at outdoor unit, nilinis ang drain line");
  await p.fill("#sr3", "Wala"); await p.fill("#sr4", "Linisin ulit pagkalipas ng 3 buwan");
  await p.setInputFiles("input[data-k=before]", [{ name: "b1.png", mimeType: "image/png", buffer: PNG }, { name: "b2.png", mimeType: "image/png", buffer: PNG }]); await p.waitForTimeout(400);
  await p.setInputFiles("input[data-k=after]", [{ name: "a1.png", mimeType: "image/png", buffer: PNG }]); await p.waitForTimeout(400);
  ok(await p.locator("#srp-before img").count() == 2 && await p.locator("#srp-after img").count() == 1, "before and after photos preview");
  await p.click("#srp-before .srx >> nth=1"); ok(await p.locator("#srp-before img").count() == 1, "a photo can be removed before saving");
  await p.setInputFiles("input[data-k=before]", [{ name: "b3.png", mimeType: "image/png", buffer: PNG }]); await p.waitForTimeout(400);
  await shot("sr-1-form");
  await p.click("#srsv"); await p.waitForTimeout(800);
  const r = await p.evaluate(() => __DB.service_reports[0]);
  ok(r && r.booking_id == 51 && r.photos.length == 3 && r.photos.every(x => x.p.startsWith("jun/51/")), "report saved with photos in the technician's folder");
  ok((await p.textContent("#auth")).includes("Na-save ang service report"), "saved confirmation shown");
  ok((await p.textContent("#job-51")).includes("I-edit ang service report"), "button changes to edit after saving");

  // 2) Gumawa rin para sa natapos na trabaho, mula sa listahan
  await p.click("#srbox [data-srf='52']"); await p.waitForTimeout(250);
  await p.fill("#sr1", "Hindi lumalamig, madumi"); await p.fill("#sr2", "Nilinis at tinest"); await p.click("#srsv"); await p.waitForTimeout(600);
  ok((await p.textContent("#srbox")).includes("May report"), "completed job now shows May report");
  await shot("sr-2-tech-dash");
  await p.click("#srbox [data-srv='52']"); await p.waitForTimeout(400);
  ok((await p.textContent("#auth")).includes("Nakita / problema") && await p.isVisible("#sred"), "technician can view and edit the report");
  await p.click("#srbk"); await p.waitForTimeout(200);

  // 3) Customer: nakikita sa booking at may PDF
  await login("maria@test.com");
  await p.evaluate(() => { TRACK = TX.find(x => x.id == 51); TAB = "find"; show() }); await p.waitForTimeout(400);
  ok(await p.isVisible("#srv"), "customer sees the service report on the booking");
  await p.click("#srv"); await p.waitForTimeout(600);
  const pt = await p.textContent("#panel");
  ok(pt.includes("Madumi ang filter") && pt.includes("Linisin ulit") && pt.includes("Pagkatapos (after)"), "customer sees findings, recommendation and photos");
  ok(await p.evaluate(() => [...document.querySelectorAll("#panel img[data-srp]")].every(i => i.src.startsWith("blob:"))), "photos load from private storage");
  await shot("sr-3-customer");
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click("#srpdf")]);
  ok(/Service-Report-CF-1051\.pdf$/.test(dl.suggestedFilename()), "customer downloads the report as PDF");
  await p.click("#srbk"); await p.waitForTimeout(200); ok(await p.isVisible("#srv"), "back returns to the booking");

  // 4) Admin: may Report column sa Transaction
  await login("admin@test.com");
  await p.click("[data-t=tx]"); await p.waitForTimeout(300);
  ok(await p.locator("[data-srv]").count() == 2, "admin transactions list has report links");
  await p.click("[data-srv='51']"); await p.waitForTimeout(400);
  ok((await p.textContent("#auth")).includes("General cleaning ng indoor") && !(await p.isVisible("#sred")), "admin opens the report (read-only)");
  await p.click("#srbk"); await p.waitForTimeout(200); ok((await p.textContent("#auth")).includes("Mga transaction"), "admin back returns to transactions");

  // 5) Company: may Report column sa natapos na trabaho
  await login("acme@test.com");
  const ct = await p.textContent("#auth");
  ok(ct.includes("Report"), "company jobs table has a Report column");
  if (await p.locator("[data-srv='52']").count()) { await p.click("[data-srv='52']"); await p.waitForTimeout(400); ok((await p.textContent("#auth")).includes("Hindi lumalamig"), "company opens the technician's report"); await shot("sr-4-company") }
  else ok(false, "company sees report link for job 52");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
