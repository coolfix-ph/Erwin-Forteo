// Test: pinapalitan ng admin ang password ng technician, o nagpapadala ng reset link (036).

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
  await p.evaluate(() => { __users.find(u => u.id == "jun").unconfirmed = true });
  await login("admin@test.com");
  await p.click("[data-t=tt]"); await p.waitForTimeout(250);
  ok(await p.isVisible("[data-pw=jun]"), "technician list has a Password button");
  await shot("pw-0-list", false);
  await p.click("[data-pw=jun]"); await p.waitForTimeout(300);
  ok(await p.isVisible("#pwc"), "opens the technician page at the password section");
  ok((await p.textContent("#pwc")).includes("Hindi makikita ang password"), "explains passwords cannot be viewed");
  ok(!(await p.textContent("#pwc")).includes("password123"), "old password is never shown");
  await shot("pw-1-section", false);
  // masyadong maikli
  await p.fill("#pwn", "abc"); await p.click("#pws"); await p.waitForTimeout(100);
  ok((await p.textContent("#pwo")).includes("8 character"), "rejects short password");
  // random na password, kailangang i-tap ng dalawang beses
  await p.click("#pwg"); const w = await p.inputValue("#pwn");
  ok(/^CF-[A-Za-z0-9]{10}$/.test(w), "Gumawa makes a random password");
  await p.click("#pws"); await p.waitForTimeout(100);
  ok((await p.textContent("#pws")).includes("Sigurado"), "asks to confirm first");
  ok(await p.evaluate(() => __users.find(u => u.id == "jun").password == "password123"), "nothing changed before confirming");
  await shot("pw-2-confirm", false);
  await p.click("#pws"); await p.waitForTimeout(400);
  ok(await p.evaluate(w => __users.find(u => u.id == "jun").password == w, w), "password is changed");
  ok((await p.textContent("#pwo")).includes(w), "shows the new password once to give to the technician");
  await p.evaluate(() => document.getElementById("pwo").scrollIntoView({ block: "center" }));
  await shot("pw-3-saved", false);
  // reset link
  await p.click("#pwl"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => (window.__reset || []).includes("jun@test.com")), "reset link is sent to the technician's email");
  ok((await p.textContent("#pwlo")).includes("Naipadala na"), "shows link sent");
  await p.evaluate(() => document.getElementById("pwlo").scrollIntoView({ block: "center" }));
  await shot("pw-4-link", false);
  // makakapag-login ang technician gamit ang bagong password
  await p.click("#lo").catch(() => { }); await p.waitForTimeout(300);
  await p.fill("#f_e", "jun@test.com"); await p.fill("#f_w", w); await p.click("#go"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => VIEW != "auth"), "technician can log in with the new password");
  await shot("pw-5-tech-login", false);

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
