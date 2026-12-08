// Test ng admin na nagdadagdag/nagbabawas ng pera sa wallet ng technician gamit ang mock ng Supabase.
// Patakbuhin: node tests/wallet.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": f.endsWith(".js") ? "application/javascript" : f.endsWith(".html") ? "text/html" : f.endsWith(".png") ? "image/png" : "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async n => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1") });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  // Mga account: admin, technician (aprubado, offline), customer. Naka-on ang minimum na wallet balance.
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, google: false, created_at: T, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"), P("rodel", "technician", "Rodel Santos"), P("maria", "customer", "Maria Reyes", { phone: "09181234567" }));
    ["admin", "rodel", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "wallet_required", value: true }, { key: "wallet_min", value: 200 }, { key: "booking_fee", value: 49 }, { key: "topup_info", value: { gcash: { number: "09171112222", name: "CoolFix" }, maya: { number: "", name: "" } } });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(600) };

  // Admin: magdagdag ng pera sa wallet ng technician (hanap, halaga, opsyonal na note)
  await p.evaluate(() => __DB.profiles.push({ ...__DB.profiles.find(x => x.id == "rodel"), id: "jun", name: "Jun Cruz", phone: "09998887777" }));
  await login("admin"); await p.setViewportSize({ width: 1280, height: 900 });
  await p.click("[data-t=wl]"); await p.waitForTimeout(400);
  ok(await p.isVisible("#adjf") && await p.isDisabled("#ajs"), "admin sees add-money card, button disabled until a tech is picked");
  await p.fill("#ajq", "8887"); await p.waitForTimeout(100);
  ok((await p.textContent("#ajl")).includes("Jun Cruz") && !(await p.textContent("#ajl")).includes("Rodel"), "search by phone finds the right tech");
  await p.fill("#ajq", "rodel"); await p.click("[data-ajp=rodel]");
  ok((await p.textContent("#ajw")).includes("Rodel Santos"), "picked tech is shown with balance");
  await p.fill("#aja", "500"); ok((await p.textContent("#ajs")).includes("Idagdag ang ₱500"), "button says how much will be added");
  await shot("credit-1-form");
  p.once("dialog", d => d.accept()); await p.click("#ajs"); await p.waitForTimeout(400);
  const w = await p.evaluate(() => ({ bal: __DB.wallets.find(x => x.tech_id == "rodel").balance, tx: __DB.wallet_tx.filter(x => x.tech_id == "rodel") }));
  ok(w.bal == 500 && w.tx.length == 1 && w.tx[0].kind == "bonus" && w.tx[0].note == "Dagdag mula sa CoolFix admin", "wallet credited and recorded with default note");
  ok((await p.textContent("#adjf")).includes("Bagong balance: ₱500") && (await p.textContent("#adjf")).includes("Mga huling manwal"), "success note and recent list shown");
  await shot("credit-2-saved");
  // Bawas, may note, gamit ang "+ Pera" button sa listahan
  await p.click("[data-adj=rodel]"); await p.fill("#aja", "100"); await p.check("#ajm"); await p.fill("#ajn", "Mali ang na-load");
  p.once("dialog", d => d.accept()); await p.click("#ajs"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.wallets.find(x => x.tech_id == "rodel").balance) == 400, "deduct works from the list button");
  // Technician: nakikita sa galaw ng wallet
  await login("rodel"); await p.click("[data-t=wl]").catch(() => {}); await p.waitForTimeout(400);
  if (errs.length) throw new Error("page errors: " + errs.join("; "));
  console.log("ALL OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
