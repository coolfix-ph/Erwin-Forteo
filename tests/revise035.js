// Test ng 035: ₱500 na minimum sa wallet, pag-edit ng serbisyo habang ongoing (approve ng customer at technician),
// job order at resibo sa dashboard ng technician, mapa ng malapit na customer, at incident report ng technician.
// Patakbuhin: node tests/revise035.js   (SHOTS=folder para mag-save ng screenshots)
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
    const c0 = CAT.find(c => c.k == "Aircon cleaning"), s0 = c0.g[0][1][1];
    window.__S0 = s0; const now = new Date().toISOString(), done = new Date(Date.now() - 2 * 864e5).toISOString();
    __DB.bookings.push({ id: 950, code: "CF-0950", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: " + s0[0], items: { cart: [{ c: "Aircon cleaning", n: s0[0], q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Dumating na", amt: s0[1] + 300, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, extra_note: "", q_status: "wala", rate: 20, created_at: now, updated_at: now, warranty_of: null, cust_note: "Hindi lumalamig" },
      { id: 940, code: "CF-0940", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: " + s0[0], items: { cart: [{ c: "Aircon cleaning", n: s0[0], q: 1 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Natapos", amt: s0[1] + 300, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: s0[1] + 300, rate: 20, created_at: done, updated_at: done, done_at: done, warranty_until: new Date(Date.now() + 5 * 864e5).toISOString(), warranty_of: null, q_status: "wala", rating: 5 });
    // Iba pang customer na bukas ang app malapit kay Jun
    __DB.cust_pings.push({ user_id: "c2", lat: 14.687, lng: 121.061, seen_at: now }, { user_id: "c3", lat: 14.6872, lng: 121.0612, seen_at: now }, { user_id: "c4", lat: 14.668, lng: 121.035, seen_at: now });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const S0 = await p.evaluate(() => __S0);

  // 1) Wallet: ₱500 na minimum
  await login("pedro");
  ok((await p.getAttribute("#ol", "aria-disabled")) == "true" && (await p.textContent("#ol")).includes("₱500"), "technician with ₱300 cannot go online (minimum ₱500)");
  ok((await p.textContent(".wmini")).includes("Minimum ₱500"), "dashboard wallet says minimum ₱500");
  await p.click(".wmini"); await p.waitForTimeout(200);
  const wv = await p.textContent("#auth");
  ok(wv.includes("Pinakamababang top-up: ₱500") && !(await p.locator('[data-ta="200"]').count()), "top-up page: minimum ₱500 and no ₱200 option");
  await p.fill("#ta", "300"); await p.fill("#tref", "1012345678"); await p.setInputFiles("#tpf", path.join(__dirname, "fixtures/nc2.png")); await p.click("#tps");
  ok((await p.textContent("#tpe")).includes("₱500"), "₱300 top-up is refused");
  await p.evaluate(() => scrollTo(0, 0)); await shot("w-1-wallet-min500", false);

  // 2) Edit ng serbisyo: technician ang nagmungkahi
  await login("jun");
  ok(await p.isVisible('[data-edo="950"]') && await p.isVisible('[data-jo="950"]'), "ongoing job shows Edit services and Job order buttons");
  await p.click('[data-edo="950"]'); await p.waitForTimeout(150);
  await p.click('#job-950 [data-edp="0"]'); await p.waitForTimeout(100);
  await p.selectOption("#edc-950", { label: "Aircon Repair" }); await p.waitForTimeout(100);
  await p.click('[data-eda="950"]'); await p.fill("#edn-950", "May isa pang aircon at kailangang i-check ang capacitor"); await p.waitForTimeout(100);
  const est = await p.textContent("#job-950 .edf");
  ok(est.includes("Tinatayang bagong presyo"), "editor shows the estimated new price");
  await p.evaluate(() => $("job-950").querySelector(".edf").scrollIntoView({ block: "center" })); await shot("ed-1-tech-edit", false);
  await p.click('[data-esd="950"]'); await p.waitForTimeout(300);
  const e1 = await p.evaluate(() => __DB.booking_edits[0]);
  ok(e1 && e1.status == "hinihintay" && e1.ok_t && !e1.ok_c, "technician's change waits for the customer's approval");
  const card = await p.textContent("#job-950");
  ok(card.includes("Technician: ✓ Aprubado") && card.includes("Customer: Hinihintay") && !(await p.isVisible('#job-950 [data-s="Natapos"]')), "card shows both approvals and blocks finishing the job");
  await p.evaluate(() => $("job-950").querySelector(".edq").scrollIntoView({ block: "center" })); await shot("ed-2-tech-waiting", false);

  // 3) Customer: aprubahan
  await login("maria");
  await p.evaluate(() => { TRACK = TX.find(x => x.id == 950); TAB = "find"; show() }); await p.waitForTimeout(300);
  ok(/Binagong serbisyo|Dagdag na trabaho/.test(await p.textContent("#panel")), "customer sees the changed services on the booking");
  await p.evaluate(() => document.querySelector("#panel .edq").scrollIntoView({ block: "center" })); await shot("ed-3-cust-approve", false);
  await p.click("#panel [data-ea]"); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => __DB.bookings.find(x => x.id == 950));
  ok(bk.amt == e1.new_amt && bk.svc.includes("×2") && bk.svc.includes("Aircon Repair"), "after both approve, the booking's services and price are updated");
  ok((await p.textContent("#panel")).includes("Na-update ang serbisyo"), "customer sees the update");
  await p.evaluate(() => document.querySelector("#panel .sum").scrollIntoView({ block: "center" })); await shot("ed-4-cust-updated", false);

  // Customer naman ang nagmungkahi, at tinanggihan ng technician
  await p.click('#panel [data-edo="950"]'); await p.waitForTimeout(150); await p.click('#panel [data-edr="1"]'); await p.click('#panel [data-esd="950"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.booking_edits[1].by_role == "customer" && __DB.booking_edits[1].ok_c), "customer can also propose a change");
  ok(await p.evaluate(() => __DB.cust_pings.some(x => x.user_id == "maria")), "customer's approximate location is shared while the app is open");

  // 4) Technician: tanggihan, job order at resibo, mapa, tapusin
  await login("jun");
  await p.click('#job-950 [data-er]'); await p.waitForTimeout(300);
  ok(await p.evaluate(a => __DB.booking_edits[1].status == "tinanggihan" && __DB.bookings.find(x => x.id == 950).amt == a, bk.amt), "technician rejects: price stays the same");
  const dbx = await p.textContent("#docbox");
  ok(dbx.includes("CF-0950") && dbx.includes("CF-0940") && await p.locator('#docbox [data-rcp="940"]').count() == 1, "dashboard lists job orders and receipts");
  let [dl] = await Promise.all([p.waitForEvent("download"), p.click('#docbox [data-jo="950"]')]);
  ok(/CoolFix-JobOrder-CF-0950\.pdf/.test(dl.suggestedFilename()), "job order PDF downloads");
  [dl] = await Promise.all([p.waitForEvent("download"), p.click('#docbox [data-rcp="940"]')]);
  ok(/CoolFix-Resibo-CF-0940\.pdf/.test(dl.suggestedFilename()), "receipt PDF downloads from the technician dashboard");
  if (SHOTS) { const jo = path.join(SHOTS, "jo-sample.pdf"); const [d2] = await Promise.all([p.waitForEvent("download"), p.click('#docbox [data-jo="950"]')]); await d2.saveAs(jo) }
  await p.evaluate(() => $("docbox").scrollIntoView({ block: "start" })); await shot("jo-1-tech-docs", false);
  const nb = await p.textContent("#ncbox");
  ok(nb.includes("4 customer") || nb.includes("3 customer"), "dashboard counts active customers nearby");
  await p.evaluate(() => scrollTo(0, 0)); await shot("map-0-tech-top", false);
  await p.waitForTimeout(1500);
  ok(await p.isVisible("#ncslot .ncim"), "map of nearby customers is always visible on the dashboard");
  const pins = await p.evaluate(() => NI.lay.length);
  ok(pins >= 3, "map shows my pin plus customer pins (" + pins + ")");
  ok(!(await p.textContent("#ncbox")).includes("Maria"), "map shows no customer names");
  await p.evaluate(() => $("ncbox").scrollIntoView({ block: "start" })); await shot("map-2-inline", false);
  await p.click('[data-t="wl"]'); await p.waitForTimeout(300); await p.click('[data-t="dash"]'); await p.waitForTimeout(500);
  ok(await p.evaluate(() => document.querySelectorAll(".ncim").length == 1 && !!$("ncslot").querySelector(".ncim")), "the same map moves back after re-render");
  await p.click('#job-950 [data-s="Natapos"]'); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.bookings.find(x => x.id == 950).status == "Natapos"), "technician finishes the job with the updated price");

  // 5) Incident report
  await p.click('[data-t="cs"]'); await p.waitForTimeout(200);
  ok((await p.textContent("#auth")).includes("Incident report"), "technician has an Incident tab");
  await p.selectOption("#ic", "pinsala"); await p.selectOption("#ib", "950"); await p.fill("#ip", "12 Mabini St, Quezon City");
  await p.fill("#it", "Nabasag ang lumang capacitor habang tinatanggal at may konting nasunog sa wiring. Walang nasaktan.");
  await p.setInputFiles("#ifi", [{ name: "sira-capacitor.png", mimeType: "image/png", buffer: fs.readFileSync(path.join(__dirname, "fixtures/nc2.png")) }, { name: "video.mp4", mimeType: "video/mp4", buffer: Buffer.alloc(2048) }]); await p.waitForTimeout(200);
  ok((await p.textContent(".ifl")).includes("video.mp4"), "can attach a picture and a video");
  await p.evaluate(() => scrollTo(0, 0)); await shot("ir-1-tech-form");
  await p.click("#is"); await p.waitForTimeout(400);
  const r = await p.evaluate(() => __DB.reports.at(-1));
  ok(r.kind == "incident" && r.files.length == 2 && r.booking_id == 950, "incident report saved with 2 attachments");
  await shot("ir-2-tech-sent", false);
  await login("admin"); await p.setViewportSize({ width: 1280, height: 900 });
  await p.click('[data-t="rp"]'); await p.waitForTimeout(200); await p.click('[data-rpf="incident"]'); await p.waitForTimeout(200);
  const ad = await p.textContent("#auth");
  ok(ad.includes("Incident report") && ad.includes("video.mp4") && ad.includes("Jun Bautista"), "admin sees the incident with attachments");
  await shot("ir-3-admin", false);
  await p.click('[data-t="wl"]'); await p.waitForTimeout(200);
  ok(await p.inputValue("#tmin") == "500" && await p.inputValue("#wmin") == "500", "admin wallet settings show ₱500 minimums");
  // Active button ng ₱500 minimum: i-off (trial), tapos i-activate ulit
  ok((await p.textContent("#wact")).includes("I-off") && (await p.textContent(".wact")).includes("ACTIVE"), "wallet minimum shows ACTIVE with an I-off button");
  await p.click("#wact"); await p.waitForTimeout(300);
  ok((await p.textContent(".wact")).includes("NAKA-OFF") && (await p.textContent("#wact")).includes("I-activate"), "turning off shows NAKA-OFF");
  ok(await p.evaluate(() => __DB.settings.find(x => x.key == "wallet_required").value === false), "wallet_required saved as false");
  await p.evaluate(() => scrollTo(0, 0)); await shot("wa-1-off", false);
  await p.click("#wact"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.settings.find(x => x.key == "wallet_required").value === true), "re-activating saves true");
  await shot("wa-2-on", false);

  // 6) Lahat ng customer na may account ay may pin: address → pin (admin backfill at sa unang login ng customer)
  await p.evaluate(() => { geoAddr = async a => a.includes("Malolos") ? { lat: 14.8433, lng: 120.8114 } : a.includes("Baliwag") ? { lat: 14.9545, lng: 120.8967 } : null;
    const T = new Date().toISOString(); __DB.profiles.push({ id: "ana", role: "customer", name: "Ana Cruz", email: "ana@test.com", phone: "09170000001", addr: "Malolos, Bulacan", created_at: T, online: false, google: false }, { id: "ben", role: "customer", name: "Ben Ramos", email: "ben@test.com", phone: "09170000002", addr: "Baliwag, Bulacan", created_at: T, online: false, google: false }); __users.push({ id: "ben", email: "ben@test.com", password: "password123" }) });
  await login("admin"); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !!__DB.cust_pings.find(x => x.user_id == "ana" && x.src == "addr")), "admin login pins existing customers from their address");
  await p.evaluate(() => { __DB.cust_pings = __DB.cust_pings.filter(x => x.user_id != "ben") });
  await ctx.setGeolocation(null).catch(() => { });
  await login("ben"); await p.waitForTimeout(1200);
  ok(await p.evaluate(() => !!__DB.cust_pings.find(x => x.user_id == "ben")), "a customer gets a pin as soon as they log in");
  ok(!errs.length, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
