// Test ng company account, technician na under ng company, condo/subdivision (parking at PMO permit),
// window inverter/non-inverter, at warranty (cleaning 7 araw, repair 45 araw).
// Patakbuhin: node tests/company.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const { pickCat } = require("./cats");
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
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js*", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin"), P("maria", "customer", "Maria Reyes"));
    ["admin", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  const logout = async () => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } };
  const login = async (email, pw = "password123") => { await logout(); await p.fill("#f_e", email); await p.fill("#f_w", pw); await p.click("#go"); await p.waitForTimeout(700) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };

  // 1) Sign-up screen: may illustration at tatlong uri ng account
  await p.click("[data-m=signup]"); await p.waitForTimeout(200);
  ok(await p.isVisible("img.suart") && await p.evaluate(() => document.querySelector("img.suart").naturalWidth > 0), "sign-up shows the technician illustration");
  ok(!(await p.isVisible("[data-r=company]")) && (await p.textContent(".chip.soon")).includes("Soon to open"), "Company sign-up is closed for now (Soon to open)");
  await p.evaluate(() => { CO_OPEN = true; window.__CO_OPEN = true; authView() }); await p.waitForTimeout(150); // ang natitirang test: kapag binuksan na ulit
  ok(await p.isVisible("[data-r=company]"), "sign-up offers a Company account when opened");
  await shot("co-1-signup-art", false);

  // 2) Company sign-up
  await p.click("[data-r=company]"); await p.waitForTimeout(150);
  await p.fill("#f_n", "Juan Dela Cruz"); await p.fill("#f_p", "9171112222"); await p.fill("#f_e", "lamig@test.com"); await p.fill("#f_w", "password123");
  await p.click("#go"); ok((await p.textContent("#er")).includes("company"), "company sign-up needs a company name");
  await p.fill("#f_co", "Lamig Aircon Services"); await p.fill("#f_rg", "DTI 1234567"); await p.fill("#f_a", "Brgy. Pinyahan, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */
  await shot("co-2-company-signup");
  await p.click("#go"); await p.waitForTimeout(700);
  const cid = await p.evaluate(() => __DB.companies[0] && __DB.companies[0].id);
  ok(cid && await p.evaluate(() => __DB.profiles.find(x => x.email == "lamig@test.com").role == "company"), "company account and company record created");
  ok((await p.textContent("#auth")).includes("Sinusuri pa ng CoolFix"), "new company sees it is under review");

  // 3) Admin: aprubahan ang company
  await login("admin@test.com"); await p.setViewportSize({ width: 1280, height: 900 }); await tab("cp");
  ok((await p.textContent("#auth")).includes("Lamig Aircon Services"), "admin sees the company");
  await shot("co-3-admin-company");
  await p.click(`[data-cps="${cid}"][data-st="aprubado"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.companies[0].status == "aprubado"), "admin approves the company");
  await p.setViewportSize({ width: 420, height: 900 });

  // 4) Technician sign-up: under ng company
  await logout(); await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(300);
  await p.fill("#f_n", "Ben Cruz"); await p.fill("#f_p", "9183334444"); await p.fill("#f_e", "ben@test.com"); await p.fill("#f_w", "password123");
  await p.click('[data-v="Aircon cleaning"]'); await p.click('[data-v="Aircon repair"]'); await p.fill("#f_a", "Quezon City"); await p.selectOption("#f_it", { index: 1 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */ 
  await p.click('[data-un="1"]'); await p.waitForTimeout(200);
  ok(await p.inputValue("#f_n") == "Ben Cruz", "choosing 'under a company' keeps what was typed");
  await p.click("#go"); ok((await p.textContent("#er")).includes("company"), "must pick the company");
  await p.selectOption("#f_ci", cid);
  await p.click("[data-ct=nc2]"); await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png")); await p.setInputFiles("#fd_nc2", path.join(__dirname, "fixtures/nc2.png"));
  await shot("co-4-tech-signup-company");
  await p.click("#go"); await p.waitForTimeout(800);
  const ben = await p.evaluate(() => __DB.profiles.find(x => x.email == "ben@test.com"));
  ok(ben.company_id == cid && ben.company_name == "Lamig Aircon Services" && !ben.company_ok, "technician linked to company, waiting for confirmation");
  await tab("me"); ok((await p.textContent("#auth")).includes("Hinihintay ang company"), "technician account shows the company status");
  await shot("co-5-tech-account-company");
  // Ikalawang technician: company na wala sa listahan
  await logout(); await p.click("[data-m=signup]"); await p.click("[data-r=technician]"); await p.waitForTimeout(300);
  await p.fill("#f_n", "Solo Reyes"); await p.fill("#f_p", "9185556666"); await p.fill("#f_e", "solo@test.com"); await p.fill("#f_w", "password123");
  await p.click('[data-v="Aircon cleaning"]'); await p.fill("#f_a", "Pasig"); await p.selectOption("#f_it", { index: 1 }); await p.fill("#f_ha", "12 Mabini St, Brgy Malinis, Quezon City"); await p.evaluate(() => { SUF.pin = { role, lat: 14.676, lng: 121.044 } }); /* pin sa mapa (105) */  await p.click('[data-un="1"]'); await p.selectOption("#f_ci", "other"); await p.fill("#f_cn", "Malamig Corp");
  await p.click("[data-ct=nc2]"); await p.setInputFiles("#fd_vid", path.join(__dirname, "fixtures/nc2.png")); await p.setInputFiles("#fd_nc2", path.join(__dirname, "fixtures/nc2.png"));
  await p.click("#go"); await p.waitForTimeout(800);
  ok(await p.evaluate(() => { const s = __DB.profiles.find(x => x.email == "solo@test.com"); return !s.company_id && s.company_name == "Malamig Corp" }), "unlisted company name is saved");

  // Admin: aprubahan ang dokumento ni Ben (para ma-book) at gawing online
  await p.evaluate(() => { const s = __DB.profiles.find(x => x.email == "ben@test.com"); Object.assign(s, { doc_status: "aprubado", online: true, lat: 14.681, lng: 121.052 }); __DB.wallets.push({ tech_id: s.id, balance: 1000 }) });

  // 5) Company: kumpirmahin si Ben
  await login("lamig@test.com"); await p.waitForTimeout(300);
  ok((await p.textContent("#auth")).includes("Gustong sumali") && (await p.textContent("#auth")).includes("Ben Cruz"), "company sees Ben's request");
  await shot("co-6-company-request");
  await p.click(`[data-coa="${ben.id}"][data-ok="1"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(id => __DB.profiles.find(x => x.id == id).company_ok, ben.id), "company confirms the technician");

  // 6) Customer: note sa dashboard, inverter, condo + PMO
  await login("maria@test.com"); await p.waitForTimeout(300);
  const home = await p.textContent("#panel");
  ok(home.includes("parking") && home.includes("PMO") && home.includes("₱150"), "customer home shows parking and PMO permit note");
  await shot("co-7-customer-note", false);
  await pickCat(p, '.cat[data-c="0"]'); await p.waitForTimeout(200);
  const cl = await p.textContent("#panel"); ok(cl.includes("Window Type · Inverter") && cl.includes("Window Type · Non-Inverter"), "window type split into inverter and non-inverter");
  await shot("co-8-window-inverter");
  await p.click('.sv[data-g="1"][data-x="1"]'); await p.click("#bkgo"); await p.waitForTimeout(300);
  await p.click('[data-site="condo"]'); await p.waitForTimeout(150);
  ok((await p.textContent("#sitex")).includes("Sagot ng customer ang parking fee"), "condo shows customer pays parking");
  await p.check('[name=pmo][value=tech]'); await p.waitForTimeout(150);
  ok((await p.textContent("#sum")).includes("PMO permit") && (await p.textContent("#pr")).includes("₱1,749"), "PMO by technician adds ₱150 (1250+300+150+49)");
  ok((await p.textContent("#panel")).includes("7 araw sa cleaning") && (await p.textContent("#panel")).includes("45 araw sa repair"), "booking shows 7-day cleaning and 45-day repair warranty");
  await shot("co-9-condo-pmo");
  await p.fill("#ad", "Unit 12B, Avida Tower, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => __DB.bookings.at(-1)); if (process.env.DBG) console.log(bk, await p.textContent("#be").catch(() => ""));
  ok(bk.site == "condo" && bk.pmo == "tech" && bk.pmo_fee == 150 && bk.amt == 1700, "booking saved with condo and ₱150 PMO fee");
  ok((await p.textContent("#panel")).includes("Kasama ang PMO permit"), "tracking shows the PMO fee in the bill");

  // 7) Technician: nakikita ang condo/PMO, tinatapos ang job
  ok(bk.co_hold && await p.evaluate(c => __DB.companies.some(x => x.id == c), bk.co_hold), "booking a company technician directly still goes to the company first (115)");
  await p.evaluate(() => { __DB.bookings.at(-1).co_hold = null });   // naipasa na ng company (company_forward, sinusubok sa cowallet.js)
  await login("ben@test.com"); await p.waitForTimeout(300);
  ok((await p.textContent("#auth")).includes("ikaw ang kukuha"), "technician sees he must get the PMO permit");
  await shot("co-10-tech-job");
  for (const s of ["Papunta na", "Dumating na", "Natapos"]) { await p.click(`[data-s="${s}"]`); await p.waitForTimeout(300); if (await p.isVisible("#tmx")) { await p.click("#tmx"); await p.waitForTimeout(200) } }
  const done = await p.evaluate(() => __DB.bookings.at(-1));
  const days = Math.round((new Date(done.warranty_until) - new Date(done.done_at)) / 864e5);
  ok(done.status == "Natapos" && days == 7, "cleaning gets a 7-day warranty (" + days + ")");
  ok(done.commission == 310, "no commission on the PMO fee (20% of 1550 = 310, got " + done.commission + ")");

  // 8) Repair: 45 araw
  await login("maria@test.com"); await pickCat(p, '.cat[data-c="1"]'); await p.click('.sv[data-g="1"][data-x="0"]'); await p.click("#bkgo"); await p.waitForTimeout(300);
  await p.fill("#ad", "12 Mabini St, Quezon City"); await p.click("#bk"); await p.waitForTimeout(400);
  await p.evaluate(() => { __DB.bookings.at(-1).co_hold = null });   // naipasa na ng company
  await login("ben@test.com");
  for (const s of ["Papunta na", "Dumating na", "Natapos"]) { await p.click(`[data-s="${s}"]`); await p.waitForTimeout(300); if (await p.isVisible("#tmx")) { await p.click("#tmx"); await p.waitForTimeout(200) } }
  const rp = await p.evaluate(() => __DB.bookings.at(-1)); ok(Math.round((new Date(rp.warranty_until) - new Date(rp.done_at)) / 864e5) == 45 && rp.site == "bahay" && rp.pmo_fee == 0, "repair gets a 45-day warranty");

  // 9) Company dashboard: technician at natapos na trabaho
  await login("lamig@test.com"); await p.setViewportSize({ width: 1280, height: 900 }); await p.waitForTimeout(300);
  const cd = await p.textContent("#auth");
  ok(cd.includes("Ben Cruz") && cd.includes(bk.code) && cd.includes(rp.code), "company dashboard lists the technician and both finished jobs");
  await shot("co-11-company-dashboard");
  await p.setViewportSize({ width: 420, height: 900 }); await p.waitForTimeout(200); await shot("co-12-company-phone");

  // 10) Admin: warranty at PMO settings
  await login("admin@test.com"); await p.setViewportSize({ width: 1280, height: 900 }); await tab("wl");
  ok(await p.isVisible("#wdc") && await p.isVisible("#wdr") && await p.isVisible("#wpmo"), "admin can change cleaning/repair warranty and PMO fee");
  await tab("tt"); ok((await p.textContent("#auth")).includes("Lamig Aircon Services"), "admin technician list shows the company");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
