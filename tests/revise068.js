// Test ng customer revisions (068): #13 bawal mag-book ulit kapag may tinanggap nang booking,
// #17 walang "Ipa-quote muna" sa ilalim ng I-book, at #11 walang tax sa Service Receipt.
// Patakbuhin: node tests/revise068.js   (SHOTS=folder para mag-save ng screenshots)
const { chromium } = require("playwright");
const http = require("http"), fs = require("fs"), path = require("path");
const WWW = path.join(__dirname, "..", "www"), SHOTS = process.env.SHOTS;
const srv = http.createServer((q, r) => { const f = path.join(WWW, decodeURIComponent(q.url.split("?")[0]).replace(/\/$/, "/index.html")); fs.readFile(f, (e, d) => { if (e) { r.writeHead(404); return r.end() } r.writeHead(200, { "content-type": f.endsWith(".js") ? "application/javascript" : f.endsWith(".html") ? "text/html" : f.endsWith(".png") ? "image/png" : "application/octet-stream" }); r.end(d) }) });
const ok = (c, m) => { if (!c) throw new Error("FAIL: " + m); console.log("ok -", m) };
(async () => {
  await new Promise(r => srv.listen(0, r)); const url = `http://localhost:${srv.address().port}/`;
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 420, height: 900 }, deviceScaleFactor: 2, geolocation: { latitude: 14.68, longitude: 121.05 }, permissions: ["geolocation"] }); const p = await ctx.newPage();
  const errs = []; p.on("pageerror", e => { if (!/googleapis/.test(e.stack || "")) errs.push(e.message) });
  const shot = async (n, sel) => { if (!SHOTS) return; if (sel) await (await p.$(sel)).screenshot({ path: path.join(SHOTS, n + ".png") }); else await p.screenshot({ path: path.join(SHOTS, n + ".png"), fullPage: true }) };
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_pwa_x", Date.now()); localStorage.setItem("cf_loc", "1") });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, ...x });
    __DB.profiles.push(P("rodel", "technician", "Rodel Santos"), P("jun", "technician", "Jun Bautista", { lat: 14.683 }), P("maria", "customer", "Maria Reyes", { phone: "09181234567" }));
    ["rodel", "jun", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 }, { key: "receipt_tax_pct", value: 8 });
    __DB.bookings.push({ id: 501, code: "CF-501", customer_id: "maria", tech_id: "rodel", cust_name: "Maria Reyes", tech_name: "Rodel Santos", svc: "Aircon Cleaning: Split 1.5 HP", address: "12 Mabini St, QC", amt: 1600, booking_fee: 49, discount: 0, status: "Tinanggap", sched: "Bukas · 9:00 AM", created_at: T, updated_at: T });
  });
  // Screenshot mula sa itaas ng isang element hanggang sa ibaba ng isa pa.
  const span = async (n, a, z) => { if (!SHOTS) return; const r = await p.evaluate(([a, z]) => { const A = document.querySelector(a).getBoundingClientRect(), Z = document.querySelector(z).getBoundingClientRect(); return { x: 0, y: A.top + scrollY - 8, width: innerWidth, height: Z.bottom - A.top + 16 } }, [a, z]); await p.screenshot({ path: path.join(SHOTS, n + ".png"), clip: r, fullPage: true }) };
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(600) };
  const txt = () => p.textContent("#panel");

  // #13: may tinanggap nang booking, kaya walang I-book
  await login("maria");
  await p.click('.cat[data-c="0"]'); await p.click('.sv[data-g="2"][data-x="1"]'); await p.waitForTimeout(200);
  ok(!(await p.$("#bkgo")) && !(await p.$("#gocart")), "no I-book button while a booking is accepted");
  ok((await txt()).includes("May tinanggap ka nang booking kay Rodel"), "home explains why booking is blocked");
  await p.evaluate(() => document.querySelector(".bkl").scrollIntoView({ block: "center" })); await span("bl-1-cust-blocked", "#cart", ".bkl");
  await p.evaluate(() => pick(TECHS.find(t => t.id == "jun"), true)); await p.waitForTimeout(200);
  ok(!(await p.$("#bk")) && (await txt()).includes("Hindi ka muna makakapag-book ulit"), "booking form is also blocked");
  await p.click("[data-bkl]"); await p.waitForTimeout(300);
  ok((await txt()).includes("Rodel"), "the note opens the accepted booking");

  // Kinansela ng technician: puwede na ulit mag-book
  await p.evaluate(() => { const x = __DB.bookings[0]; x.status = "Tinanggihan"; x.tech_cancel_note = "May emergency"; upsertTx(JSON.parse(JSON.stringify(x))); TRACK = null; TAB = 'find'; show(); home() }); await p.waitForTimeout(300);
  if (!(await p.$("#bkgo"))) { await p.click('.cat[data-c="0"]').catch(() => { }); await p.waitForTimeout(200) }
  ok(await p.isVisible("#bkgo") && !(await p.$(".bkl")), "can book again after the technician cancelled");

  // #17 at #11 sa booking form
  await p.click("#bkgo"); await p.waitForTimeout(300);
  ok(!(await p.$(".qask")) && !(await txt()).includes("Ipa-quote muna"), "no quotation request under the I-book button");
  const t0 = await p.textContent("#pr"); await p.check("#wrc"); await p.waitForTimeout(100);
  ok(t0 == await p.textContent("#pr") && !/tax/i.test(await p.textContent("#sum")) && (await p.textContent("#wrc + span")).includes("Walang dagdag na bayad"), "Service Receipt adds no tax");
  await p.evaluate(() => document.getElementById("bk").scrollIntoView({ block: "center" })); await span("bl-2-book-form", "#sum", "#bk");

  // Kinansela ng customer: hindi rin hadlang. Papunta na: hadlang pa rin.
  await p.evaluate(() => { const x = __DB.bookings[0]; x.status = "Kinansela"; upsertTx(JSON.parse(JSON.stringify(x))) });
  ok(await p.evaluate(() => bookLock()) === null, "a booking the customer cancelled does not block");
  await p.evaluate(() => { const x = __DB.bookings[0]; x.status = "Papunta na"; upsertTx(JSON.parse(JSON.stringify(x))) });
  ok(await p.evaluate(() => !!bookLock()), "a booking on the way still blocks");
  ok(!errs.length, "no page errors " + errs.join(" | "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
