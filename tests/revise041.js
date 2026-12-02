// Test ng 041: technician nagdadagdag ng trabaho habang ongoing (custom o galing sa services, may per-kilo),
// customer nag-a-approve, at nag-a-update ang bill. Kasama ang bagong Re-process prices.
// Patakbuhin: node tests/revise041.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml", ".css": "text/css" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], acceptDownloads: true }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.route("**/tile.openstreetmap.org/**", r => r.fulfill({ status: 404, body: "" }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"), P("maria", "customer", "Maria Reyes"), P("jun", "technician", "Jun Bautista"), P("pedro", "technician", "Pedro Lim", { online: false }));
    ["admin", "maria", "jun", "pedro"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1200 }, { tech_id: "pedro", balance: 300 });
    __DB.settings.push({ key: "booking_fee", value: 49 }, { key: "wallet_required", value: true }, { key: "wallet_min", value: 500 }, { key: "topup_min", value: 500 }, { key: "topup_info", value: { gcash: { number: "09171112222", name: "CoolFix" }, maya: { number: "", name: "" } } });
    const c0 = CAT.find(c => c.k == "Aircon cleaning"), s0 = c0.g[0][1][1]; window.__S0 = s0;
    // Per-kilo na serbisyo para sa test (sa totoong catalog, galing ito sa SQL ng freon charging)
    CAT.find(c => c.k == "Aircon repair").g.push(["Freon charging (test)", [["Freon charging 2 HP pataas, bawat kilo", 800, "kg"]]]);
    const now = new Date().toISOString();
    __DB.bookings.push({ id: 950, code: "CF-0950", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: " + s0[0], items: { cart: [{ c: "Aircon cleaning", n: s0[0], q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Dumating na", amt: s0[1] + 300, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, extra_note: "", q_status: "wala", rate: 20, created_at: now, updated_at: now, warranty_of: null, cust_note: "Hindi lumalamig" });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const S0 = await p.evaluate(() => __S0), amt0 = S0[1] + 300;

  // Re-process prices nasa catalog
  const rp = await p.evaluate(() => CAT.find(c => c.k == "Aircon repair").g.filter(g => /^Re-process/.test(g[0])).map(g => g[1].map(s => s[1]).join(",")).join("|"));
  ok(rp == "4500,4500,4500,5000,5500|5500,5500,6000,6500|10500,10500", "Re-process prices: window, split, floor standing at cassette");
  ok(await p.evaluate(() => !CAT.find(c => c.k == "Aircon repair").g.some(g => g[0] == "Reprocess / refrigerant charging")), "old Reprocess group is replaced");

  // 1) Technician: magdagdag ng custom + galing sa services + per kilo
  await login("jun");
  ok((await p.textContent('[data-edo="950"]')).includes("Magdagdag ng trabaho"), "technician sees Add extra work button");
  await p.click('[data-edo="950"]'); await p.waitForTimeout(150);
  await p.click('[data-edca="950"]'); await p.waitForTimeout(100);
  ok((await p.textContent("#ede-950")).includes("Ilagay kung ano"), "custom work needs a name");
  await p.fill("#edcn-950", "Paglipat ng outdoor unit"); await p.fill("#edcp-950", "1500"); await p.click('[data-edca="950"]'); await p.waitForTimeout(100);
  await p.selectOption("#edc-950", { label: "Aircon Repair" }); await p.waitForTimeout(100);
  await p.selectOption("#eds-950", { label: "Re-process Split 1.5 HP · ₱5,500" }); await p.click('[data-eda="950"]'); await p.waitForTimeout(100);
  await p.selectOption("#edc-950", { label: "Aircon Repair" }); await p.waitForTimeout(100);
  await p.selectOption("#eds-950", "Freon charging 2 HP pataas, bawat kilo"); await p.click('[data-eda="950"]'); await p.waitForTimeout(100);
  await p.fill('#job-950 [data-edk="2"]', "1.8"); await p.dispatchEvent('#job-950 [data-edk="2"]', "change"); await p.waitForTimeout(100);
  await p.fill("#edn-950", "Napagkasunduan namin ni Ma'am"); await p.waitForTimeout(50);
  const est = await p.textContent("#job-950 .edf"), want = amt0 + 5500 + 1440 + 1500;
  ok(est.includes("Paglipat ng outdoor unit") && est.includes("1.8 kg") && est.includes("₱" + want.toLocaleString("en-PH")), "editor shows custom work, kilos and the new estimate " + want);
  await p.evaluate(() => $("job-950").querySelector(".edf").scrollIntoView({ block: "start" })); await shot("xj-1-tech-add", false);
  await p.click('[data-esd="950"]'); await p.waitForTimeout(300);
  const e1 = await p.evaluate(() => __DB.booking_edits[0]);
  ok(e1.status == "hinihintay" && e1.new_amt == want && e1.items.custom[0].p == 1500 && e1.items.cart[2].q == 1.8, "sent to customer with the right items and price");
  await p.evaluate(() => $("job-950").querySelector(".edq").scrollIntoView({ block: "center" })); await shot("xj-2-tech-waiting", false);

  // 2) Customer: aprubahan
  await login("maria");
  await p.evaluate(() => { TRACK = TX.find(x => x.id == 950); TAB = "find"; show() }); await p.waitForTimeout(300);
  const pc = await p.textContent("#panel");
  ok(pc.includes("Dagdag na trabaho mula kay Jun") && pc.includes("Paglipat ng outdoor unit (₱1,500)"), "customer sees the extra work for approval");
  await p.evaluate(() => document.querySelector("#panel .edq").scrollIntoView({ block: "center" })); await shot("xj-3-cust-approve", false);
  await p.click("#panel [data-ea]"); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => __DB.bookings.find(x => x.id == 950));
  ok(bk.amt == want && bk.svc.includes("Dagdag na trabaho: Paglipat") && bk.svc.includes("1.8 kg"), "bill is updated after approval");
  ok((await p.textContent("#panel")).includes("Na-update ang serbisyo"), "customer sees the updated bill");
  await p.evaluate(() => document.querySelector("#panel .sum").scrollIntoView({ block: "center" })); await shot("xj-4-cust-updated", false);

  // 3) Customer na nag-edit: hindi mababago ang custom na presyo
  await p.click('#panel [data-edo="950"]'); await p.waitForTimeout(150);
  ok(!(await p.locator("#panel [data-edcr]").count()) && !(await p.locator("#panel #edcn-950").count()), "customer cannot add or remove custom work");
  await p.click('#panel [data-edr="0"]'); await p.click('#panel [data-esd="950"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.booking_edits[1].items.custom.length == 1), "customer's edit keeps the technician's custom work");

  // 4) Job order: nakalista ang custom
  await login("jun");
  await p.click('#job-950 [data-er]'); await p.waitForTimeout(300);
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('#job-950 [data-jo="950"]')]);
  ok(/JobOrder/.test(dl.suggestedFilename()), "job order PDF still downloads");
  if (SHOTS) await dl.saveAs(path.join(SHOTS, "xj-jo-sample.pdf"));

  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
