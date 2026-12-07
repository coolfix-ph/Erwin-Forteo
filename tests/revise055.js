// Test ng customer revisions (055-057): Company "Soon to open", Facebook at mobile number sa sign-up, opsyonal na ID,
// nakalimutang email, account ng customer (pagbura), paalala sa ladder, palit ng schedule, cancellation fee,
// Service Receipt na may 8% tax, at QR ng GCash/BDO sa top-up.
// Patakbuhin: node tests/revise055.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const TYPES = { ".js": "application/javascript", ".html": "text/html", ".png": "image/png", ".svg": "image/svg+xml" };
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"], serviceWorkers: "block" }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message); if (process.env.DBG) console.log("PAGEERR", e.stack) });
  const shot = async (n, full = true) => { if (SHOTS) await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: full }) };
  const el = async (sel, n) => { if (SHOTS) await p.locator(sel).first().screenshot({ path: path.join(SHOTS, n + ".png") }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1"); try { Object.defineProperty(Notification, "permission", { get: () => "default" }) } catch (e) { } });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, company_id: null, company_name: "", company_ok: false, ...x });
    __DB.profiles.push(P("admin", "admin", "CoolFix Admin", { phone: "09170000000" }), P("jun", "technician", "Jun Bautista", { phone: "09175550000" }));
    ["admin", "jun"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.wallets.push({ tech_id: "jun", balance: 1000 });
    __DB.settings.push({ key: "booking_fee", value: 49 }, { key: "cancel_fee", value: 100 }, { key: "receipt_tax_pct", value: 8 });
  });
  const login = async (email) => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(250) } await p.fill("#f_e", email); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(800) };
  const tab = async t => { await p.click(`[data-t=${t}]`); await p.waitForTimeout(300) };

  // #1 #16 #20: sign-up
  await p.click("[data-m=signup]"); await p.waitForTimeout(200);
  ok(!(await p.isVisible("[data-r=company]")) && (await p.textContent(".chip.soon")).includes("Soon to open") && await p.isDisabled(".chip.soon"), "Company sign-up is off and shows Soon to open");
  ok(await p.isVisible("#f_fb") && await p.isVisible("#f_cid"), "customer sign-up asks for Facebook (required) and Valid ID (optional)");
  await p.fill("#f_n", "Maria Reyes"); await p.fill("#f_e", "maria@test.com"); await p.fill("#f_w", "password123"); await p.fill("#f_a", "12 Mabini St, Quezon City");
  await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("mobile number"), "contact number is required");
  await p.fill("#f_p", "918 123 4567"); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("Facebook"), "cannot create an account without Facebook");
  await p.fill("#f_fb", "instagram.com/maria"); await p.click("#go"); await p.waitForTimeout(200);
  ok((await p.textContent("#er")).includes("Mali ang Facebook link"), "a non-Facebook link is rejected");
  await p.fill("#f_fb", "facebook.com/maria.reyes"); await p.setInputFiles("#f_cid", path.join(__dirname, "fixtures/nc2.png"));
  await p.evaluate(() => { document.getElementById("er").textContent = ""; document.querySelector("[data-m=signup]").scrollIntoView({ block: "start" }) }); await shot("cs-1-signup", false);
  ok(await p.evaluate(async () => (await sb.auth.signUp({ email: "x@test.com", password: "password123", options: { data: { role: "company", name: "X", phone: "09170001111" } } })).error.message.includes("Soon to open")), "server also refuses Company sign-up");
  await p.click("#go"); await p.waitForTimeout(900);
  const maria = await p.evaluate(() => __DB.profiles.find(x => x.email == "maria@test.com"));
  ok(maria && maria.phone == "09181234567" && maria.socials.facebook == "https://facebook.com/maria.reyes", "account created with contact number and Facebook");
  ok(maria.docs && maria.docs.cid && maria.docs.cid.path.startsWith(maria.id + "/cid-"), "optional ID uploaded on first log in");

  // #5: ladder sa paalala at sa booking form
  ok((await p.textContent("#pinb")).includes("ladder"), "pinned reminder mentions the ladder");
  await p.click('.cat[data-c="0"]'); await p.click('.sv[data-g="2"][data-x="1"]'); await p.click("#bkgo"); await p.waitForTimeout(300);
  ok((await p.textContent(".ladn")).includes("Walang hagdan"), "booking form reminds to add a ladder or tell the tech");
  // #26: Service Receipt + 8% tax
  const tot0 = await p.textContent("#pr"); await p.check("#wrc"); await p.waitForTimeout(100);
  const sumTxt = await p.textContent("#sum");
  ok(sumTxt.includes("Tax 8%") && tot0 != await p.textContent("#pr"), "asking for a Service Receipt adds 8% tax to the total");
  await p.evaluate(() => document.getElementById("wrc").scrollIntoView({ block: "center" })); await shot("cs-4-book-receipt", false);
  await p.click("#bk"); await p.waitForTimeout(500);
  let bk = await p.evaluate(() => __DB.bookings[__DB.bookings.length - 1]);
  ok(bk.want_receipt === true && bk.tax_amt === 0, "booking saved with Service Receipt request (tax set by server)");
  ok((await p.textContent("#panel")).includes("Service Receipt") && (await p.textContent("#cx")).includes("Libre pa"), "track view shows the receipt and that cancelling is still free");

  // #19: palitan ang petsa at oras
  await p.evaluate(id => { const x = __DB.bookings.find(b => b.id == id); x.status = "Tinanggap"; x.tech_id = "jun"; x.tech_name = "Jun Bautista"; TRACK = upsertTx(JSON.parse(JSON.stringify(x))); trackView() }, bk.id); await p.waitForTimeout(200);
  ok((await p.textContent("#cx")).includes("₱100"), "after the tech accepts, the cancel button shows the ₱100 cancellation fee");
  await p.click("#rsd"); await p.waitForTimeout(300);
  const days = await p.$$("#rsx [data-day]:not([disabled])"); await days[Math.min(3, days.length - 1)].click(); await p.waitForTimeout(150);
  await p.click("#rsx [data-rt]:not([disabled]) >> nth=1"); await p.waitForTimeout(100);
  await p.evaluate(() => document.getElementById("rsx").scrollIntoView({ block: "center" })); await shot("cs-5-resched", false);
  await p.click("#rss"); await p.waitForTimeout(400);
  bk = await p.evaluate(id => __DB.bookings.find(b => b.id == id), bk.id);
  ok(bk.sched_at && new Date(bk.sched_at) > Date.now() + 86400e3, "customer moved the booking to a new date and time");
  ok((await p.textContent("#panel")).includes("Napalitan na ang schedule"), "new schedule is confirmed on screen");

  // #15: cancel na may fee
  await p.click("#cx"); await p.waitForTimeout(100);
  ok(await p.isVisible("#cxc") && (await p.textContent("#cxc")).includes("cancellation fee na ₱100"), "cancel asks for confirmation and shows the fee");
  await p.evaluate(() => document.getElementById("cxc").scrollIntoView({ block: "center" })); await shot("cs-6-cancel-fee", false);
  await p.click("#cxy"); await p.waitForTimeout(400);
  bk = await p.evaluate(id => __DB.bookings.find(b => b.id == id), bk.id);
  ok(bk.status == "Kinansela" && bk.cancel_fee == 100, "cancelling an accepted booking records the ₱100 fee");
  ok((await p.textContent("#panel")).includes("Idadagdag ito sa bayad ng susunod mong booking"), "customer is told the fee goes on the next booking");
  // Susunod na booking: kasama ang cancellation fee
  await p.click("#bh"); await p.waitForTimeout(300);
  await p.click('.cat[data-c="0"]'); await p.click('.sv[data-g="2"][data-x="1"]'); await p.click("#bkgo"); await p.waitForTimeout(300);
  ok((await p.textContent("#sum")).includes("Cancellation fee"), "next booking summary includes the unpaid cancellation fee");
  await p.click("#bk"); await p.waitForTimeout(500);
  const bk2 = await p.evaluate(() => __DB.bookings[__DB.bookings.length - 1]);
  ok(bk2.cancel_due == 100 && await p.evaluate(id => __DB.bookings.find(b => b.id == id).cancel_paid_by, bk.id) == bk2.id, "the fee is charged on the next booking once");
  // Humingi ng Service Receipt habang aktibo, at tapusin ang trabaho
  await p.check("#rqr"); await p.waitForTimeout(300);
  ok(await p.evaluate(id => __DB.bookings.find(b => b.id == id).want_receipt, bk2.id), "customer can ask for a Service Receipt on an active booking");
  await p.evaluate(id => { const x = __DB.bookings.find(b => b.id == id); x.status = "Natapos"; x.final_amt = x.amt; x.tax_amt = Math.round((x.amt + x.booking_fee - x.discount) * .08); x.done_at = new Date().toISOString(); TRACK = upsertTx(JSON.parse(JSON.stringify(x))); trackView() }, bk2.id); await p.waitForTimeout(300);
  const b2 = await p.evaluate(id => __DB.bookings.find(b => b.id == id), bk2.id), bill = await p.textContent("#panel .sum");
  ok(bill.includes("Service Receipt") && bill.includes("Cancellation fee") && bill.includes((b2.amt + 49 + 100 + b2.tax_amt).toLocaleString("en-PH")), "final bill = service + booking fee + cancellation fee + 8% tax");
  await p.evaluate(() => document.querySelector("#panel .sum").scrollIntoView({ block: "center" })); await shot("cs-7-bill-tax", false);

  // #7: account ng customer
  await tab("me");
  const acc = await p.textContent("#auth");
  ok(acc.includes("Facebook at Valid ID") && acc.includes("Naka-upload na") && acc.includes("Palitan ang password") && acc.includes("Burahin ang account ko"), "customer account has Facebook, ID, change password/email and delete");
  await p.evaluate(() => { document.getElementById("acct").open = true; document.getElementById("cdel").open = true; document.getElementById("cacct").scrollIntoView({ block: "start" }) }); await shot("cs-3-account", false);
  await p.fill("#cfb", "fb.com/maria.r"); await p.click("#cfbb"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.profiles.find(x => x.email == "maria@test.com").socials.facebook) == "https://fb.com/maria.r", "customer can update their Facebook link");
  // Nakalimutan ang email
  await p.click("#lo"); await p.waitForTimeout(300);
  await p.click("#fem"); await p.fill("#fe_p", "0918 123 4567"); await p.click("#fe_go"); await p.waitForTimeout(300);
  ok((await p.textContent("#fe_r")).includes("ma***@te***.com"), "forgot email: finds the masked email by mobile number");
  await shot("cs-2-forgot-email", false);
  await p.click("#fe_pw"); await p.waitForTimeout(200); await p.fill("#f_e", "maria@test.com"); await p.click("#fp"); await p.waitForTimeout(200);
  ok(await p.evaluate(() => (window.__reset || []).includes("maria@test.com")), "forgot password still sends a reset link");
  // Burahin ang account
  await login("maria@test.com"); await tab("me");
  await p.evaluate(() => { document.getElementById("cdel").open = true });
  await p.click("#cdb"); ok((await p.textContent("#cde")).includes("BURAHIN"), "delete asks to type BURAHIN");
  await p.fill("#cdx", "burahin"); await p.click("#cdb"); await p.waitForTimeout(500);
  ok((await p.textContent("#auth")).includes("Nabura na ang account mo") && await p.evaluate(() => __DB.profiles.find(x => x.name == "Binurang account" && x.phone == "" && !x.socials.facebook)), "customer deleted the account; personal info removed, booking records kept");
  ok(!(await p.evaluate(() => __users.some(u => u.email == "maria@test.com"))), "deleted customer can no longer log in");

  // #9: QR ng GCash at BDO sa top-up
  await login("jun@test.com"); await tab("wl");
  const qw = await p.textContent(".qrw");
  ok(["GCash", "Maya", "GoTyme Bank", "BDO"].every(x => qw.includes(x)) && await p.locator(".qrw img").count() == 4 && await p.evaluate(() => [...document.querySelectorAll(".qrw img")].every(i => i.naturalWidth > 0)), "tech wallet shows the GCash, Maya, GoTyme and BDO QR codes");
  ok(["GCash", "Maya", "GoTyme Bank", "BDO"].every(x => qw.includes(x)) && (await p.textContent("#tmth")).includes("GoTyme"), "tech can pick any of the four when submitting the receipt");
  await p.evaluate(() => document.querySelector(".qrw").scrollIntoView({ block: "start" })); await shot("cs-8-wallet-qr", false);
  await login("admin@test.com"); await tab("wl");
  await p.setInputFiles("[data-qru=gcash]", path.join(__dirname, "fixtures/nc2.png")); await p.waitForTimeout(400);
  await p.fill("#n_bdo", "0012 3456 7890"); await p.fill("#a_bdo", "CoolFix"); await p.fill("#cxf", "150"); await p.click("#qrs"); await p.waitForTimeout(300);
  const ti = await p.evaluate(() => __DB.settings.find(x => x.key == "topup_info").value);
  ok(ti.gcash.qr && !ti.bdo.qr && ti.bdo.number == "001234567890" && await p.evaluate(() => __DB.settings.find(x => x.key == "cancel_fee").value) == 150, "admin can replace a QR code, set the BDO account and the cancellation fee");
  await p.evaluate(() => document.getElementById("qradm").scrollIntoView({ block: "start" })); await shot("cs-9-admin-qr", false);
  await p.click("#wss"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => !!__DB.settings.find(x => x.key == "topup_info").value.gcash.qr), "saving the old wallet settings keeps the uploaded QR");
  await login("jun@test.com"); await tab("wl");
  ok((await p.getAttribute(".qrw img", "src")) != "img/pay/gcash.jpg" && await p.locator(".qrw img").count() == 4, "tech sees the admin's new GCash QR");

  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
