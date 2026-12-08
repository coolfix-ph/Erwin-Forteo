// Test ng 092: reset sa ₱0 ng wallet ng isang technician (may kumpirmasyon, log at Undo) at cashbond list.
// Patakbuhin: node tests/walletreset.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1, timezoneId: "Asia/Manila", serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  p.on("dialog", d => d.accept());
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05, accuracy: 10 } }), 0); navigator.geolocation.watchPosition = () => 1 } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString();
    const P = (id, role, name) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, created_at: T, acct_status: "active", acct_note: "" });
    __DB.profiles.push(P("boss", "admin", "Admin"), P("jun", "technician", "Jun Bautista"), P("ana", "technician", "Ana Cruz"));
    ["boss", "jun", "ana"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1250 }, { tech_id: "ana", balance: 300 });
    __DB.cashbonds.push({ id: 900, tech_id: "ana", amt: 2000, note: "Cash deposit", created_at: T });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };
  await login("boss@test.com"); await p.click("[data-t=wl]"); await p.waitForTimeout(300);

  ok(await p.isVisible("[data-wrs='jun']") && await p.isVisible("[data-wrs='ana']"), "each technician with a balance has a Reset sa ₱0 button");
  await p.click("[data-wrs='jun']"); await p.waitForTimeout(150);
  const conf = await p.textContent("[data-wrb='jun']");
  ok(conf.includes("Jun Bautista") && conf.includes("1,250"), "confirmation names the technician and the current balance");
  await p.fill("[data-wrb='jun'] [data-wrn]", "Pagtatama ng balance");
  await p.click("[data-wrb='jun'] [data-wrok]"); await p.waitForTimeout(200);
  ok((await p.textContent("[data-wrb='jun'] .err")).includes("RESET") && await p.evaluate(() => __DB.wallets.find(w => w.tech_id == "jun").balance) == 1250, "nothing happens until RESET is typed");
  await p.fill("[data-wrb='jun'] [data-wrc]", "reset"); await p.locator("[data-wrb='jun']").scrollIntoViewIfNeeded(); await shot("wr-1-confirm");
  await p.click("[data-wrb='jun'] [data-wrok]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.wallets.find(w => w.tech_id == "jun").balance) == 0, "wallet of the chosen technician is now ₱0");
  ok(await p.evaluate(() => __DB.wallets.find(w => w.tech_id == "ana").balance) == 300, "other technicians are not touched");
  ok(await p.evaluate(() => { const x = __DB.wallet_tx.find(t => t.tech_id == "jun" && t.kind == "reset"); return x && x.amt == -1250 && /Pagtatama/.test(x.note) }), "reset is logged in wallet history with the reason");
  ok((await p.textContent("#wrmsg")).includes("Na-reset") && !(await p.isVisible("[data-wrs='jun']")), "admin sees a success note and the Reset button is gone at ₱0");
  ok((await p.textContent("#adjf")).includes("Reset"), "reset shows in the recent manual changes list");
  await shot("wr-2-done");
  await p.click("#wrmsg [data-wru]"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.wallets.find(w => w.tech_id == "jun").balance) == 1250, "Undo puts the money back");
  ok((await p.textContent("#wrmsg")).includes("Na-undo") && !(await p.isVisible("[data-wru]")), "Undo can only be done once");
  await shot("wr-3-undone");

  // Cashbond list loads
  ok((await p.textContent("#cbc")).includes("Cash deposit"), "cashbond list shows recorded cashbonds");

  // Makikita ng technician ang reset sa history
  await p.click("[data-wrs='ana']"); await p.fill("[data-wrb='ana'] [data-wrc]", "RESET"); await p.click("[data-wrb='ana'] [data-wrok]"); await p.waitForTimeout(400);
  await login("ana@test.com"); await p.click("[data-t=wl]"); await p.waitForTimeout(300);
  const tt = await p.evaluate(() => document.body.innerText); if (process.env.DBG) console.log(tt.slice(0, 3000)); ok(tt.includes("Reset ng CoolFix admin"), "technician sees the reset in Mga galaw ng wallet");
  await shot("wr-4-tech-history", true);

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
