// Test ng dropdown ng serbisyo sa home ng customer, at ng kamay na nagtuturo kung saan pipindot.
// Patakbuhin: node tests/svcdrop.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, colorScheme: process.env.DARK ? "dark" : "light", timezoneId: "Asia/Manila" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: [], cert_type: null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning"] }));
    ["maria", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }); __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  const login = async () => { await p.fill("#f_e", "maria@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const hand = () => p.isVisible(".ddh"), expanded = () => p.getAttribute("#ddb", "aria-expanded");

  // 1) Nakasara muna, may kamay na gumagalaw
  await login();
  ok(await expanded() == "false" && !(await p.isVisible(".cats")), "service list starts closed");
  ok(await hand() && await p.evaluate(() => getComputedStyle(document.querySelector(".ddh svg")).animationName) == "ddtap", "tapping hand shows while closed");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), "no sideways scroll on a phone");
  await p.evaluate(() => document.querySelector("#svdd").scrollIntoView({ block: "center" }));
  const at = async (ms, n) => { await p.evaluate(ms => document.getAnimations().forEach(a => { if (/^dd/.test(a.animationName || "")) { a.pause(); a.currentTime = ms } }), ms); await shot(n) };
  await at(0, "sd-1-closed-lift"); await at(740, "sd-2-closed-tap"); await at(1000, "sd-3-closed-ripple");

  // 2) Tap: bubukas ang listahan, mawawala ang kamay; tap ulit: sasara
  await p.click("#ddb"); await p.waitForTimeout(900);
  ok(await expanded() == "true" && await p.isVisible(".cats") && !(await hand()), "tap opens the list and hides the hand");
  ok(await p.evaluate(() => document.querySelectorAll("#ddl .cat").length == CAT.length + 1), "every service plus the commercial quotation is listed");
  await shot("sd-4-open");
  await p.evaluate(() => home()); ok(await expanded() == "true", "list stays open when the home refreshes");
  await p.click("#ddb"); ok(await expanded() == "false" && !(await p.isVisible(".cats")) && await hand(), "second tap closes it");

  // 3) Keyboard
  await p.focus("#ddb"); await p.keyboard.press("Enter"); ok(await expanded() == "true", "opens with the keyboard");

  // 4) Pagpili, at pagbalik sa listahan
  await p.click('.cat[data-c="0"]'); await p.waitForTimeout(200);
  ok(await p.isVisible(".sv") && !(await p.$("#svdd")), "picking a service opens its prices");
  ok(await p.evaluate(() => document.querySelector("#cb").getBoundingClientRect().top >= 0), "top of the chosen service is on screen");
  await shot("sd-5-picked");
  await p.click("#cb"); await p.waitForTimeout(200); ok(await expanded() == "true", "Select service returns to the open list");
  await p.click('.cat[data-c="0"]'); await p.click(".sv"); await p.click("#cb"); await p.click("#ddb");
  ok(!(await hand()), "no hand once the cart has something");

  // 5) Pag-logout: nakasara ulit sa susunod na login
  await p.click("#ddb"); await p.click("#lo"); await p.waitForTimeout(300); await login();
  ok(await expanded() == "false", "closed again after logging out");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
