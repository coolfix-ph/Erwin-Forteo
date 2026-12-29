// Test ng 033: CCTV at Internet Technician, pinakamalapit na technician, naka-save na technician,
// paalala sa paglilinis ng aircon, at boses ng alerto para sa technician at customer.
// Patakbuhin: node tests/revise033.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { openCats, pickCat, openFold } = require("./cats");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  await ctx.addInitScript(() => {
    localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); localStorage.setItem("cf_dl_x", Date.now());
    try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { }
    window.__said = [];
    try { navigator.geolocation.getCurrentPosition = ok => setTimeout(() => ok({ coords: { latitude: 14.68, longitude: 121.05 } }), 0) } catch (e) { }
    window.SpeechSynthesisUtterance = class { constructor(t) { this.text = t } };
    Object.defineProperty(window, "speechSynthesis", { value: { speak: u => { if (u.text.trim()) window.__said.push(u.text) }, cancel() { }, getVoices: () => [] } });
  });
  await p.clock.install();
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("maria", "customer", "Maria Reyes"),
      P("jun", "technician", "Jun Bautista", { services: ["Aircon cleaning", "Aircon repair", "CCTV", "Internet"] }),
      P("ana", "technician", "Ana Cruz", { services: ["Aircon cleaning", "CCTV"], lat: 14.70, lng: 121.07 }),
      P("rico", "technician", "Rico Santos", { services: ["Aircon cleaning", "Internet"], lat: 14.66, lng: 121.02 }),
      P("ben", "technician", "Ben Dela Paz", { services: ["Aircon cleaning", "CCTV"], lat: 14.45, lng: 121.05 }));
    ["maria", "jun", "ana", "rico", "ben"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    ["jun", "ana", "rico", "ben"].forEach(t => __DB.wallets.push({ tech_id: t, balance: 1000 }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
    // Huling aircon cleaning ni Maria kay Jun: 4 na buwan na ang nakaraan.
    const old = new Date(Date.now() - 125 * 864e5).toISOString();
    __DB.bookings.push({ id: 900, code: "CF-0900", customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Window Non-Inverter 1.0 HP ×2", items: { cart: [{ c: "Aircon cleaning", n: "Window Non-Inverter 1.0 HP", q: 2 }], extras: [] }, address: "12 Mabini St, Quezon City", status: "Natapos", amt: 1800, booking_fee: 49, discount: 0, promo: "", extra_amt: 0, final_amt: 1800, rate: 20, created_at: old, updated_at: old, done_at: old, warranty_of: null, q_status: "wala", rating: 5 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800); await p.evaluate(() => { CAT.forEach(c => delete c.off); if (VIEW == "home") home() }) }; // 040: buksan muna ang mga "Soon to open" para masubok
  const catIdx = t => p.evaluate(t => CAT.findIndex(c => c.t == t), t);
  const said = () => p.evaluate(() => window.__said.slice());

  // 1) Sign-up ng technician: CCTV at Internet
  await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(200);
  const chips = await p.textContent("#auth"); ok(chips.includes("CCTV") && chips.includes("Internet"), "technician sign-up lists CCTV and Internet");
  await p.click("[data-m=login]"); await p.waitForTimeout(150);

  // 2) Customer: paalala sa paglilinis at mga bagong category
  await login("maria@test.com");
  let home = await p.textContent("#panel");
  ok(home.includes("CCTV Technician") && home.includes("Internet Technician"), "home lists CCTV and Internet Technician");
  ok(home.includes("Oras na para ipalinis ulit ang aircon mo") && home.includes("4 buwan na"), "customer sees the cleaning reminder after 4 months");
  await p.evaluate(() => document.querySelector(".clr").scrollIntoView({ block: "center" })); await shot("rv-1-cust-reminder", false);
  await openCats(p); await p.evaluate(() => document.querySelector(".cats").scrollIntoView({ block: "center" })); await shot("rv-2-home-cctv-internet", false);

  // 3) CCTV: kada camera. Walang listahan ng technician; ang app ang pipili ng pinakamalapit.
  const addCctv = async () => { await p.evaluate(() => { cat = null; home() }); await pickCat(p, `.cat[data-c="${await catIdx("CCTV Technician")}"]`); await p.waitForTimeout(200); await p.click('.sv[data-g="0"][data-x="1"]'); await p.waitForTimeout(200); await p.fill(".qn", "4"); await p.dispatchEvent(".qn", "change"); await p.waitForTimeout(250) };
  await pickCat(p, `.cat[data-c="${await catIdx("CCTV Technician")}"]`); await p.waitForTimeout(200);
  await shot("rv-3-cctv-prices");
  await p.evaluate(() => { cat = null; home() });
  await addCctv();
  ok((await p.textContent("#cart")).includes("₱3,200") && (await p.textContent("#cart")).includes("kada camera"), "4 cameras x ₱800 = ₱3,200");
  home = await p.textContent("#panel");
  ok(await p.locator("#panel .t").count() == 0 && !/Jun Bautista|Ana Cruz|Rico Santos|Ben Dela Paz/.test(home), "no technician list or names on the customer dashboard");
  ok(home.includes("Ang app ang pipili ng"), "customer is told the app picks the nearest technician");
  ok(await p.evaluate(() => [...document.querySelectorAll("#pins text")].length == 0), "map pins show no technician initials");
  await p.evaluate(() => $("bkgo").scrollIntoView({ block: "center" })); await shot("rv-4-auto-book", false);
  await p.click("#bkgo"); await p.waitForTimeout(300);
  let pk = await p.textContent("#panel");
  ok(await p.evaluate(() => VIEW == "pick" && sel.id == "jun"), "app auto-picks the nearest technician (Jun, 0.2 km)");
  ok(pk.includes("Pinakamalapit na technician") && !pk.includes("Jun") && !(await p.isVisible("#mg")), "booking form hides the technician's name");
  await p.evaluate(() => scrollTo(0, 0)); await shot("rv-5-auto-form", false);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const nb1 = await p.evaluate(() => __DB.bookings.at(-1)); ok(nb1.tech_id == "jun", "booking goes to Jun");
  ok(!(await p.textContent("#panel")).includes("Jun"), "tracking hides the name while waiting");

  // 4) Tumanggi si Jun: susunod na pinakamalapit (Ana) ang pipiliin
  await p.evaluate(id => sb.from("bookings").update({ status: "Tinanggihan" }).eq("id", id), nb1.id); await p.waitForTimeout(200);
  await p.evaluate(() => { TRACK = null; CART = []; cat = null; home() }); await addCctv();
  await p.click("#bkgo"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => sel.id == "ana"), "after Jun declines, the app picks the next nearest (Ana)");
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const nb = await p.evaluate(() => __DB.bookings.at(-1)); ok(nb.tech_id == "ana", "booking goes to Ana");

  // 5) Boses ng customer + i-save si Ana pagkatanggap
  await p.evaluate(id => sb.from("bookings").update({ status: "Papunta na" }).eq("id", id), nb.id); await p.waitForTimeout(200);
  ok((await said()).includes("Tinanggap ni CoolGuys ang booking mo."), "customer hears: Tinanggap ni CoolGuys ang booking mo");
  await p.evaluate(id => { TRACK = TX.find(b => b.id == id); trackView() }, nb.id); await p.waitForTimeout(200);
  ok((await p.textContent("#panel")).includes("Tingnan ang profile ni Ana"), "name and profile show after the technician accepts");
  await p.click('[data-sv="ana"]'); await p.waitForTimeout(250);
  ok(await p.evaluate(() => __DB.saved_techs.some(x => x.customer_id == "maria" && x.tech_id == "ana")), "customer saved Ana from the tracking screen");
  await p.evaluate(() => scrollTo(0, 0)); await shot("rv-6-save-after-accept", false);
  await p.evaluate(() => sb.from("profiles").update({ lat: 14.6815, lng: 121.0505 }).eq("id", "ana")); await p.waitForTimeout(200);
  ok((await said()).includes("Malapit na ang technician sa location mo."), "customer hears: Malapit na ang technician");
  await shot("rv-8-cust-near", false);
  await p.evaluate(id => sb.from("bookings").update({ status: "Dumating na" }).eq("id", id), nb.id); await p.waitForTimeout(200);
  ok((await said()).includes("Dumating na ang technician, bess. Labasin mo na."), "customer hears: Dumating na ang technician, bess");
  await p.evaluate(id => sb.from("bookings").update({ status: "Natapos" }).eq("id", id), nb.id); await p.waitForTimeout(200);

  // 6) Home: naka-save at paalala; I-book ulit kay Jun mula sa paalala
  await p.evaluate(() => { TRACK = null; CART = []; cat = null; home() }); await p.waitForTimeout(200);
  ok((await p.textContent("#panel")).includes("I-book ulit"), "home lists saved techs with I-book ulit");
  await openFold(p, "savd"); await p.evaluate(() => document.querySelector(".savd").scrollIntoView({ block: "center" })); await shot("rv-7-home-saved", false);
  await p.click("[data-clb]"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => VIEW == "pick" && sel && sel.id == "jun" && CART.length == 1 && CART[0].q == 2 && /Window Non-Inverter 1.0 HP/.test(CART[0].n)), "reminder rebooks the same cleaning with Jun");
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const nb3 = await p.evaluate(() => __DB.bookings.at(-1)); ok(nb3.tech_id == "jun" && /Aircon Cleaning/.test(nb3.svc), "rebooked cleaning saved");
  await p.click("[data-t=me]"); await p.waitForTimeout(200);
  ok((await p.textContent("#auth")).includes("Boses ng alerto"), "customer account has the voice toggle");
  await p.evaluate(() => document.querySelector(".vbox").scrollIntoView({ block: "center" })); await shot("rv-9-cust-account", false);

  // 8) Technician: paalala sa customer at boses na umuulit kada 2 minuto
  await p.evaluate(id => { const x = __DB.bookings.find(b => b.id == id); x.status = "Kinansela" }, nb3.id);
  await login("jun@test.com");
  const dash = await p.textContent("#auth");
  ok(dash.includes("kailangan na ulit ipalinis") && dash.includes("Maria Reyes"), "technician sees customers due for cleaning");
  ok(dash.includes("Boses ng alerto"), "technician dashboard has the voice toggle");
  await p.evaluate(() => document.querySelector(".clr").scrollIntoView({ block: "center" })); await shot("rv-10-tech-reminder", false);
  await p.evaluate(() => { window.__said.length = 0 });
  await p.evaluate(() => sb.from("bookings").insert({ customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista", svc: "Aircon Cleaning: Window Non-Inverter 1.0 HP", items: { cart: [{ c: "Aircon cleaning", n: "Window Non-Inverter 1.0 HP", q: 1 }], extras: [] }, address: "12 Mabini St", amt: 900 }));
  await p.waitForTimeout(150);
  ok((await said()).filter(x => x == "May customer ka, kuys!").length == 1, "technician hears: May customer ka, kuys!");
  await p.evaluate(() => document.querySelector(".vbox").scrollIntoView({ block: "center" })); await shot("rv-11-tech-new", false);
  await p.clock.fastForward(120000); await p.waitForTimeout(50);
  ok((await said()).filter(x => x == "May customer ka, kuys!").length == 2, "voice repeats after 2 minutes while not accepted");
  const jb = await p.evaluate(() => __DB.bookings.at(-1).id);
  await p.click(`[data-s="Papunta na"][data-b="${jb}"]`); await p.waitForTimeout(300);
  const n2 = (await said()).length; await p.clock.fastForward(120000); await p.waitForTimeout(50);
  ok((await said()).length == n2, "voice stops after the booking is accepted");
  await p.evaluate(async () => { const c = CONVS[0] || (await sb.from("conversations").insert({ customer_id: "maria", tech_id: "jun", cust_name: "Maria Reyes", tech_name: "Jun Bautista" }).select().single()).data; await sb.from("messages").insert({ conv_id: c.id, sender: "c", body: "Kuya, nasaan na po kayo?" }) });
  await p.waitForTimeout(200);
  ok((await said()).includes("Kuys, may customer na nag-message."), "technician hears: Kuys may customer na nag-message");
  await p.evaluate(() => $("ol").click()); await p.waitForTimeout(300); const n4 = (await said()).length; await p.clock.fastForward(120000); await p.waitForTimeout(50);
  ok((await said()).length == n4, "no voice while the technician is offline");
  await p.evaluate(() => $("ol").click()); await p.waitForTimeout(500);
  ok((await said()).length > n4, "voice resumes when the technician goes online");
  // Mensahe: walang tunog kapag naka-OFF
  await p.evaluate(() => localStorage.setItem("cf_voice", "0")); const n3 = (await said()).length; await p.clock.fastForward(120000); await p.waitForTimeout(50);
  ok((await said()).length == n3, "no voice when the toggle is OFF");
  await p.evaluate(() => closeTM()); await p.click("[data-t=rg]"); await p.waitForTimeout(300);
  const rgT = await p.textContent("#auth"); ok(!rgT.includes("Market reference") && rgT.includes("Rate guide ng CoolFix"), "technician rate guide has no market reference");
  await p.evaluate(() => scrollTo(0, 0)); await shot("rv-12-tech-rate-guide", false);
  await login("maria@test.com"); await p.click("[data-t=rg]"); await p.waitForTimeout(300);
  ok(!(await p.textContent("#auth")).includes("Market reference") && (await p.textContent("#auth")).includes("Rate guide ng CoolFix"), "customer rate guide has no market reference");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
