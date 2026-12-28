// Test ng 120: Mechanic na serbisyo, naka-off muna; bubukas lang kapag in-ON ng admin.
// Patakbuhin: node tests/mechanic.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { openCats, pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila", geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
  });
  await p.clock.install();
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: [], cert_type: null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("boss", "admin", "Admin"), P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning"] }));
    ["maria", "boss", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 });
    __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const signup = async (pk, name, email) => {
    if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) }
    await p.click("[data-m=signup]"); await p.click(`[data-pk=${pk}]`); await p.waitForTimeout(150);
    await p.fill("#f_n", name); await p.fill("#f_p", "917 555 " + "1234"); await p.fill("#f_e", email); await p.fill("#f_w", "password123");
    await p.fill("#f_a", "Quezon City"); await p.selectOption("#f_it", { index: 1 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } });
    await p.setInputFiles("#fd_vid", { name: "id.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
  };

  // 1) Naka-off: nakikita ng customer pero hindi mabu-book
  await login("maria@test.com");
  const mi = await p.evaluate(() => CAT.findIndex(c => c.k == "Mechanic"));
  ok((await p.$$eval(".cat.soon", b => b.filter(x => x.disabled).map(x => x.textContent))).some(s => s.includes("Mechanic")), "customer sees Mechanic as Soon to open");
  ok(!(await p.$(`.cat[data-c="${mi}"]`)), "customer cannot open Mechanic");
  ok(await p.evaluate(() => { const c = CAT.find(c => c.k == "Mechanic"); cartAdd(c, c.g[0][1][0]); return CART.length == 0 }), "Mechanic cannot be added to the cart");
  await openCats(p); await p.locator(".cat.soon", { hasText: "Mechanic" }).scrollIntoViewIfNeeded(); await shot("mc-1-cust-soon", false);

  // 2) Sign-up: sarado rin ang Mechanic
  await p.click("#lo"); await p.waitForTimeout(250); await p.click("[data-m=signup]"); await p.waitForTimeout(250);
  ok(!(await p.$("[data-pk=mechanic]")) && (await p.textContent("#pvc")).includes("Mechanic Soon to open"), "Mechanic sign-up is closed while the service is off");
  ok(await p.isVisible("[data-pk=housekeeper]") && await p.isVisible("[data-pk=groomer]"), "Housekeeping and Pet Groomer sign-up unchanged");
  await shot("mc-2-signup-soon");

  // 3) Admin: may switch na OFF, at doon binubuksan
  await p.click("[data-m=login]"); await login("boss@test.com"); await p.click("[data-t=sv]"); await p.waitForTimeout(250);
  ok(await p.getAttribute(`[data-svt="${mi}"]`, "aria-checked") == "false", "admin switch for Mechanic is OFF");
  await p.locator(`[data-svt="${mi}"]`).scrollIntoViewIfNeeded(); await shot("mc-3-admin-off", false);
  await p.click(`[data-ec="${mi}"]`); ok(await p.inputValue("select[data-f=m]") == "Mechanic", "admin editor assigns Mechanic jobs to mechanics");
  await p.click(`[data-svt="${mi}"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !__DB.settings.find(s => s.key == "catalog").value.find(c => c.k == "Mechanic").off), "admin can turn Mechanic ON");

  // 4) Kapag ON na (bagong bukas ng app): mabu-book at puwede nang mag-sign up
  await p.evaluate(() => { CATM = null; CAT = cl(DEFCAT); PVTRY = false });
  await signup("mechanic", "Ramon Diaz", "ramon@test.com");
  ok(!/Aircon/.test(await p.textContent(".pguide")), "mechanic sign-up shows only the mechanic rate guide");
  await p.click("#go"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => { const x = __DB.profiles.find(x => x.name == "Ramon Diaz"); return x && x.role == "technician" && x.services.join() == "Mechanic" }), "mechanic account saved with Mechanic only");
  await login("maria@test.com"); await pickCat(p, `.cat[data-c="${mi}"]`); await p.waitForTimeout(250);
  ok((await p.$$(".svc .sim svg")).length == 25, "all 25 mechanic prices show with pictures");
  await shot("mc-4-cust-on");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
