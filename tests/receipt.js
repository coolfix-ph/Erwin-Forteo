// Test ng resibo sa dashboard ng customer, palit ng password/email ng technician, at bagong presyo (Aircon Installation).
// Patakbuhin: node tests/receipt.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { openCats, pickCat, openFold } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, acceptDownloads: true, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Baliwag, Bulacan", services: [], cert_type: null, docs: {}, doc_status: "kulang", doc_note: "", online: false, lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair", "Aircon install"], cert_type: "nc2", docs: { vid: { path: "v" }, nc2: { path: "n" } }, doc_status: "aprubado", online: true }));
    ["maria", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 }); __DB.settings.push({ key: "booking_fee", value: 49 });
    __DB.bookings.push({ id: 52, code: "CF-1052", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Installation: Daikin Split Wall 1.5 HP; Aircon Installation: Daikin Wall 1.5 HP excess pipe (kada ft) ×5", address: "P. Angeles St., Baliwag, Bulacan", amt: 9500, booking_fee: 49, discount: 0, promo: "", status: "Natapos", created_at: T, updated_at: T, done_at: T, final_amt: 9500, commission: 1900, site: "bahay", pmo: "wala", pmo_fee: 0, q_status: "wala", extra_amt: 0, warranty_of: null, items: { cart: [{ c: "Aircon install", n: "Daikin Split Wall 1.5 HP", q: 1 }, { c: "Aircon install", n: "Daikin Wall 1.5 HP excess pipe (kada ft)", q: 5 }] } });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const catIdx = t => p.evaluate(t => CAT.findIndex(c => c.t == t), t);

  // 1) Customer: resibo sa home
  await login("maria@test.com");
  await openFold(p, "rcpt");
  ok(await p.isVisible('#panel [data-rcp="52"]'), "home shows a receipt button for the finished booking");
  await p.evaluate(() => document.querySelector(".rcpt").scrollIntoView({ block: "center" })); await shot("rc-1-home-resibo", false);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('#panel [data-rcp="52"]')]);
  ok(/CoolFix-Resibo-CF-1052\.pdf/.test(dl.suggestedFilename()), "receipt PDF downloads");
  if (SHOTS) await dl.saveAs(path.join(SHOTS, "rc-2-resibo.pdf"));
  // 2) Account: Resibo sa listahan ng booking
  await p.click("#hav"); await p.waitForTimeout(300);
  ok(await p.isVisible('[data-rcp="52"]'), "account booking list has a receipt button");
  await p.evaluate(() => document.querySelector('[data-rcp="52"]').scrollIntoView({ block: "center" })); await shot("rc-3-account-resibo", false);

  // 3) Bagong presyo: Aircon Installation
  await p.click("[data-t=find]"); await p.waitForTimeout(300);
  ok((await p.textContent("#panel")).includes("Aircon Installation"), "home lists Aircon Installation");
  await openCats(p); await p.evaluate(() => document.querySelector(".cats").scrollIntoView()); await shot("pr-1-home-categories", false);
  await pickCat(p, `.cat[data-c="${await catIdx("Aircon Installation")}"]`); await p.waitForTimeout(200);
  const txt = await p.textContent("#panel");
  ok(txt.includes("Daikin Split Wall 1.5 HP") && txt.includes("₱7,500") && !txt.includes("NC II lang"), "install prices show without the NC II tag");
  await shot("pr-2-aircon-installation");
  // Daikin 1.5 HP + 6 ft excess pipe + coring 2 butas
  const idx = await p.evaluate(() => { const c = CAT.find(c => c.k == "Aircon install"), f = n => { for (let g = 0; g < c.g.length; g++) { const x = c.g[g][1].findIndex(y => y[0] == n); if (x >= 0) return [g, x] } }; return [f("Daikin Split Wall 1.5 HP"), f("Daikin Wall 1.5 HP excess pipe (kada ft)"), f("Coring (kada butas)")] });
  for (const [g, x] of idx) { await p.click(`.sv[data-g="${g}"][data-x="${x}"]`); await p.waitForTimeout(120) }
  const q = await p.$$(".qn"); await q[0].fill("6"); await q[0].dispatchEvent("change"); await p.waitForTimeout(200);
  const q2 = await p.$$(".qn"); await q2[1].fill("2"); await q2[1].dispatchEvent("change"); await p.waitForTimeout(200);
  const ct = await p.textContent("#cart");
  ok(ct.includes("kada ft") && ct.includes("kada butas") && ct.includes("₱10,900"), "7,500 + 6 ft × 400 + 2 × 500 = ₱10,900");
  await p.evaluate(() => document.querySelector("#cart").scrollIntoView()); await shot("pr-3-cart", false);
  await p.click("#cb"); await p.waitForTimeout(150);
  await pickCat(p, `.cat[data-c="${await catIdx("Aircon Repair")}"]`); await p.waitForTimeout(200);
  const rp = await p.textContent("#panel");
  ok(rp.includes("Check-up / Diagnosis: 3 TR at ceiling cassette") && rp.includes("Re-process Ceiling Cassette"), "aircon repair has the new check-up fees and re-process");
  await shot("pr-4-aircon-repair");
  await p.click("#cb"); await p.waitForTimeout(150);
  await openCats(p); await p.evaluate(() => document.querySelector(".cats").scrollIntoView()); await shot("pr-5-home-dismantling", false);
  await pickCat(p, `.cat[data-c="${await catIdx("Aircon Dismantling")}"]`); await p.waitForTimeout(200);
  ok((await p.textContent("#panel")).includes("Split Type 0.8-3 HP") && (await p.textContent("#panel")).includes("₱2,500"), "Aircon Dismantling is its own category");
  await p.click('.sv[data-g="0"][data-x="1"]'); await p.waitForTimeout(200);
  ok(await p.evaluate(() => autoList().some(t => t.n == "Jun Bautista")) && !(await p.textContent("#cart")).includes("NC II lang") && !(await p.textContent("#panel")).includes("NC II certified"), "dismantling has no NC II tag or note");
  ok(await p.evaluate(() => { const j = TECHS.find(t => t.n == "Jun Bautista"), c = j.cert; j.cert = null; const r = !certified(j) && autoList().includes(j); j.cert = c; return r }), "technician without NC II can take the job");
  ok((await p.textContent("#cb")).includes("Select service"), "back button says Select service");
  await p.evaluate(() => scrollTo(0, document.querySelector("#cb").getBoundingClientRect().top + scrollY - 200));
  if (SHOTS) { for (let i = 0; i < 12; i++) { await p.screenshot({ path: path.join(SHOTS, `ss-${String(i).padStart(2, "0")}.png`), clip: { x: 0, y: 200 - 30, width: 420, height: 230 } }); await p.waitForTimeout(140) } }
  await shot("pr-6-dismantling");
  await p.evaluate(() => { CART = [] });

  // 4) Technician: palit ng password at email
  await login("jun@test.com");
  ok(await p.isVisible("#acct"), "tech dashboard has the account section");
  await p.click("#acct summary"); await p.waitForTimeout(150);
  await p.fill("#aph", "0917 12"); await p.click("#aphb"); await p.waitForTimeout(200);
  ok((await p.textContent("#ace")).includes("Mali ang mobile number"), "bad contact number is refused");
  await p.fill("#aph", "0998 765 4321"); await p.click("#aphb"); await p.waitForTimeout(300);
  ok((await p.textContent("#acm")).includes("09987654321") && await p.evaluate(() => __DB.profiles.find(x => x.id == "jun").phone == "09987654321"), "contact number saved");
  await p.evaluate(() => document.querySelector("#acct").scrollIntoView()); await shot("ac-0-tech-phone", false);
  await p.fill("#apo", "mali"); await p.fill("#apn", "bagongpass1"); await p.fill("#apn2", "bagongpass1"); await p.click("#apb"); await p.waitForTimeout(300);
  ok((await p.textContent("#ace")).includes("Mali ang kasalukuyang password"), "wrong current password is refused");
  await p.fill("#apo", "password123"); await p.click("#apb"); await p.waitForTimeout(300);
  ok((await p.textContent("#acm")).includes("Napalitan na ang password"), "password changed");
  ok(await p.evaluate(() => __users.find(u => u.id == "jun").password == "bagongpass1"), "new password saved");
  await p.evaluate(() => document.querySelector("#acct").scrollIntoView()); await shot("ac-1-tech-password", false);
  await p.fill("#aem", "jun.bautista@gmail.com"); await p.fill("#aep", "bagongpass1"); await p.click("#aeb"); await p.waitForTimeout(300);
  ok((await p.textContent("#acm")).includes("jun.bautista@gmail.com") && await p.evaluate(() => __upd.some(a => a.email == "jun.bautista@gmail.com")), "email change requested with confirmation link");
  await p.evaluate(() => document.querySelector("#aem").scrollIntoView({ block: "center" })); await shot("ac-2-tech-email", false);

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
