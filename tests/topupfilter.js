// Test: filter ng technician na nakapag top up (Admin → Technician tab), at kabuuang na-top up sa wallet ng tech.

// Patakbuhin: node tests/topupfilter.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning"] : [], cert_type: role == "technician" ? "nc2" : null, docs: {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"), P("jun", "technician", "Jun Bautista"), P("ana", "technician", "Ana Cruz"), P("ben", "technician", "Ben Santos"));
    __users.push({ id: "admin", email: "admin@test.com", password: "password123" }, { id: "jun", email: "jun@test.com", password: "password123" }); __DB.wallets.push({ tech_id: "jun", balance: 1500 });
    const ago = d => new Date(Date.now() - d * 864e5).toISOString();
    __DB.topups.push(
      { id: 501, tech_id: "jun", amt: 500, method: "xendit", status: "aprubado", created_at: ago(0) },
      { id: 502, tech_id: "jun", amt: 1000, method: "gcash", ref: "1", status: "aprubado", created_at: ago(3) },
      { id: 503, tech_id: "ana", amt: 2000, method: "xendit", status: "aprubado", created_at: ago(40) },
      { id: 504, tech_id: "ben", amt: 700, method: "xendit", status: "expired", created_at: ago(0) },
      { id: 505, tech_id: "ben", amt: 900, method: "gcash", ref: "2", status: "sinusuri", created_at: ago(0) });
  });
  await p.fill("#f_e", "admin@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  await p.click("[data-t=tt]"); await p.waitForTimeout(400);
  const rows = () => p.$$eval(".tw tbody tr:not(.tgrp)", r => r.map(x => x.textContent));
  ok((await rows()).length == 3, "lists all 3 technicians");
  ok((await p.textContent("[data-tt=may]")).includes("(2)") && (await p.textContent("[data-tt=wala]")).includes("(1)"), "chip counts: 2 may top up, 1 wala (expired/pending not counted)");
  await p.click("[data-tt=may]"); await p.waitForTimeout(150);
  let r = await rows(); ok(r.length == 2 && r.some(t => t.includes("Jun")) && r.some(t => t.includes("Ana")), "May top up: Jun and Ana");
  ok((await p.textContent("#tcsum")).includes("₱3,500"), "summary shows total top-up ₱3,500");
  ok(r.find(t => t.includes("Jun")).includes("₱1,500") && r.find(t => t.includes("Jun")).includes("2 top-up"), "Jun row shows ₱1,500 in 2 top-ups");
  await shot("tf-1-may-topup");
  await p.selectOption("#tcp", "araw"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Jun") && r[0].includes("₱500"), "Ngayong araw: only Jun, ₱500");
  await p.selectOption("#tcp", "7"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("₱1,500"), "Huling 7 araw: Jun ₱1,500");
  await shot("tf-2-7-days");
  await p.click("[data-tt=wala]"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 2 && r.some(t => t.includes("Ana")) && r.some(t => t.includes("Ben")), "Walang top up (7 araw): Ana and Ben");
  await p.selectOption("#tcp", "lahat"); await p.click("[data-tt='']"); await p.waitForTimeout(150);
  await p.selectOption("#tcs", "topup"); await p.waitForTimeout(150);
  r = await rows(); ok(r[0].includes("Ana") && r[1].includes("Jun") && r[2].includes("Ben"), "sort by top-up: Ana, Jun, Ben");
  await shot("tf-3-sort");
  await p.click("[data-tt=may]"); await p.waitForTimeout(150); await p.fill("#tcq", "walangganito"); await p.waitForTimeout(150);
  await p.click(".note [data-tall]"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => TCF.t == "" && !TCF.q) && (await rows()).length == 3, "Ipakita lahat clears the top-up filter");
  // Technician: nakikita kung magkano ang na-top up niya
  await p.click("#lo"); await p.waitForTimeout(300);
  await p.fill("#f_e", "jun@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900);
  await p.click("[data-gowl]"); await p.waitForTimeout(400);
  const ts = await p.textContent("#tsum");
  ok(ts.includes("Kabuuang na-top up mo") && ts.includes("₱1,500") && ts.includes("2 top-up"), "tech sees total topped up ₱1,500 in 2 top-ups");
  ok(ts.includes("Huling top-up") && ts.includes("₱500"), "tech sees last top-up ₱500");
  await p.evaluate(() => $("tsum").scrollIntoView({ block: "center" })); await shot("tf-4-tech-wallet");
  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("PASS");
})().catch(e => { console.error(e); process.exit(1) });
