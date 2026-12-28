// Test ng 119: Housekeeping at Pet Grooming na serbisyo, at sign-up bilang Housekeeping / Pet Groomer.
// Patakbuhin: node tests/housekeep.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat, openCats } = require("./cats");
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
    await p.fill("#f_n", name); await p.fill("#f_p", "917 555 " + (pk == "housekeeper" ? "1234" : "5678")); await p.fill("#f_e", email); await p.fill("#f_w", "password123");
    await p.fill("#f_a", "Quezon City"); await p.selectOption("#f_it", { index: 1 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } });
    await p.setInputFiles("#fd_vid", { name: "id.png", mimeType: "image/png", buffer: Buffer.from(PNG, "base64") });
  };

  // 0) 121: naka-off muna ang dalawa: hindi mabu-book, sarado ang sign-up, at sa Admin → Serbisyo binubuksan
  await login("maria@test.com");
  const off = await p.$$eval(".cat.soon", b => b.filter(x => x.disabled).map(x => x.textContent));
  ok(off.some(s => s.includes("Housekeeping/Cleaner")) && off.some(s => s.includes("Pet Grooming")), "both start as Soon to open for the customer");
  ok(await p.evaluate(() => { ["Housekeeping", "Pet grooming"].forEach(k => { const c = CAT.find(c => c.k == k); cartAdd(c, c.g[0][1][0]) }); return CART.length == 0 }), "neither can be added to the cart while off");
  if (SHOTS) { await openCats(p); await p.locator(".cat.soon", { hasText: "Housekeeping/Cleaner" }).evaluate(e => e.scrollIntoView()); await shot("hk-0-cust-soon", false) }
  await p.click("#lo"); await p.waitForTimeout(250); await p.click("[data-m=signup]"); await p.waitForTimeout(250);
  const pvc = await p.textContent("#pvc");
  ok(!(await p.$("[data-pk=housekeeper]")) && !(await p.$("[data-pk=groomer]")) && pvc.includes("Housekeeping/Cleaner Soon to open") && pvc.includes("Pet Groomer Soon to open"), "both sign-ups are closed while off");
  await p.click("[data-m=login]"); await login("boss@test.com"); await p.click("[data-t=sv]"); await p.waitForTimeout(250);
  const ix = await p.evaluate(() => ["Housekeeping", "Pet grooming"].map(k => CAT.findIndex(c => c.k == k)));
  for (const i of ix) ok(await p.getAttribute(`[data-svt="${i}"]`, "aria-checked") == "false", "admin switch is OFF: " + i);
  if (SHOTS) { await p.locator(`[data-svt="${ix[0]}"]`).evaluate(e => e.scrollIntoView()); await shot("hk-0-admin-off", false) }
  for (const i of ix) { await p.click(`[data-svt="${i}"]`); await p.waitForTimeout(300) }
  ok(await p.evaluate(() => { const v = __DB.settings.find(s => s.key == "catalog").value; return ["Housekeeping", "Pet grooming"].every(k => !v.find(c => c.k == k).off) }), "admin can turn both ON");

  // 1) Customer (naka-ON na): makikita ang Housekeeping at Pet Grooming, may larawan at presyo
  await login("maria@test.com");
  const cats = await p.$$eval(".cat", b => b.map(x => x.textContent));
  ok(cats.some(s => s.includes("Housekeeping")) && cats.some(s => s.includes("Pet Grooming")), "customer sees Housekeeping and Pet Grooming");
  const hk = await p.evaluate(() => CAT.findIndex(c => c.k == "Housekeeping")), pg = await p.evaluate(() => CAT.findIndex(c => c.k == "Pet grooming"));
  ok(await p.$eval(`[data-c="${hk}"]`, e => !!e.querySelector(".cim svg")) && await p.$eval(`[data-c="${pg}"]`, e => !!e.querySelector(".cim svg")), "both have an image icon");
  if (SHOTS) { await p.locator(`[data-c="${hk}"]`).evaluate(e => e.scrollIntoView()); await shot("hk-1-cust-home", false) }
  await pickCat(p, `[data-c="${hk}"]`); await p.waitForTimeout(250);
  ok((await p.$$(".svc .sim svg")).length >= 20, "housekeeping prices show with pictures");
  await shot("hk-2-cust-housekeeping");
  await p.click("#cb"); await p.waitForTimeout(200); await pickCat(p, `[data-c="${pg}"]`); await p.waitForTimeout(250);
  ok((await p.textContent("#panel")).includes("Full grooming: small dog"), "pet grooming prices show");
  await shot("hk-3-cust-pet-grooming");

  // 2) Admin: nasa Serbisyo (on/off at presyo) at Rate guide
  await login("boss@test.com");
  await p.click("[data-t=sv]"); await p.waitForTimeout(250);
  const sv = await p.textContent("#auth");
  ok(sv.includes("Housekeeping") && sv.includes("Pet Grooming"), "admin Serbisyo tab lists both services");
  await shot("hk-4-admin-serbisyo");
  await p.click("[data-t=rg]"); await p.waitForTimeout(250);
  ok((await p.textContent("#auth")).includes("Sofa shampoo: 3-seater"), "admin Rate guide includes the new prices");

  // 3) Sign-up: Housekeeping at Pet Groomer katabi ng Technician
  await p.click("#lo"); await p.waitForTimeout(250);
  await p.click("[data-m=signup]"); await p.waitForTimeout(150);
  const chips = await p.$$eval("[data-r]", b => b.map(x => x.textContent.trim()));
  ok(chips.slice(0, 4).join("|") == "Customer|Technician|Housekeeping/Cleaner|Pet Groomer", "sign-up chips: Customer, Technician, Housekeeping, Pet Groomer");
  await signup("housekeeper", "Liza Ramos", "liza@test.com");
  const g = await p.textContent(".pguide");
  ok(g.includes("Rate guide para sa Housekeeping") && g.includes("Studio o 1BR condo") && !/Aircon|grooming/i.test(g), "housekeeper sign-up shows the housekeeping rate guide only");
  ok(!(await p.$("[data-v]")), "no technician service picker for a housekeeper");
  await shot("hk-5-signup-housekeeping");
  await p.click("#go"); await p.waitForTimeout(800);
  const liza = await p.evaluate(() => { const x = __DB.profiles.find(x => x.name == "Liza Ramos"); return x && { ...x } });
  ok(liza && liza.role == "technician" && liza.services.join() == "Housekeeping", "housekeeper account saved with Housekeeping only");
  ok((await p.textContent("#who")).includes("Housekeeper/Cleaner"), "header says Housekeeper");
  await p.click("[data-t=rg]"); await p.waitForTimeout(250);
  const rg = await p.textContent("#auth");
  ok(rg.includes("Rate guide para sa") && rg.includes("Deep cleaning: 2BR") && !/Aircon|Split|Pet Grooming|Iba pang singil/.test(rg), "housekeeper's Rate guide is for housekeeping only");
  await shot("hk-6-housekeeper-rate-guide");

  await signup("groomer", "Paolo Lim", "paolo@test.com");
  ok((await p.textContent(".pguide")).includes("Rate guide para sa Pet Groomer"), "pet groomer sign-up shows the grooming rate guide");
  await shot("hk-7-signup-pet-groomer");
  await p.click("#go"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.name == "Paolo Lim").services.join() == "Pet grooming"), "pet groomer saved with Pet grooming only");
  await p.click("[data-t=rg]"); await p.waitForTimeout(250);
  const rg2 = await p.textContent("#auth");
  ok(rg2.includes("Full grooming: pusa") && !/Aircon|Housekeeping|Sofa/.test(rg2), "pet groomer's Rate guide is for pet grooming only");

  // 4) Technician: hindi nagbago ang rate guide niya
  await login("jun@test.com"); await p.click("[data-t=rg]"); await p.waitForTimeout(250);
  ok((await p.textContent("#auth")).includes("Aircon Cleaning"), "regular technician still sees the full rate guide");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
