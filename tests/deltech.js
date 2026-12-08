// Test: binubura ng admin ang technician na hindi naaprubahan para makapag-sign up ulit.

// Patakbuhin: node tests/services.js   (SHOTS=folder para mag-save ng screenshots)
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
    const T = (id, name, ds, x = {}) => { __DB.profiles.push({ ...base, id, name, email: id + "@test.com", doc_status: ds, online: false, ...x }); __users.push({ id, email: id + "@test.com", password: "password123" }) };
    T("rej", "Pedro Tinanggihan", "tinanggihan", { doc_note: "Malabo ang ID", docs: { vid: { path: "rej/vid.jpg", name: "id.jpg" }, nc2: { path: "rej/nc2.jpg", name: "nc2.jpg" } } });
    T("half", "Ana Kulang", "kulang", { docs: {} });
    T("busy", "Carlo May Booking", "tinanggihan", { docs: {} });
    __DB.bookings.push({ id: 77, code: "CF-1077", customer_id: "maria", tech_id: "busy", cust_name: "Maria Reyes", tech_name: "Carlo May Booking", svc: "Aircon Cleaning", address: "QC", amt: 900, booking_fee: 49, discount: 0, status: "Kinansela", created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  });
  // mga file ng tinanggihan
  await p.evaluate(async () => { const s = sb.storage.from("tech-docs"); await s.upload("rej/vid.jpg", new Blob(["x"])); await s.upload("rej/nc2.jpg", new Blob(["y"])) });

  await login("admin@test.com");
  await p.click("[data-t=rq]"); await p.waitForTimeout(250);
  await p.click("[data-rf=Lahat]"); await p.waitForTimeout(250);
  ok(await p.isVisible("[data-del=rej]") && await p.isVisible("[data-del=half]"), "unapproved technicians have a Burahin button");
  ok(!(await p.isVisible("[data-del=jun]")), "approved technician has no Burahin button");
  await p.click("[data-rf=tinanggihan]"); await p.waitForTimeout(250);
  await p.click("[data-del=rej]"); await p.waitForTimeout(200);
  ok((await p.textContent("#del-rej")).includes("Hindi na ito maibabalik"), "asks for confirmation first");
  await shot("del-1-confirm", false);
  await p.click("#del-rej [data-dx]"); ok(await p.isHidden("#del-rej"), "Huwag cancels");
  ok(await p.evaluate(() => __DB.profiles.some(x => x.id == "rej")), "nothing deleted on cancel");
  await p.click("[data-del=rej]"); await p.click("#del-rej [data-dok]"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => !__DB.profiles.some(x => x.id == "rej") && !__users.some(x => x.id == "rej")), "account and login are deleted");
  ok(await p.evaluate(async () => (await sb.storage.from("tech-docs").list("rej")).data.length == 0), "uploaded documents are deleted");
  ok((await p.textContent("#auth")).includes("Nabura na ang account ni Pedro"), "shows deleted confirmation");
  await shot("del-2-done", false);

  // may booking: hindi pwedeng burahin
  await p.click("[data-del=busy]"); await p.waitForTimeout(200);
  ok((await p.textContent("#del-busy")).includes("May booking na") && !(await p.isVisible("#del-busy [data-dok]")), "technician with bookings cannot be deleted");

  // makakapag-sign up ulit gamit ang parehong email
  ok(await p.evaluate(() => !__users.some(u => u.email == "rej@test.com")), "same email is free to sign up again");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
