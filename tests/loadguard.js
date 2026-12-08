// Test: hindi na ma-stuck sa "Naglo-load…" kapag hindi sumasagot ang server sa pag-load ng account.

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

  // 1) Normal na admin login: bumubukas ang dashboard
  await login("admin@test.com");
  ok((await p.textContent("#auth")).includes("Overview"), "admin dashboard opens");

  // 2) Hindi sumasagot ang my_profile: lalabas ang "Subukan ulit" pagkalipas ng 15 segundo
  await p.click("#lo"); await p.waitForTimeout(250);
  await p.evaluate(() => { const r = sb.rpc.bind(sb); sb.rpc = (fn, a) => fn == "my_profile" ? new Promise(() => { }) : r(fn, a) });
  await p.fill("#f_e", "admin@test.com"); await p.fill("#f_w", "password123"); await p.click("#go");
  await p.waitForTimeout(1500);
  ok((await p.textContent("#auth")).includes("Naglo-load"), "shows loading first");
  await p.waitForTimeout(14500);
  const t = await p.textContent("#auth");
  ok(t.includes("Natatagalan") && await p.isVisible("#sk1") && await p.isVisible("#sk2"), "stuck loading shows retry and log-out buttons");
  await shot("load-1-stuck", false);

  // 3) Mag-log out: nabubura ang session at bumabalik sa login
  await p.click("#sk2"); await p.waitForTimeout(1200);
  ok(await p.isVisible("#f_e"), "log-out button returns to the login form");

  // 5) Hindi pa confirmed ang email: may button para ipadala ulit
  await p.evaluate(() => __users.push({ id: "ray", email: "ray@test.com", password: "password123", unconfirmed: true }));
  await p.fill("#f_e", "ray@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(400);
  ok((await p.textContent("#er")).includes("Hindi pa na-confirm") && await p.isVisible("#rsnd"), "unconfirmed email shows resend button");
  await shot("load-2-resend", false);
  await p.click("#rsnd"); await p.waitForTimeout(300);
  ok((await p.textContent("#er")).includes("Naipadala ulit") && (await p.evaluate(() => window.__resent)).includes("ray@test.com"), "resend sends the confirmation email again");

  // 4) Nililinis ang lumang #access_token sa address bar
  await p.goto(url + "?r=1#access_token=old&refresh_token=x&token_type=bearer"); await p.waitForTimeout(800);
  ok(!(await p.evaluate(() => location.hash)).includes("access_token"), "old login token is removed from the URL");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
