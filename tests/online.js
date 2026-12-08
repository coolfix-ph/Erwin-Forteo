// Test: hindi "patay" ang Online button ng technician.
//  * Kapag hindi pa pwedeng mag-online, sinasabi kung bakit sa ilalim mismo ng button (hindi na disabled at tahimik).
//  * Kapag hindi sumasagot ang GPS (nakabinbin ang permiso), hindi naiipit ang button: nag-o-online pa rin pagkalipas ng taning.
//  * Kapag tinanggihan ng server, nasa ilalim ng button ang dahilan.
// Patakbuhin: node tests/online.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 400, height: 860 }, deviceScaleFactor: 2, serviceWorkers: "block", hasTouch: true, isMobile: true }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    // GPS na hindi kailanman sumasagot (hal. hindi nasagot ang tanong sa permiso sa WebView).
    const g = { getCurrentPosition() { window.__GPSCALLS = (window.__GPSCALLS || 0) + 1 }, watchPosition() { return 1 }, clearWatch() { } };
    Object.defineProperty(navigator, "geolocation", { get: () => g });
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, name, x = {}) => ({ id, role: "technician", name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: ["Aircon cleaning"], cert_type: null, docs: { vid: { path: "v" } }, doc_status: "aprubado", doc_note: "", online: false, lat: 14.676, lng: 121.0437, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, acct_status: "active", acct_note: "", avail: {}, ...x });
    __DB.profiles.push(P("jun", "Jun Bautista"), P("leo", "Leo Santos", { doc_status: "sinusuri" }));
    ["jun", "leo"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }, { tech_id: "leo", balance: 1000 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(1200) };

  // 1) Naghihintay pa ng apruba: pwedeng pindutin at sinasabi kung bakit.
  await login("leo@test.com");
  ok(await p.evaluate(() => !document.getElementById("ol").disabled) && (await p.getAttribute("#ol", "aria-disabled")) == "true", "locked Online button can still be tapped (aria-disabled, not disabled)");
  await p.tap("#ol", { force: true }); await p.waitForTimeout(300);
  ok((await p.textContent("#olm")).includes("Hinihintay pa ang pag-apruba ng admin"), "tapping it shows why, right under the button");
  ok(await p.evaluate(() => !__DB.profiles.find(x => x.id == "leo").online), "the technician stays offline");
  await shot("ol-1-locked-why");

  // 2) Pwede nang mag-online pero hindi sumasagot ang GPS: hindi naiipit.
  await login("jun@test.com");
  ok((await p.getAttribute("#ol", "aria-disabled")) == null, "approved technician's button is not locked");
  await p.tap("#ol"); await p.waitForTimeout(500);
  ok((await p.textContent("#ol")).includes("Kinukuha ang lokasyon mo"), "button shows it is getting the location");
  await p.evaluate(() => document.getElementById("ol").click()); await p.waitForTimeout(200);
  ok(await p.evaluate(() => window.__GPSCALLS == 1), "a second tap while waiting does not start another request");
  await p.waitForTimeout(12500);
  ok((await p.textContent("#ol")).includes("Online ka") && await p.evaluate(() => __DB.profiles.find(x => x.id == "jun").online), "technician goes online even if the GPS never answers");
  ok((await p.textContent("#olm")).includes("hindi makuha ang lokasyon"), "and is told to turn on Location, next to the button");
  await shot("ol-2-no-gps-online");

  // 3) Tinanggihan ng server: nasa ilalim ng button ang dahilan.
  await p.tap("#ol"); await p.waitForTimeout(400);
  ok((await p.textContent("#ol")).includes("Offline ka"), "technician can go offline");
  await p.evaluate(() => { __DB.settings.push({ key: "wallet_required", value: true }); __DB.wallets.find(x => x.tech_id == "jun").balance = 0 });
  await p.tap("#ol"); await p.waitForTimeout(13000);
  ok((await p.textContent("#olm")).includes("Hindi ka na-online") && (await p.textContent("#ol")).includes("Offline ka"), "a server refusal is shown right under the button");
  ok((await p.getAttribute("#ol", "class")).indexOf("wait") < 0, "button is usable again after the refusal");
  await shot("ol-3-server-refused");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
