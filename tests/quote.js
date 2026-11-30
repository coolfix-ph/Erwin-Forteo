// Test ng listahan ng presyo sa home, quotation bago tanggapin ang booking, at tawad (bawas) mula sa technician.
// Patakbuhin: node tests/quote.js   (SHOTS=folder para mag-save ng screenshots)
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
  await ctx.addInitScript(() => { localStorage.setItem("cf_terms", "2026-11-27"); localStorage.setItem("cf_loc", "1") });
  await p.route("**/vendor/supabase.js", r => r.fulfill({ contentType: "application/javascript", body: fs.readFileSync(path.join(__dirname, "mock-supabase.js"), "utf8") }));
  await p.route("**/config.js", r => r.fulfill({ contentType: "application/javascript", body: 'window.COOLFIX_CONFIG={supabaseUrl:"x",supabaseAnonKey:"y"}' }));
  await p.goto(url); await p.waitForTimeout(300);
  await p.evaluate(() => {
    const T = new Date().toISOString(), P = (id, role, name, x = {}) => ({ id, role, name, email: id + "@test.com", phone: "09171234567", addr: "Quezon City", services: role == "technician" ? ["Aircon cleaning", "Aircon repair"] : [], cert_type: role == "technician" ? "nc2" : null, docs: role == "technician" ? { vid: { path: "v" }, nc2: { path: "n" } } : {}, doc_status: role == "technician" ? "aprubado" : "kulang", doc_note: "", online: role == "technician", lat: 14.681, lng: 121.052, google: false, created_at: T, ...x });
    __DB.profiles.push(P("rodel", "technician", "Rodel Santos"), P("maria", "customer", "Maria Reyes", { phone: "09181234567" }));
    ["rodel", "maria"].forEach(id => __users.push({ id, email: id + "@test.com", password: "password123" }));
    __DB.settings.push({ key: "booking_fee", value: 49 });
  });
  const login = async who => { if (await p.isVisible("#lo")) { await p.click("#lo"); await p.waitForTimeout(200) } await p.fill("#f_e", who + "@test.com"); await p.fill("#f_w", "password123"); await p.click("#go"); await p.waitForTimeout(600) };
  const txt = () => p.textContent("#panel");

  // 1) Customer: may listahan ng presyo sa home, at paalala na hindi kasama ang materyales
  await login("maria");
  ok(await p.isVisible(".plist") && (await p.$$(".plist .pl")).length > 3, "customer home lists service prices");
  ok((await txt()).includes("Hindi kasama ang parts o materials na bibilhin"), "materials-not-included note under the prices");
  await p.click(".plist .pl summary"); await p.waitForTimeout(150);
  ok((await p.textContent(".plist .pl[open]")).includes("₱"), "tapping a service shows its prices");
  await shot("qt-1-home-prices", "#panel");
  await p.click(".plist .pl summary"); await p.waitForTimeout(100);
  await p.click('.cat[data-c="0"]'); ok((await txt()).includes("Hindi kasama ang parts o materials na bibilhin"), "note also shows inside a category");
  await p.click('.sv[data-g="2"][data-x="1"]'); await p.click("#panel .t"); await p.waitForTimeout(200);
  await p.click("#bk"); await p.waitForTimeout(400);
  const bk = await p.evaluate(() => __DB.bookings[0]);

  // 2) Technician: tawad (bawas) habang "Bago" pa, bago tanggapin
  await login("rodel");
  ok((await p.textContent(`#job-${bk.id}`)).includes("Magpadala muna ng quotation bago tanggapin"), "technician can send a quotation before accepting");
  await p.click(`#job-${bk.id} .qf summary`); await p.selectOption(`#qk-${bk.id}`, "-1"); await p.fill(`#qa-${bk.id}`, "99999"); await p.fill(`#qn-${bk.id}`, "Tawad"); await p.click(`[data-q="${bk.id}"]`); await p.waitForTimeout(200);
  ok((await p.textContent("#de")).includes("Masyadong malaki ang bawas"), "a discount larger than the price is blocked");
  await p.fill(`#qa-${bk.id}`, "300"); await p.fill(`#qn-${bk.id}`, "Tawad para sa suki"); await shot("qt-2-tech-tawad-form", `#job-${bk.id}`);
  await p.click(`[data-q="${bk.id}"]`); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.bookings[0].q_amt) == -300, "technician sends a ₱300 discount quote");
  ok(await p.$(`#job-${bk.id} [data-s="Tinanggihan"]`), "technician can still accept or decline while waiting");
  await shot("qt-3-tech-waiting", `#job-${bk.id}`);

  // 3) Customer: makikita at aaprubahan ang tawad
  await login("maria"); await p.click("#ab"); await p.waitForTimeout(300);
  ok((await txt()).includes("Bawas sa presyo (tawad)") && (await txt()).includes("− ₱300"), "customer sees the discount quote");
  await shot("qt-4-cust-tawad", "#panel");
  await p.click("#qok"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => __DB.bookings[0].extra_amt) == -300, "customer approves the discount");
  ok((await txt()).includes("Bawas o tawad na inaprubahan mo") && await p.isVisible("#tw"), "bill shows the discount and a haggle chip");
  await shot("qt-5-cust-approved", "#panel");

  // 4) Technician: quotation na dagdag (+) bago tanggapin, tapos tanggapin at tapusin
  await login("rodel");
  await p.click(`#job-${bk.id} .qf summary`); await p.fill(`#qa-${bk.id}`, "500"); await p.fill(`#qn-${bk.id}`, "Bagong capacitor"); await p.click(`[data-q="${bk.id}"]`); await p.waitForTimeout(300);
  await login("maria"); await p.click("#ab"); await p.waitForTimeout(300);
  ok((await txt()).includes("Quotation mula kay") && (await txt()).includes("bago niya tanggapin"), "customer sees it as a quotation before acceptance");
  await shot("qt-6-cust-quotation", "#panel");
  await p.click("#qok"); await p.waitForTimeout(300);
  await login("rodel");
  for (const s of ["Papunta na", "Dumating na"]) { await p.click(`[data-s="${s}"]`); await p.waitForTimeout(300); if (await p.isVisible("#tmx")) { await p.click("#tmx"); await p.waitForTimeout(200) } }
  const total = 1900 - 300 + 500 + 49;
  ok((await p.textContent(`[data-s="Natapos"]`)).includes("₱" + total.toLocaleString("en-PH")), "finish amount includes discount and quotation: " + total);
  await p.click('[data-s="Natapos"]'); await p.waitForTimeout(400);
  ok(await p.evaluate(() => __DB.bookings[0].status) == "Natapos", "job finishes");
  ok(errs.length == 0, "no page errors " + errs.join("; "));
  await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1) });
