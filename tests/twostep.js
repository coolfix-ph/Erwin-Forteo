// Test ng 124: two-step login (Google Authenticator) ng admin.
// Patakbuhin: node tests/twostep.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {}); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, timezoneId: "Asia/Manila" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) }); p.on("dialog", d => d.accept());
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now()) });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role) => ({ id, role, name: id, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: [], docs: {}, doc_status: "kulang", online: false, google: false, created_at: T, company_ok: false });
    __DB.profiles.push(P("maria", "customer"), P("boss", "admin")); ["maria", "boss"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    window.__MFA = { factors: [], aal: "aal1" };
  });
  const login = async e => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", e); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(700) };
  const wait = () => p.waitForTimeout(500), inAdmin = () => p.evaluate(() => VIEW == "admin" && !!USER);

  await login("maria@test.com"); ok(await p.evaluate(() => USER && USER.role == "customer" && VIEW != "mfa"), "customer: walang two-step login");
  await login("boss@test.com"); ok(await p.isVisible("#mfst") && !(await inAdmin()), "admin na wala pang phone: inaalok ang setup"); await shot("1-alok");
  await p.click("#mflt"); await wait(); ok(await inAdmin(), "Mamaya na: nakakapasok pa rin (hindi nala-lock out)");
  await p.click("#lo"); await wait(); await login("boss@test.com"); ok(await inAdmin(), "hindi na nag-aalok ulit sa loob ng 1 araw");
  await p.evaluate(() => localStorage.removeItem("cf_mfa_x")); await login("boss@test.com");
  await p.click("#mfst"); await wait();
  ok(await p.evaluate(() => { const q = document.getElementById("mfqr"); return q.complete && q.naturalWidth > 0 }), "lumalabas ang QR code"); ok(await p.textContent("#mfky") == "JBSWY3DPEHPK3PXP", "may setup key"); await shot("2-setup");
  await p.evaluate(() => start({ user: { id: "boss" } })); await wait(); ok(await p.isVisible("#mfqr"), "hindi nawawala ang QR pagbalik mula sa Authenticator app");
  await p.fill("#mfc", "000000"); await wait(); ok(/Mali o luma/.test(await p.textContent("#er")) && !(await inAdmin()), "maling code: hindi naka-on");
  await p.fill("#mfc", "123456"); await wait(); ok(await inAdmin(), "tamang code: naka-on at nakapasok");

  await login("boss@test.com"); ok(await p.isVisible("#mfc") && !(await p.isVisible("#mflt")) && !(await inAdmin()), "susunod na log in: kailangan ang code, walang Mamaya na"); await shot("3-code");
  await p.evaluate(() => start({ user: { id: "boss" } })); await wait(); ok(!(await inAdmin()), "hindi nalulusutan ang code screen");
  await p.fill("#mfc", "999999"); await wait(); ok(!(await inAdmin()), "maling code: hindi nakapasok");
  await p.click("#mfno"); await wait(); ok(await p.isVisible("#f_e"), "Bumalik sa log in");
  await login("boss@test.com"); await p.fill("#mfc", "123 456"); await wait(); ok(await inAdmin(), "tamang code: nakapasok");

  await p.click("#amf"); await wait(); ok(/Naka-ON/.test(await p.textContent("#mfa")), "Admin: nakikita ang status"); await shot("4-admin");
  await p.evaluate(() => { __MFA.next = "654321" }); await p.click("#mfad"); await wait(); await p.fill("#mfc", "654321"); await wait();
  ok(await p.locator("[data-mfx]").count() == 2, "nadagdag ang backup na phone");
  await login("boss@test.com"); await p.fill("#mfc", "654321"); await wait(); ok(await inAdmin(), "gumagana ang code ng backup na phone");
  await p.evaluate(() => { __MFA.aal = "aal1"; RECOVERY = true; USER = null; recoverView() }); await wait(); ok(await p.isVisible("#mfc") && !(await p.isVisible("#np")), "reset ng password: code muna");
  await p.fill("#mfc", "123456"); await wait(); ok(await p.isVisible("#np"), "pagkatapos ng code, puwede nang gumawa ng bagong password");
  await p.fill("#np", "password123"); await p.click("#ns"); await p.waitForTimeout(700); ok(await inAdmin(), "nakapasok pagkatapos ng reset");
  await p.click("#amf"); await wait(); await p.locator("[data-mfx]").first().click(); await wait(); await p.locator("[data-mfx]").first().click(); await wait();
  ok(/Naka-OFF/.test(await p.textContent("#mfa")), "natatanggal ang mga phone"); await p.click("#mfbk"); await wait(); ok(await inAdmin(), "balik sa Overview"); await shot("5-overview");
  ok(!errs.length, "walang page error " + errs.join(" | "));
  await b.close(); srv.close(); console.log("LAHAT PASADO");
})().catch(e => { console.error(e); process.exit(1) });
