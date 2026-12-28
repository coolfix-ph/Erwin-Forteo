// Test ng 075: promo code ng technician (#14) at promo banner ng admin (#15, 12.12).
// Patakbuhin: node tests/promo075.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(process.env.CHROME ? { executablePath: process.env.CHROME } : {});
  const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 1, timezoneId: "Asia/Manila", serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  p.on("dialog", d => d.accept());
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  const shotEl = async (n, sel) => { if (SHOTS) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak() { }, cancel() { }, getVoices: () => [] } });
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05, accuracy: 10 } }), 0); navigator.geolocation.watchPosition = () => 1 } catch (e) { }
  });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  // Binuksan ang share link ng technician (?promo=JUN150), bago mag-log in.
  await p.goto(url + "?promo=jun150"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => localStorage.getItem("cf_promo") == "JUN150" && !/promo=/.test(location.search)), "?promo= link is saved and removed from the address bar");
  await p.evaluate(() => {
    const T = new Date().toISOString(), soon = new Date(Date.now() + 5 * 864e5).toISOString();
    const P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, acct_status: "active", acct_note: "", ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"), P("pedro", "customer", "Pedro Santos"), P("boss", "admin", "Admin"),
      P("jun", "technician", "Jun Bautista", { lat: 14.70, lng: 121.07 }), P("ana", "technician", "Ana Cruz"));
    ["maria", "pedro", "boss", "jun", "ana"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    ["jun", "ana"].forEach(t => __DB.wallets.push({ tech_id: t, balance: 1000 }));
    __DB.settings.push({ key: "booking_fee", value: 49 }, { key: "promo_banner", value: { on: true, title: "12.12 PROMO", text: "₱100 OFF sa total bill mo! Gamitin ang code CF1212 sa booking. Hanggang Dec 12 lang.", tnote: "Sagot ng CoolFix ang ₱100 discount ng CF1212. Ibabalik ito sa wallet mo pagkatapos ng trabaho, kaya buo pa rin ang kita mo.", img: "img/promo-1212.jpg", code: "CF1212", who: "all", until: soon } });
    __DB.promo_codes.push({ code: "CF1212", kind: "fixed", value: 100, max_uses: null, first_only: false, expires_at: soon, starts_at: null, active: true, note: "12.12 Promo (banner)", owner: null, created_at: T });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(900) };

  // ===== Technician: banner at sariling promo code =====
  await login("jun@test.com");
  ok(await p.isVisible(".pban img.pbi"), "#15 technician dashboard shows the promo banner design");
  ok((await p.textContent(".pban")).includes("Sagot ng CoolFix"), "#15 technician sees the technician message (CoolFix pays the ₱100)");
  ok(await p.isVisible("#tpb") && (await p.textContent("#tpb")).includes("Ikaw ang sasagot ng discount"), "#14 'Promo code ko' box explains the tech pays the discount");
  await p.fill("#tpc", "jun150"); await p.fill("#tpv", "5000"); await p.click("#tps"); await p.waitForTimeout(150);
  ok((await p.textContent("#tperr")).includes("₱1,000"), "#14 discount above ₱1,000 is refused");
  await p.fill("#tpv", "150"); await p.fill("#tpm", "20"); await p.click("#tps"); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.promo_codes.some(x => x.code == "JUN150" && x.owner == "jun" && x.value == 150 && x.max_uses == 20)), "#14 technician creates JUN150 (₱150 off, 20 customers)");
  ok((await p.textContent("#tpb .refc")).includes("JUN150") && await p.isVisible("[data-tpsh=JUN150]"), "#14 code is listed with a Share button");
  ok((await p.textContent("#tpmsg")).includes("I-share"), "#14 confirmation shown");
  await p.locator("#tpb details").evaluate(d => d.open = true);
  await p.fill("#tpc", "CF1212"); await p.fill("#tpv", "100"); await p.click("#tps"); await p.waitForTimeout(300);
  ok((await p.textContent("#tperr")).includes("May gumagamit na"), "#14 a code that already exists is refused");
  await p.fill("#tpc", ""); await p.fill("#tpv", ""); await p.fill("#tpm", ""); await p.locator("#tpb details").evaluate(d => d.open = false);
  await p.click("[data-tpcp=JUN150]"); await p.waitForTimeout(200);
  ok(/promo=JUN150/.test(await p.textContent("#tpmsg")) || (await p.textContent("#tpmsg")).includes("Nakopya"), "#14 copy gives the shareable link");
  await p.evaluate(() => document.querySelector(".pban").scrollIntoView());
  await shot("pr-1-tech-dashboard-banner", false);
  await p.locator("#tpb").scrollIntoViewIfNeeded(); await shotEl("pr-2-tech-promo-code", "#tpb");

  // ===== Customer mula sa link ni Jun =====
  await login("maria@test.com");
  ok(await p.evaluate(() => PPROMO && PPROMO.code == "JUN150" && WANT && WANT.id == "jun"), "#14 link code is loaded and Jun is chosen as the technician");
  ok((await p.textContent(".pnote")).includes("JUN150") && (await p.textContent(".pnote")).includes("Jun"), "#14 home says the code is Jun's");
  ok(await p.isVisible(".pban img.pbi"), "#15 customer home shows the 12.12 banner");
  await p.evaluate(() => document.querySelector(".pban").scrollIntoView()); await shot("pr-3-cust-home-banner", false);
  await pickCat(p, '.cat[data-c="0"]'); await p.click('.sv[data-g="0"][data-x="0"]'); await p.waitForTimeout(100);
  await p.click("#bkgo"); await p.waitForTimeout(500);
  ok(await p.evaluate(() => VIEW == "pick" && sel && sel.id == "jun"), "booking goes to Jun");
  ok(await p.inputValue("#pc") == "JUN150" && (await p.textContent("#pcm")).includes("−₱150"), "#14 JUN150 is filled in and applied in the booking form");
  ok((await p.textContent("#sum")).includes("Promo code JUN150"), "#14 bill shows the discount");
  await p.evaluate(() => $("sum").scrollIntoView()); await shot("pr-4-cust-booking-jun150", false);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(500);
  const bj = await p.evaluate(() => __DB.bookings.at(-1));
  ok(bj.tech_id == "jun" && bj.promo == "JUN150" && bj.discount == 150 && bj.promo_tech === true, "#14 booking saved with JUN150 (₱150, tech-funded)");
  ok(await p.evaluate(() => !PPROMO && !localStorage.getItem("cf_promo")), "#14 link code is cleared after use");
  ok(await p.evaluate(() => { const x = normTx({ ...__DB.bookings.at(-1), commission: null, final_amt: 1000, rate: 20 }); return comm(x) == 170 }), "#14 commission estimate leaves out the tech's discount (20% of 1000 - 150)");

  // ===== Customer: 12.12 banner =====
  await login("pedro@test.com");
  ok(await p.isVisible("#pbuse"), "#15 customer banner has 'Gamitin sa booking'");
  await p.click("#pbuse"); await p.waitForTimeout(200);
  ok((await p.textContent("#pbuse")).includes("Ia-apply"), "#15 banner code is set for the next booking");
  ok(await p.evaluate(async () => { const r = await sb.rpc("check_promo", { p_code: "JUN150", p_amt: 1000, p_tech: "ana" }); return /Jun/.test(r.error && r.error.message) }), "#14 Jun's code is refused for another technician");
  await pickCat(p, '.cat[data-c="0"]'); await p.click('.sv[data-g="0"][data-x="0"]'); await p.waitForTimeout(100);
  await p.click("#bkgo"); await p.waitForTimeout(500);
  ok(await p.inputValue("#pc") == "CF1212" && (await p.textContent("#pcm")).includes("−₱100"), "#15 CF1212 applied automatically (₱100 off)");
  await p.evaluate(() => $("sum").scrollIntoView()); await shot("pr-5-cust-booking-cf1212", false);
  await p.fill("#ad", "34 Rizal Ave, Quezon City"); await p.click("#bk"); await p.waitForTimeout(500);
  const bp = await p.evaluate(() => __DB.bookings.at(-1));
  ok(bp.promo == "CF1212" && bp.discount == 100 && !bp.promo_tech, "#15 booking saved with CF1212 (CoolFix-funded)");

  // ===== Admin: banner editor =====
  await p.setViewportSize({ width: 1280, height: 900 });
  await login("boss@test.com");
  await p.click("[data-t=pm]"); await p.waitForTimeout(300);
  ok(await p.isVisible("#pbadm") && await p.isVisible("#pbadm .pban img"), "#15 admin sees the banner editor with preview");
  ok((await p.textContent("table")).includes("Jun Bautista"), "#14 admin promo list shows who made the code");
  await p.fill("#pbt", "12.12 MEGA SALE"); await p.waitForTimeout(100);
  ok((await p.textContent("#pbpv")).includes("12.12 MEGA SALE"), "#15 preview updates while typing");
  await p.setInputFiles("#pbf", path.join(WWW, "img", "promo-1212.jpg")); await p.waitForTimeout(300);
  await p.click("#pbs"); await p.waitForTimeout(300);
  const pb = await p.evaluate(() => __DB.settings.find(s => s.key == "promo_banner").value);
  ok(pb.title == "12.12 MEGA SALE" && /^blob:|^https?:/.test(pb.img) && pb.code == "CF1212", "#15 banner saved with the uploaded design");
  await p.locator("#pbadm").scrollIntoViewIfNeeded(); await shotEl("pr-6-admin-banner-editor", "#pbadm");
  await p.uncheck("#pbon"); await p.click("#pbs"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(s => s.key == "promo_banner").value.on === false), "#15 admin can turn the banner off");
  await p.setViewportSize({ width: 420, height: 900 });
  await login("maria@test.com");
  ok(!(await p.isVisible(".pban")), "#15 banner is hidden when off");

  // ===== Technician: patayin ang code =====
  await login("jun@test.com");
  await p.click("[data-tpon=JUN150]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.promo_codes.find(x => x.code == "JUN150").active === false), "#14 technician can turn the code off");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  console.log("ALL OK"); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
