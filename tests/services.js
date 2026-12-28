// Test ng mga bagong serbisyo: washing machine, electrician, plumber, civil works, TV, computer, water heater, cellphone.

// Patakbuhin: node tests/services.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { openCats, pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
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
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800); await p.evaluate(() => { CAT.forEach(c => delete c.off); if (VIEW == "home") home() }) }; // 040: buksan muna ang mga "Soon to open" para masubok
  const catIdx = t => p.evaluate(t => CAT.findIndex(c => c.t == t), t);

  // 1) Sign-up ng technician: may bagong specialty
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(200);
  const chips = await p.textContent("#auth");
  ok(["Washing machine", "Electrician", "Plumber", "Civil works", "TV repair", "Computer repair", "Water heater", "Cellphone repair"].every(x => chips.includes(x)), "technician sign-up lists the 8 new specialties");
  await shot("svc-1-tech-signup", false);
  await p.click("[data-m=login]"); await p.waitForTimeout(150);

  // 2) Customer: bagong kategorya sa home
  await login("maria@test.com");
  const home = await p.textContent("#panel");
  ok(["Washing Machine", "Electrician", "Plumber", "Civil Works", "TV Technician", "Laptop/Computer Repair", "Water Heater Technician", "Cellphone Technician"].every(x => home.includes(x)), "home lists the new categories");
  await openCats(p); await p.evaluate(() => document.querySelector(".cats").scrollIntoView());
  await shot("svc-2-home-categories");

  // 3) Civil works: tiles kada sqm
  await pickCat(p, `.cat[data-c="${await catIdx("Civil Works")}"]`); await p.waitForTimeout(200);
  ok((await p.textContent("#panel")).includes("Labor lang. Hindi kasama ang parts o materials na bibilhin"), "category shows labor-only note");
  await p.click('.sv[data-g="0"][data-x="2"]'); await p.waitForTimeout(200);
  await p.fill(".qn", "45"); await p.dispatchEvent(".qn", "change"); await p.waitForTimeout(250);
  ok((await p.textContent("#cart")).includes("₱20,250") && (await p.textContent("#cart")).includes("kada sqm"), "45 sqm of tiles = ₱20,250");
  await shot("svc-3-tiles-sqm");
  ok(await p.evaluate(() => autoList().some(t => t.n == "Jun Bautista")), "civil works technician is available");
  await p.click("#bkgo"); await p.waitForTimeout(300); await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const t1 = await p.evaluate(() => __DB.bookings.at(-1)); ok(t1 && t1.items.cart[0].q == 45 && /×45/.test(t1.svc), "booking saved with 45 sqm");

  // 4) Cellphone: FRP bypass, kailangan ng proof of ownership
  await p.click("#bh"); await p.waitForTimeout(200); if (await p.isVisible("#cb")) { await p.click("#cb"); await p.waitForTimeout(150) }
  await pickCat(p, `.cat[data-c="${await catIdx("Cellphone Technician")}"]`); await p.waitForTimeout(200);
  const frp = await p.evaluate(() => CAT.find(c => c.t == "Cellphone Technician").g[0][1].findIndex(x => /FRP/.test(x[0])));
  await p.click(`.sv[data-g="0"][data-x="${frp}"]`); await p.click("#bkgo"); await p.waitForTimeout(300);
  ok(await p.isVisible("#own"), "FRP bypass asks for proof of ownership");
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(300);
  ok((await p.textContent("#be")).includes("may-ari"), "cannot book FRP without confirming ownership");
  await p.check("#own"); await shot("svc-4-frp-proof");
  await p.click("#bk"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings.at(-1).own_proof === true && /FRP/.test(__DB.bookings.at(-1).svc)), "FRP booking saved with ownership confirmed");

  // 5) Technician: paalala sa FRP
  await login("jun@test.com");
  ok((await p.textContent("#auth")).includes("proof of ownership"), "technician is told to check proof of ownership");
  await shot("svc-5-tech-frp");

  // 6) Rate guide
  await login("maria@test.com"); await p.click("[data-t=rg]"); await p.waitForTimeout(300);
  const rg = await p.textContent("#auth"); ok(rg.includes("Septic tank siphoning (malabas) (kada tangke)") && rg.includes("₱12,000"), "rate guide lists the new services");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
