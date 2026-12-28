// Test: live na lokasyon ng technician habang Online (hindi naiiwan sa bahay ang pin).
// Patakbuhin: node tests/liveloc.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  // Nasa Makati ang technician ngayon, pero naka-save pa ang bahay niya sa Quezon City.
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block", geolocation: { latitude: 14.5547, longitude: 121.0244 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now()); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.676, lng: 121.0437, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista"));
    ["maria", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(1200) };
  const jun = () => p.evaluate(() => { const j = __DB.profiles.find(x => x.id == "jun"); return { lat: j.lat, lng: j.lng } });

  // 1) Naka-Online na si Jun mula kahapon. Pagbukas niya ng app, dapat lumipat agad ang pin sa kinaroroonan niya.
  ok((await jun()).lat == 14.676, "stale home pin before opening the app");
  await login("jun@test.com");
  let j = await jun(); ok(Math.abs(j.lat - 14.5547) < 1e-6 && Math.abs(j.lng - 121.0244) < 1e-6, "opening the app while Online moves the pin to where the tech is now");
  ok((await p.textContent("#ol")).includes("Sumusunod sa iyo ang lokasyon mo"), "Online bar says the location follows the tech");
  await shot("ll-1-tech-online");

  // 2) Maliit na galaw (mga 20 m): hindi na kailangang i-save.
  await p.waitForTimeout(31000);
  await ctx.setGeolocation({ latitude: 14.5549, longitude: 121.0244 }); await p.waitForTimeout(800);
  j = await jun(); ok(Math.abs(j.lat - 14.5547) < 1e-6, "a 20 m move is not saved");

  // 3) Lumipat siya sa Pasig (mahigit 100 m): na-update ang lokasyon.
  await ctx.setGeolocation({ latitude: 14.5764, longitude: 121.0851 }); await p.waitForTimeout(800);
  j = await jun(); ok(Math.abs(j.lat - 14.5764) < 1e-6 && Math.abs(j.lng - 121.0851) < 1e-6, "moving to another area updates the location");

  // 4) Offline: tumitigil ang pagsunod sa lokasyon.
  await p.click("#ol"); await p.waitForTimeout(600);
  ok(await p.evaluate(() => watchId == null), "going Offline stops location tracking");
  await ctx.setGeolocation({ latitude: 14.60, longitude: 121.10 }); await p.waitForTimeout(800);
  j = await jun(); ok(Math.abs(j.lat - 14.5764) < 1e-6, "no updates while Offline");
  // Online ulit: kinukuha agad ang bagong lokasyon.
  await p.click("#ol"); await p.waitForTimeout(800);
  j = await jun(); ok(Math.abs(j.lat - 14.60) < 1e-6, "going Online again takes the current location");
  ok(await p.evaluate(() => watchId != null), "tracking restarts when Online");
  await ctx.setGeolocation({ latitude: 14.5764, longitude: 121.0851 }); await p.waitForTimeout(31500);
  j = await jun(); ok(Math.abs(j.lat - 14.5764) < 1e-6, "keeps following after going Online again");

  // 5) Customer sa Pasig: malapit na si Jun (hindi na sa QC na bahay niya).
  await login("maria@test.com");
  await p.evaluate(() => { C = { lat: 14.5790, lng: 121.0860 }; CK = true; TECHS.forEach(place); home() }); await p.waitForTimeout(300);
  const d = await p.evaluate(() => dist(TECHS.find(t => t.id == "jun")));
  ok(d < 1, "customer in Pasig sees Jun less than 1 km away (" + d.toFixed(2) + " km)");
  await pickCat(p, `.cat[data-c="${await p.evaluate(() => CAT.findIndex(c => c.t == "Aircon Cleaning"))}"]`); await p.waitForTimeout(200);
  await p.click('.sv[data-g="0"][data-x="0"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => (autoList()[0] || {}).id == "jun"), "Jun is the nearest technician the app picks for the customer in Pasig");
  await p.click("#bkgo"); await p.waitForTimeout(300); ok(await p.evaluate(() => VIEW == "pick" && sel.id == "jun"), "I-book ngayon picks Jun");
  await shot("ll-2-cust-near");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
