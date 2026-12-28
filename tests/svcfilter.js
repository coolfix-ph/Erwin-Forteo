// Test: i-filter ang technician ayon sa serbisyo (Admin → Technician tab).

// Patakbuhin: node tests/svcfilter.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1100, height: 900 }, deviceScaleFactor: 1.5, serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = false) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: [], cert_type: role == "technician" ? "nc2" : null, docs: {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"),
      P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair"] }),
      P("ana", "technician", "Ana Cruz", { services: ["Aircon cleaning", "Ref repair"], addr: "Lahug, Cebu City, Cebu", lat: 10.33, lng: 123.9 }),
      P("ben", "technician", "Ben Santos", { services: ["Computer repair"] }),
      P("liza", "technician", "Liza Reyes", { services: ["Housekeeping"] }));
    __users.push({ id: "admin", email: "admin@test.com", password: "password123" });
  });
  await p.fill("#f_e", "admin@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800);
  await p.click("[data-t=tt]"); await p.waitForTimeout(400);
  const rows = () => p.$$eval(".tw tbody tr:not(.tgrp)", r => r.map(x => x.textContent));
  ok((await rows()).length == 4, "lists all 4 technicians");
  const opts = await p.$$eval("#tcv option", o => o.map(x => x.textContent));
  ok(opts[0].includes("Lahat ng serbisyo (4)") && opts.includes("Aircon cleaning (2)") && opts.includes("Laptop/Computer repair (1)") && opts.includes("Housekeeping/Cleaner (1)"), "service dropdown shows counts: " + opts.join(" | "));
  ok(!opts.some(t => t.startsWith("Plumber")), "services with no technician are hidden");
  ok((await rows()).some(t => t.includes("Aircon cleaning, Aircon repair")), "row shows tech's services");
  await shot("sf-0-list");
  await p.selectOption("#tcv", "Aircon cleaning"); await p.waitForTimeout(150);
  let r = await rows(); ok(r.length == 2 && r.some(t => t.includes("Jun")) && r.some(t => t.includes("Ana")), "Aircon cleaning: Jun and Ana");
  ok((await p.textContent("[role=status]")).includes("Aircon cleaning"), "filter summary names the service");
  await shot("sf-1-aircon-cleaning", true);
  await p.selectOption("#tcv", "Housekeeping"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Liza"), "Housekeeping: Liza");
  await p.selectOption("#tcv", "Aircon cleaning"); await p.click("[data-tg=V]"); await p.waitForTimeout(150);
  r = await rows(); ok(r.length == 1 && r[0].includes("Ana"), "combines with location filter: Visayas + Aircon cleaning = Ana");
  await shot("sf-2-with-location");
  await p.click("[data-tall]"); await p.waitForTimeout(150);
  ok(await p.evaluate(() => TCF.v == "" && TCF.g == ""), "Ipakita lahat clears the service filter");
  ok((await rows()).length == 4, "all 4 back after clearing");
  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("ALL PASSED");
})().catch(e => { console.error(e); process.exit(1) });
