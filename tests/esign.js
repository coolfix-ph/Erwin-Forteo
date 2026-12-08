// Test ng e-signature ng customer at technician sa resibo (091).
// Patakbuhin: node tests/esign.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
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
    __DB.bookings.push({ id: 53, code: "CF-1053", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon cleaning: Split type 1.5 HP", address: "P. Angeles St., Baliwag, Bulacan", amt: 1200, booking_fee: 49, discount: 0, promo: "", status: "Dumating na", created_at: T, updated_at: T, site: "bahay", pmo: "wala", pmo_fee: 0, q_status: "wala", extra_amt: 0, warranty_of: null });
    __DB.bookings.push({ id: 54, code: "CF-1054", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon cleaning: Window type", address: "P. Angeles St., Baliwag, Bulacan", amt: 800, booking_fee: 49, discount: 0, promo: "", status: "Tinanggap", created_at: T, updated_at: T, site: "bahay", pmo: "wala", pmo_fee: 0, q_status: "wala", extra_amt: 0, warranty_of: null });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const scribble = async (k) => { const c = await p.$("#sgc"), r = await c.boundingBox(); await p.mouse.move(r.x + r.width * .12, r.y + r.height * .7); await p.mouse.down(); for (let i = 1; i <= 24; i++) { const t = i / 24; await p.mouse.move(r.x + r.width * (.12 + .76 * t), r.y + r.height * (.5 + .28 * Math.sin(t * 9 + k))) } await p.mouse.up() };
  const track = id => p.evaluate(id => { TRACK = TX.find(x => x.id == id); trackView() }, id);

  // 1) Customer: pipirma sa natapos na booking
  await login("maria@test.com");
  await track(52); await p.waitForTimeout(300);
  ok(await p.isVisible('[data-sgb="52"]'), "finished booking shows the e-signature box");
  const bx = await p.textContent('[data-sgb="52"]');
  ok(bx.includes("Maria Reyes") && bx.includes("Jun Bautista") && bx.includes("Wala pang pirma"), "box lists customer and tech names, not yet signed");
  ok(!(await p.isVisible('[data-sgb="52"] [data-sgn="tech"]')), "customer cannot sign the technician line");
  await p.evaluate(() => document.querySelector('[data-sgb="52"]').scrollIntoView({ block: "center" })); await shot("es-1-cust-box", false);
  await p.click('[data-sgb="52"] [data-sgn="customer"]'); await p.waitForTimeout(200);
  ok(await p.isVisible("#sgc"), "signature pad opens");
  await p.click("#sgok"); await p.waitForTimeout(150);
  ok((await p.textContent("#sge")).includes("Pumirma muna"), "empty signature is refused");
  await scribble(0); await shot("es-2-cust-pad", false);
  await p.click("#sgok"); await p.waitForTimeout(400);
  ok(!(await p.isVisible("#sgc")) && await p.evaluate(() => __DB.booking_signatures.some(x => x.booking_id == 52 && x.who == "customer" && x.signed_by == "maria")), "customer signature saved");
  ok(await p.isVisible('[data-sgb="52"] img') && !(await p.isVisible('[data-sgb="52"] [data-sgn]')), "signature shows and cannot be signed again");
  await p.evaluate(() => document.querySelector('[data-sgb="52"]').scrollIntoView({ block: "center" })); await shot("es-3-cust-signed", false);
  await p.evaluate(() => { const r = window.__RPC.sign_booking({ bid: 52, p_who: "customer", p_img: "data:image/png;base64,AAAA" }) }).then(() => ok(false, "re-sign should fail"), () => ok(true, "second signature on the same line is refused"));
  // booking na hindi pa dumarating: walang sig box
  await track(54); await p.waitForTimeout(200);
  ok(!(await p.isVisible('[data-sgb="54"]')), "no signing before the technician arrives");

  // 2) Technician: pipirma, at ipapapirma ang customer sa phone niya
  await login("jun@test.com");
  ok(await p.isVisible('[data-sg="52"]') && await p.isVisible('[data-sg="53"]') && !(await p.isVisible('[data-sg="54"]')), "tech docs list has Pirma for arrived and finished jobs only");
  await p.evaluate(() => document.querySelector('#docbox').scrollIntoView({ block: "center" })); await shot("es-4-tech-docs", false);
  await p.click('[data-sg="52"]'); await p.waitForTimeout(300);
  ok(await p.isVisible('#sgls [data-sgb="52"] img'), "tech sees the customer's signature");
  await p.click('#sgls [data-sgn="tech"]'); await p.waitForTimeout(200); await scribble(2); await p.click("#sgok"); await p.waitForTimeout(400);
  ok((await p.textContent('#sgls')).includes("Kumpleto na ang pirma"), "both signed");
  await shot("es-5-tech-both", false);
  await p.click("#sglx");
  await p.click('[data-sg="53"]'); await p.waitForTimeout(300);
  ok((await p.textContent('#sgls [data-sgn="customer"]')).includes("Ipapirma sa customer"), "tech can hand the phone to the customer");
  await p.click('#sgls [data-sgn="customer"]'); await p.waitForTimeout(200);
  ok((await p.textContent(".sgp")).includes("Iabot ang phone sa customer"), "pad tells the tech to hand over the phone");
  await scribble(4); await shot("es-6-tech-handoff", false); await p.click("#sgok"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.booking_signatures.some(x => x.booking_id == 53 && x.who == "customer" && x.signed_by == "jun")), "customer signature on the tech's phone saved");
  await p.click("#sglx");

  // 3) Resibo (PDF) may pangalan at pirma
  const [dl] = await Promise.all([p.waitForEvent("download"), p.click('#docbox [data-rcp="52"]')]);
  const f = path.join(SHOTS || require("os").tmpdir(), "es-resibo.pdf"); await dl.saveAs(f);
  const pdf = fs.readFileSync(f, "latin1");
  ok((pdf.match(/\/Subtype \/Image/g) || []).length >= 3, "receipt PDF has the logo and both signature images");
  ok(pdf.includes("ACKNOWLEDGEMENT RECEIPT"), "receipt title is Acknowledgement Receipt");
  ok(pdf.includes("Pirma ng customer") && pdf.includes("Pirma ng technician") && pdf.includes("E-signed"), "receipt has the signature lines and e-signed dates");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close(); console.log("ALL OK");
})().catch(e => { console.error(e); process.exit(1) });
